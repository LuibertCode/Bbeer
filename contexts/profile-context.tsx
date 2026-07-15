import { createContext, PropsWithChildren, useContext, useEffect, useState } from 'react';

import { useAuth } from '@/contexts/auth-context';
import { supabase } from '@/lib/supabase';

export type Profile = {
  id: string;
  username: string;
  discoverable: boolean;
};

type ProfileContextValue = {
  profile: Profile | null;
  loading: boolean;
  createProfile: (username: string) => Promise<void>;
  updateUsername: (username: string) => Promise<void>;
  setDiscoverable: (value: boolean) => Promise<void>;
  deleteAccount: () => Promise<void>;
};

const ProfileContext = createContext<ProfileContextValue | undefined>(undefined);

const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;

function validateUsername(username: string) {
  if (!USERNAME_PATTERN.test(username)) {
    throw new Error('Username must be 3-20 characters: letters, numbers, or underscores.');
  }
}

export function ProfileProvider({ children }: PropsWithChildren) {
  const { session } = useAuth();
  const userId = session!.user.id;

  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    supabase
      .from('profiles')
      .select('id, username, discoverable')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (!error && data) setProfile(data);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const createProfile = async (username: string) => {
    validateUsername(username);

    const { data, error } = await supabase
      .from('profiles')
      .insert({ id: userId, username })
      .select('id, username, discoverable')
      .single();

    if (error) {
      if (error.code === '23505') throw new Error('Username is already taken.');
      throw error;
    }

    setProfile(data);
  };

  const updateUsername = async (username: string) => {
    validateUsername(username);

    const { data, error } = await supabase
      .from('profiles')
      .update({ username })
      .eq('id', userId)
      .select('id, username, discoverable')
      .single();

    if (error) {
      if (error.code === '23505') throw new Error('Username is already taken.');
      throw error;
    }

    setProfile(data);
  };

  const setDiscoverable = async (value: boolean) => {
    const { data, error } = await supabase
      .from('profiles')
      .update({ discoverable: value })
      .eq('id', userId)
      .select('id, username, discoverable')
      .single();
    if (error) throw error;

    setProfile(data);
  };

  // Deleting auth.users cascades through every other table (see
  // delete_own_account() in schema.sql), but storage.objects has no FK to
  // it, so the user's beer photos would otherwise be orphaned. Storage
  // deletes have to go through this API (not raw SQL on storage.objects)
  // to actually remove the underlying file, and have to happen first,
  // while auth.uid() -- which the storage RLS policies key off -- still
  // resolves to this user.
  const deleteAccount = async () => {
    const { data: files, error: listError } = await supabase.storage
      .from('beer-photos')
      .list(userId, { limit: 1000 });
    if (listError) throw listError;

    if (files && files.length > 0) {
      const paths = files.map((file) => `${userId}/${file.name}`);
      const { error: removeError } = await supabase.storage.from('beer-photos').remove(paths);
      if (removeError) throw removeError;
    }

    const { error } = await supabase.rpc('delete_own_account');
    if (error) throw error;
  };

  return (
    <ProfileContext.Provider
      value={{ profile, loading, createProfile, updateUsername, setDiscoverable, deleteAccount }}>
      {children}
    </ProfileContext.Provider>
  );
}

export function useProfile() {
  const context = useContext(ProfileContext);
  if (!context) {
    throw new Error('useProfile must be used within a ProfileProvider');
  }
  return context;
}
