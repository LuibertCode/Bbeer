import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useState } from 'react';

import { useAuth } from '@/contexts/auth-context';
import { useEvening } from '@/contexts/evening-context';
import { profilesById, useFriends } from '@/contexts/friends-context';
import { useProfile } from '@/contexts/profile-context';
import { supabase } from '@/lib/supabase';

export type BeerEntry = {
  id: string;
  imageUri: string;
  caption: string;
  timestamp: number;
};

export type FeedEntry = BeerEntry & {
  userId: string;
  username: string;
  avatarUrl: string | null;
};

type BeerContextValue = {
  entries: BeerEntry[];
  loading: boolean;
  feedEntries: FeedEntry[];
  feedLoading: boolean;
  addBeer: (imageUri: string, caption: string) => Promise<void>;
  updateBeer: (id: string, caption: string) => Promise<void>;
  deleteBeer: (id: string) => Promise<void>;
  fetchUserEntries: (targetUserId: string) => Promise<BeerEntry[]>;
  refreshFeed: () => Promise<void>;
  totalCount: number;
  todayCount: number;
  weekCount: number;
};

const BeerContext = createContext<BeerContextValue | undefined>(undefined);

function isSameDay(a: number, b: number) {
  const da = new Date(a);
  const db = new Date(b);
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
}

function isSameWeek(a: number, b: number) {
  const oneDay = 24 * 60 * 60 * 1000;
  return Math.abs(a - b) < 7 * oneDay;
}

type BeerRow = {
  id: string;
  image_url: string;
  caption: string;
  created_at: string;
};

function extractStoragePath(imageUri: string): string | null {
  const marker = '/beer-photos/';
  const index = imageUri.indexOf(marker);
  if (index === -1) return null;
  return imageUri.slice(index + marker.length);
}

function fromRow(row: BeerRow): BeerEntry {
  return {
    id: row.id,
    imageUri: row.image_url,
    caption: row.caption,
    timestamp: new Date(row.created_at).getTime(),
  };
}

export function BeerProvider({ children }: PropsWithChildren) {
  const { session } = useAuth();
  // BeerProvider only ever mounts once AppGate has confirmed a session exists.
  const userId = session!.user.id;
  const { activeEvening } = useEvening();
  const { friends } = useFriends();
  const { profile } = useProfile();

  const [entries, setEntries] = useState<BeerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedEntries, setFeedEntries] = useState<FeedEntry[]>([]);
  const [feedLoading, setFeedLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    // Own beers only, for the personal stats/edit list on the Activity tab.
    // Friends' beers are fetched separately below into feedEntries; RLS also
    // allows reading evening participants' beers, but that shared view
    // belongs on the evening screen, not mixed in here either.
    supabase
      .from('beers')
      .select('id, image_url, caption, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (cancelled) return;
        if (!error && data) {
          setEntries(data.map(fromRow));
        }
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Friend accepted/removed reshapes this array's identity, which is exactly
  // what should trigger a refetch here (their beers appear/disappear).
  const friendIds = friends.map((f) => f.id);

  const refreshFeed = useCallback(async () => {
    // Full history: a friend's past beers become visible the moment the
    // friendship is accepted, same principle as an evening's shared feed.
    // Beers tagged to an evening (active or ended) are excluded here
    // permanently -- they only ever show through the evening's own screen.
    const { data, error } = await supabase
      .from('beers')
      .select('id, user_id, image_url, caption, created_at')
      .in('user_id', [userId, ...friendIds])
      .is('evening_id', null)
      .order('created_at', { ascending: false });
    if (error || !data) return;

    const profiles = await profilesById([...new Set(data.map((row) => row.user_id))]);
    setFeedEntries(
      data.map((row) => ({
        ...fromRow(row),
        userId: row.user_id,
        username: profiles.get(row.user_id)?.username ?? '?',
        avatarUrl: profiles.get(row.user_id)?.avatarUrl ?? null,
      }))
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, friends]);

  useEffect(() => {
    let cancelled = false;
    setFeedLoading(true);
    refreshFeed().finally(() => {
      if (!cancelled) setFeedLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [refreshFeed]);

  const addBeer = async (imageUri: string, caption: string) => {
    const path = `${userId}/${Date.now()}.jpg`;

    const response = await fetch(imageUri);
    const arrayBuffer = await response.arrayBuffer();

    const { error: uploadError } = await supabase.storage
      .from('beer-photos')
      .upload(path, arrayBuffer, { contentType: 'image/jpeg' });
    if (uploadError) throw uploadError;

    const { data: publicUrlData } = supabase.storage.from('beer-photos').getPublicUrl(path);

    const { data, error } = await supabase
      .from('beers')
      .insert({
        user_id: userId,
        image_url: publicUrlData.publicUrl,
        caption,
        evening_id: activeEvening?.id ?? null,
      })
      .select('id, image_url, caption, created_at')
      .single();
    if (error) throw error;

    const newEntry = fromRow(data);
    setEntries((prev) => [newEntry, ...prev]);
    // Evening beers never join the normal feed, see refreshFeed's query above.
    if (!activeEvening) {
      setFeedEntries((prev) => [
        { ...newEntry, userId, username: profile?.username ?? '?', avatarUrl: profile?.avatarUrl ?? null },
        ...prev,
      ]);
    }
  };

  const updateBeer = async (id: string, caption: string) => {
    const { error } = await supabase
      .from('beers')
      .update({ caption })
      .eq('id', id)
      .eq('user_id', userId);
    if (error) throw error;

    setEntries((prev) => prev.map((entry) => (entry.id === id ? { ...entry, caption } : entry)));
    setFeedEntries((prev) => prev.map((entry) => (entry.id === id ? { ...entry, caption } : entry)));
  };

  const deleteBeer = async (id: string) => {
    const entry = entries.find((e) => e.id === id);

    const { error } = await supabase.from('beers').delete().eq('id', id).eq('user_id', userId);
    if (error) throw error;

    setEntries((prev) => prev.filter((e) => e.id !== id));
    setFeedEntries((prev) => prev.filter((e) => e.id !== id));

    const path = entry ? extractStoragePath(entry.imageUri) : null;
    if (path) {
      await supabase.storage.from('beer-photos').remove([path]).catch(() => {});
    }
  };

  // Used by the read-only friend-profile screen; RLS allows this for both
  // the caller's own id and any accepted friend's id, nothing else.
  const fetchUserEntries = async (targetUserId: string): Promise<BeerEntry[]> => {
    const { data, error } = await supabase
      .from('beers')
      .select('id, image_url, caption, created_at')
      .eq('user_id', targetUserId)
      .order('created_at', { ascending: false });
    if (error) throw error;

    return (data ?? []).map(fromRow);
  };

  const now = Date.now();
  const totalCount = entries.length;
  const todayCount = entries.filter((e) => isSameDay(e.timestamp, now)).length;
  const weekCount = entries.filter((e) => isSameWeek(e.timestamp, now)).length;

  return (
    <BeerContext.Provider
      value={{
        entries,
        loading,
        feedEntries,
        feedLoading,
        addBeer,
        updateBeer,
        deleteBeer,
        fetchUserEntries,
        refreshFeed,
        totalCount,
        todayCount,
        weekCount,
      }}>
      {children}
    </BeerContext.Provider>
  );
}

export function useBeer() {
  const context = useContext(BeerContext);
  if (!context) {
    throw new Error('useBeer must be used within a BeerProvider');
  }
  return context;
}
