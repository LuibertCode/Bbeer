import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useState } from 'react';

import { useAuth } from '@/contexts/auth-context';
import { supabase } from '@/lib/supabase';

export type Evening = {
  id: string;
  name: string;
  hostId: string;
  joinCode: string;
  status: 'active' | 'ended';
  createdAt: number;
  endedAt: number | null;
};

export type EveningEntry = {
  id: string;
  userId: string;
  imageUri: string;
  caption: string;
  timestamp: number;
};

type EveningContextValue = {
  activeEvening: Evening | null;
  pastEvenings: Evening[];
  isHost: boolean;
  loading: boolean;
  startEvening: (name: string) => Promise<void>;
  joinEvening: (code: string) => Promise<void>;
  endEvening: () => Promise<void>;
  leaveEvening: () => Promise<void>;
  deleteEvening: (eveningId: string) => Promise<void>;
  fetchEveningById: (eveningId: string) => Promise<Evening>;
  fetchEveningEntries: (eveningId: string) => Promise<EveningEntry[]>;
};

const EveningContext = createContext<EveningContextValue | undefined>(undefined);

const JOIN_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const EVENING_COLUMNS = 'id, name, host_id, join_code, status, created_at, ended_at';

function generateJoinCode() {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += JOIN_CODE_ALPHABET[Math.floor(Math.random() * JOIN_CODE_ALPHABET.length)];
  }
  return code;
}

type EveningRow = {
  id: string;
  name: string;
  host_id: string;
  join_code: string;
  status: 'active' | 'ended';
  created_at: string;
  ended_at: string | null;
};

function fromRow(row: EveningRow): Evening {
  return {
    id: row.id,
    name: row.name,
    hostId: row.host_id,
    joinCode: row.join_code,
    status: row.status,
    createdAt: new Date(row.created_at).getTime(),
    endedAt: row.ended_at ? new Date(row.ended_at).getTime() : null,
  };
}

export function EveningProvider({ children }: PropsWithChildren) {
  const { session } = useAuth();
  const userId = session!.user.id;

  const [activeEvening, setActiveEvening] = useState<Evening | null>(null);
  const [pastEvenings, setPastEvenings] = useState<Evening[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshPastEvenings = useCallback(async () => {
    const { data, error } = await supabase
      .from('evening_participants')
      .select(`evening:evenings!inner(${EVENING_COLUMNS})`)
      .eq('user_id', userId)
      .eq('evening.status', 'ended');

    if (!error && data) {
      const evenings = data.map((row) => fromRow(row.evening as unknown as EveningRow));
      evenings.sort((a, b) => (b.endedAt ?? b.createdAt) - (a.endedAt ?? a.createdAt));
      setPastEvenings(evenings);
    }
  }, [userId]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    supabase
      .from('evening_participants')
      .select(`evening:evenings!inner(${EVENING_COLUMNS})`)
      .eq('user_id', userId)
      .eq('evening.status', 'active')
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (!error && data) {
          setActiveEvening(fromRow(data.evening as unknown as EveningRow));
        }
        setLoading(false);
      });

    refreshPastEvenings();

    return () => {
      cancelled = true;
    };
  }, [userId, refreshPastEvenings]);

  const startEvening = async (name: string) => {
    let lastError: unknown = null;

    for (let attempt = 0; attempt < 5; attempt++) {
      const { data, error } = await supabase
        .from('evenings')
        .insert({ host_id: userId, name, join_code: generateJoinCode() })
        .select(EVENING_COLUMNS)
        .single();

      if (!error && data) {
        const { error: participantError } = await supabase
          .from('evening_participants')
          .insert({ evening_id: data.id, user_id: userId });
        if (participantError) throw participantError;

        setActiveEvening(fromRow(data));
        return;
      }

      lastError = error;
      // Unique violation on join_code: try again with a fresh code.
      if (error?.code !== '23505') break;
    }

    throw lastError;
  };

  const joinEvening = async (code: string) => {
    // Looking an evening up by code and joining it happens atomically inside
    // this security-definer function, since the RLS select policy on
    // "evenings" deliberately doesn't allow browsing rows before joining.
    const { data, error } = await supabase.rpc('join_evening', { p_join_code: code });
    if (error) throw error;

    setActiveEvening(fromRow(data as EveningRow));
  };

  const endEvening = async () => {
    if (!activeEvening) return;

    const { error } = await supabase
      .from('evenings')
      .update({ status: 'ended', ended_at: new Date().toISOString() })
      .eq('id', activeEvening.id)
      .eq('host_id', userId);
    if (error) throw error;

    setActiveEvening(null);
    await refreshPastEvenings();
  };

  // For a non-host participant: drops just their own evening_participants
  // row via the existing "Users can leave evenings" policy, leaving the
  // evening itself and everyone else's data untouched. Deliberately doesn't
  // touch beers -- the leaver's own entries stay visible to them via the
  // "auth.uid() = user_id" clause on the beers select policy regardless of
  // evening_id, they just lose the shared view of everyone else's.
  const leaveEvening = async () => {
    if (!activeEvening) return;

    const { error } = await supabase
      .from('evening_participants')
      .delete()
      .eq('evening_id', activeEvening.id)
      .eq('user_id', userId);
    if (error) throw error;

    setActiveEvening(null);
  };

  const deleteEvening = async (eveningId: string) => {
    const { error } = await supabase.from('evenings').delete().eq('id', eveningId).eq('host_id', userId);
    if (error) throw error;

    setActiveEvening((prev) => (prev?.id === eveningId ? null : prev));
    setPastEvenings((prev) => prev.filter((e) => e.id !== eveningId));
  };

  const fetchEveningById = async (eveningId: string): Promise<Evening> => {
    const { data, error } = await supabase.from('evenings').select(EVENING_COLUMNS).eq('id', eveningId).single();
    if (error) throw error;
    return fromRow(data);
  };

  const fetchEveningEntries = async (eveningId: string): Promise<EveningEntry[]> => {
    const { data, error } = await supabase
      .from('beers')
      .select('id, user_id, image_url, caption, created_at')
      .eq('evening_id', eveningId)
      .order('created_at', { ascending: false });
    if (error) throw error;

    return (data ?? []).map((row) => ({
      id: row.id,
      userId: row.user_id,
      imageUri: row.image_url,
      caption: row.caption,
      timestamp: new Date(row.created_at).getTime(),
    }));
  };

  return (
    <EveningContext.Provider
      value={{
        activeEvening,
        pastEvenings,
        isHost: activeEvening?.hostId === userId,
        loading,
        startEvening,
        joinEvening,
        endEvening,
        leaveEvening,
        deleteEvening,
        fetchEveningById,
        fetchEveningEntries,
      }}>
      {children}
    </EveningContext.Provider>
  );
}

export function useEvening() {
  const context = useContext(EveningContext);
  if (!context) {
    throw new Error('useEvening must be used within an EveningProvider');
  }
  return context;
}
