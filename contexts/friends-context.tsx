import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useState } from 'react';

import { useAuth } from '@/contexts/auth-context';
import { supabase } from '@/lib/supabase';

export type Person = {
  id: string;
  username: string;
  avatarUrl: string | null;
};

type FriendsContextValue = {
  friends: Person[];
  incomingRequests: Person[];
  outgoingRequestIds: string[];
  blockedUsers: Person[];
  loading: boolean;
  refreshAll: () => Promise<void>;
  searchProfiles: (query: string) => Promise<Person[]>;
  sendRequest: (targetId: string) => Promise<void>;
  cancelRequest: (targetId: string) => Promise<void>;
  acceptRequest: (requesterId: string) => Promise<void>;
  declineRequest: (requesterId: string) => Promise<void>;
  removeFriend: (friendId: string) => Promise<void>;
  blockUser: (targetId: string) => Promise<void>;
  unblockUser: (targetId: string) => Promise<void>;
};

const FriendsContext = createContext<FriendsContextValue | undefined>(undefined);

export type ProfileSummary = { username: string; avatarUrl: string | null };

export async function profilesById(ids: string[]): Promise<Map<string, ProfileSummary>> {
  if (ids.length === 0) return new Map();
  const { data, error } = await supabase.from('profiles').select('id, username, avatar_url').in('id', ids);
  if (error) throw error;
  return new Map((data ?? []).map((row) => [row.id, { username: row.username, avatarUrl: row.avatar_url }]));
}

export function FriendsProvider({ children }: PropsWithChildren) {
  const { session } = useAuth();
  const userId = session!.user.id;

  const [friends, setFriends] = useState<Person[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<Person[]>([]);
  const [outgoingRequestIds, setOutgoingRequestIds] = useState<string[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const { data, error } = await supabase
      .from('friendships')
      .select('user_id, friend_id, status')
      .or(`user_id.eq.${userId},friend_id.eq.${userId}`);
    if (error) throw error;

    const rows = data ?? [];
    const acceptedIds = rows.filter((r) => r.status === 'accepted' && r.user_id === userId).map((r) => r.friend_id);
    const incomingIds = rows
      .filter((r) => r.status === 'pending' && r.friend_id === userId)
      .map((r) => r.user_id);
    const outgoingIds = rows
      .filter((r) => r.status === 'pending' && r.user_id === userId)
      .map((r) => r.friend_id);

    const profiles = await profilesById([...acceptedIds, ...incomingIds]);
    const toPerson = (id: string): Person => ({
      id,
      username: profiles.get(id)?.username ?? '?',
      avatarUrl: profiles.get(id)?.avatarUrl ?? null,
    });

    setFriends(acceptedIds.map(toPerson));
    setIncomingRequests(incomingIds.map(toPerson));
    setOutgoingRequestIds(outgoingIds);
  }, [userId]);

  const refreshBlocked = useCallback(async () => {
    const { data, error } = await supabase.from('blocks').select('blocked_id').eq('blocker_id', userId);
    if (error) throw error;

    const ids = (data ?? []).map((row) => row.blocked_id);
    const profiles = await profilesById(ids);
    setBlockedUsers(
      ids.map((id) => ({ id, username: profiles.get(id)?.username ?? '?', avatarUrl: profiles.get(id)?.avatarUrl ?? null }))
    );
  }, [userId]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([refresh(), refreshBlocked()]).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [refresh, refreshBlocked]);

  // Delegates the visibility rules (discoverable, blocked-either-direction)
  // to search_profiles() since those depend on the "blocks" table, which
  // this client can't see the far side of -- its own RLS only allows
  // reading blocks the caller created themself.
  const searchProfiles = async (query: string): Promise<Person[]> => {
    const q = query.trim();
    if (!q) return [];

    const { data, error } = await supabase.rpc('search_profiles', { p_query: q });
    if (error) throw error;

    return (data ?? []).map((row: { id: string; username: string; avatar_url: string | null }) => ({
      id: row.id,
      username: row.username,
      avatarUrl: row.avatar_url,
    }));
  };

  const sendRequest = async (targetId: string) => {
    // If they already sent us a pending request, sending one back just
    // accepts theirs instead of creating a confusing duplicate pending row.
    const alreadyIncoming = incomingRequests.some((p) => p.id === targetId);
    if (alreadyIncoming) {
      await acceptRequest(targetId);
      return;
    }

    const { error } = await supabase.from('friendships').insert({ user_id: userId, friend_id: targetId });
    if (error) throw error;

    await refresh();
  };

  const cancelRequest = async (targetId: string) => {
    const { error } = await supabase
      .from('friendships')
      .delete()
      .eq('user_id', userId)
      .eq('friend_id', targetId)
      .eq('status', 'pending');
    if (error) throw error;

    await refresh();
  };

  const acceptRequest = async (requesterId: string) => {
    const { error } = await supabase.rpc('accept_friend_request', { p_requester_id: requesterId });
    if (error) throw error;

    await refresh();
  };

  const declineRequest = async (requesterId: string) => {
    const { error } = await supabase
      .from('friendships')
      .delete()
      .eq('user_id', requesterId)
      .eq('friend_id', userId);
    if (error) throw error;

    await refresh();
  };

  const removeFriend = async (friendId: string) => {
    const { error } = await supabase
      .from('friendships')
      .delete()
      .or(`and(user_id.eq.${userId},friend_id.eq.${friendId}),and(user_id.eq.${friendId},friend_id.eq.${userId})`);
    if (error) throw error;

    await refresh();
  };

  // Also tears down any existing friendship (either direction, whatever its
  // status) so a block can't be routed around by an already-accepted or
  // still-pending row left in place.
  const blockUser = async (targetId: string) => {
    const { error: friendshipError } = await supabase
      .from('friendships')
      .delete()
      .or(`and(user_id.eq.${userId},friend_id.eq.${targetId}),and(user_id.eq.${targetId},friend_id.eq.${userId})`);
    if (friendshipError) throw friendshipError;

    const { error } = await supabase.from('blocks').insert({ blocker_id: userId, blocked_id: targetId });
    if (error) throw error;

    await Promise.all([refresh(), refreshBlocked()]);
  };

  const unblockUser = async (targetId: string) => {
    const { error } = await supabase.from('blocks').delete().eq('blocker_id', userId).eq('blocked_id', targetId);
    if (error) throw error;

    await refreshBlocked();
  };

  // Used to re-fetch when the Friends tab regains focus, so an incoming
  // request from a friend shows up without a manual pull-to-refresh or app
  // reload -- there's no push/realtime channel for friendships yet.
  const refreshAll = async () => {
    await Promise.all([refresh(), refreshBlocked()]);
  };

  return (
    <FriendsContext.Provider
      value={{
        friends,
        incomingRequests,
        outgoingRequestIds,
        blockedUsers,
        loading,
        refreshAll,
        searchProfiles,
        sendRequest,
        cancelRequest,
        acceptRequest,
        declineRequest,
        removeFriend,
        blockUser,
        unblockUser,
      }}>
      {children}
    </FriendsContext.Provider>
  );
}

export function useFriends() {
  const context = useContext(FriendsContext);
  if (!context) {
    throw new Error('useFriends must be used within a FriendsProvider');
  }
  return context;
}
