import { createContext, PropsWithChildren, useContext, useEffect, useState } from 'react';

import { useAuth } from '@/contexts/auth-context';
import { supabase } from '@/lib/supabase';

export type BeerEntry = {
  id: string;
  imageUri: string;
  caption: string;
  timestamp: number;
};

type BeerContextValue = {
  entries: BeerEntry[];
  loading: boolean;
  addBeer: (imageUri: string, caption: string) => Promise<void>;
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

  const [entries, setEntries] = useState<BeerEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    supabase
      .from('beers')
      .select('id, image_url, caption, created_at')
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
      .insert({ user_id: userId, image_url: publicUrlData.publicUrl, caption })
      .select('id, image_url, caption, created_at')
      .single();
    if (error) throw error;

    setEntries((prev) => [fromRow(data), ...prev]);
  };

  const now = Date.now();
  const totalCount = entries.length;
  const todayCount = entries.filter((e) => isSameDay(e.timestamp, now)).length;
  const weekCount = entries.filter((e) => isSameWeek(e.timestamp, now)).length;

  return (
    <BeerContext.Provider value={{ entries, loading, addBeer, totalCount, todayCount, weekCount }}>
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
