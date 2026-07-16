import { createContext, PropsWithChildren, useCallback, useContext } from 'react';

import { useAuth } from '@/contexts/auth-context';
import { profilesById } from '@/contexts/friends-context';
import { supabase } from '@/lib/supabase';

export type Comment = {
  id: string;
  beerId: string;
  userId: string;
  username: string;
  body: string;
  timestamp: number;
};

export type Engagement = {
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
};

type EngagementContextValue = {
  getEngagement: (beerId: string) => Promise<Engagement>;
  toggleLike: (beerId: string) => Promise<void>;
  fetchComments: (beerId: string) => Promise<Comment[]>;
  addComment: (beerId: string, body: string) => Promise<Comment>;
  deleteComment: (commentId: string) => Promise<void>;
};

const EngagementContext = createContext<EngagementContextValue | undefined>(undefined);

function fromCommentRow(
  row: { id: string; beer_id: string; user_id: string; body: string; created_at: string },
  username: string
): Comment {
  return {
    id: row.id,
    beerId: row.beer_id,
    userId: row.user_id,
    username,
    body: row.body,
    timestamp: new Date(row.created_at).getTime(),
  };
}

export function EngagementProvider({ children }: PropsWithChildren) {
  const { session } = useAuth();
  const userId = session!.user.id;

  // Fetched per beer on demand (called by each BeerEngagement widget as its
  // entry scrolls into view) rather than preloaded for a whole list, since
  // there's no single grouped-count query available through PostgREST
  // without a dedicated view or RPC.
  const getEngagement = useCallback(
    async (beerId: string): Promise<Engagement> => {
      const [likesResult, commentCountResult] = await Promise.all([
        supabase.from('beer_likes').select('user_id').eq('beer_id', beerId),
        supabase.from('beer_comments').select('id', { count: 'exact', head: true }).eq('beer_id', beerId),
      ]);
      if (likesResult.error) throw likesResult.error;
      if (commentCountResult.error) throw commentCountResult.error;

      const likeRows = likesResult.data ?? [];
      return {
        likeCount: likeRows.length,
        likedByMe: likeRows.some((row) => row.user_id === userId),
        commentCount: commentCountResult.count ?? 0,
      };
    },
    [userId]
  );

  const toggleLike = useCallback(
    async (beerId: string) => {
      const { data: existing, error: checkError } = await supabase
        .from('beer_likes')
        .select('beer_id')
        .eq('beer_id', beerId)
        .eq('user_id', userId)
        .maybeSingle();
      if (checkError) throw checkError;

      if (existing) {
        const { error } = await supabase.from('beer_likes').delete().eq('beer_id', beerId).eq('user_id', userId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('beer_likes').insert({ beer_id: beerId, user_id: userId });
        if (error) throw error;
      }
    },
    [userId]
  );

  const fetchComments = useCallback(async (beerId: string): Promise<Comment[]> => {
    const { data, error } = await supabase
      .from('beer_comments')
      .select('id, beer_id, user_id, body, created_at')
      .eq('beer_id', beerId)
      .order('created_at', { ascending: true });
    if (error) throw error;

    const rows = data ?? [];
    const profiles = await profilesById([...new Set(rows.map((row) => row.user_id))]);
    return rows.map((row) => fromCommentRow(row, profiles.get(row.user_id)?.username ?? '?'));
  }, []);

  const addComment = useCallback(
    async (beerId: string, body: string): Promise<Comment> => {
      const { data, error } = await supabase
        .from('beer_comments')
        .insert({ beer_id: beerId, user_id: userId, body })
        .select('id, beer_id, user_id, body, created_at')
        .single();
      if (error) throw error;

      const profiles = await profilesById([userId]);
      return fromCommentRow(data, profiles.get(userId)?.username ?? '?');
    },
    [userId]
  );

  const deleteComment = useCallback(
    async (commentId: string) => {
      const { error } = await supabase.from('beer_comments').delete().eq('id', commentId).eq('user_id', userId);
      if (error) throw error;
    },
    [userId]
  );

  return (
    <EngagementContext.Provider
      value={{ getEngagement, toggleLike, fetchComments, addComment, deleteComment }}>
      {children}
    </EngagementContext.Provider>
  );
}

export function useEngagement() {
  const context = useContext(EngagementContext);
  if (!context) {
    throw new Error('useEngagement must be used within an EngagementProvider');
  }
  return context;
}
