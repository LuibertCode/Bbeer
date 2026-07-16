import { createContext, PropsWithChildren, useContext, useEffect, useState } from 'react';

import { useAuth } from '@/contexts/auth-context';
import { supabase } from '@/lib/supabase';

export type Profile = {
  id: string;
  username: string;
  discoverable: boolean;
  avatarUrl: string | null;
};

type ProfileRow = {
  id: string;
  username: string;
  discoverable: boolean;
  avatar_url: string | null;
};

function fromRow(row: ProfileRow): Profile {
  return { id: row.id, username: row.username, discoverable: row.discoverable, avatarUrl: row.avatar_url };
}

type ProfileContextValue = {
  profile: Profile | null;
  loading: boolean;
  createProfile: (username: string, avatarUri?: string | null) => Promise<void>;
  updateUsername: (username: string) => Promise<void>;
  uploadAvatar: (imageUri: string) => Promise<void>;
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
      .select('id, username, discoverable, avatar_url')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (!error && data) setProfile(fromRow(data));
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Fixed "<user_id>/avatar.jpg" path (upsert: true) so a re-upload replaces
  // the old file instead of accumulating one per change, unlike beer photos.
  // The public URL never changes when the file is replaced, so a cache-bust
  // query param is appended -- otherwise <Image> (which caches by URI) would
  // keep showing the old photo after a change.
  const uploadAvatarFile = async (imageUri: string): Promise<string> => {
    const path = `${userId}/avatar.jpg`;

    const response = await fetch(imageUri);
    const arrayBuffer = await response.arrayBuffer();

    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(path, arrayBuffer, { contentType: 'image/jpeg', upsert: true });
    if (uploadError) throw uploadError;

    const { data: publicUrlData } = supabase.storage.from('avatars').getPublicUrl(path);
    return `${publicUrlData.publicUrl}?t=${Date.now()}`;
  };

  const createProfile = async (username: string, avatarUri?: string | null) => {
    validateUsername(username);
    const avatarUrl = avatarUri ? await uploadAvatarFile(avatarUri) : null;

    const { data, error } = await supabase
      .from('profiles')
      .insert({ id: userId, username, avatar_url: avatarUrl })
      .select('id, username, discoverable, avatar_url')
      .single();

    if (error) {
      if (error.code === '23505') throw new Error('Username is already taken.');
      throw error;
    }

    setProfile(fromRow(data));
  };

  const updateUsername = async (username: string) => {
    validateUsername(username);

    const { data, error } = await supabase
      .from('profiles')
      .update({ username })
      .eq('id', userId)
      .select('id, username, discoverable, avatar_url')
      .single();

    if (error) {
      if (error.code === '23505') throw new Error('Username is already taken.');
      throw error;
    }

    setProfile(fromRow(data));
  };

  const uploadAvatar = async (imageUri: string) => {
    const avatarUrl = await uploadAvatarFile(imageUri);

    const { data, error } = await supabase
      .from('profiles')
      .update({ avatar_url: avatarUrl })
      .eq('id', userId)
      .select('id, username, discoverable, avatar_url')
      .single();
    if (error) throw error;

    setProfile(fromRow(data));
  };

  const setDiscoverable = async (value: boolean) => {
    const { data, error } = await supabase
      .from('profiles')
      .update({ discoverable: value })
      .eq('id', userId)
      .select('id, username, discoverable, avatar_url')
      .single();
    if (error) throw error;

    setProfile(fromRow(data));
  };

  // Deleting auth.users cascades through every other table (see
  // delete_own_account() in schema.sql), but storage.objects has no FK to
  // it, so the user's beer photos would otherwise be orphaned. Storage
  // deletes have to go through this API (not raw SQL on storage.objects)
  // to actually remove the underlying file, and have to happen first,
  // while auth.uid() -- which the storage RLS policies key off -- still
  // resolves to this user.
  const deleteAccount = async () => {
    for (const bucket of ['beer-photos', 'avatars']) {
      const { data: files, error: listError } = await supabase.storage.from(bucket).list(userId, { limit: 1000 });
      if (listError) throw listError;

      if (files && files.length > 0) {
        const paths = files.map((file) => `${userId}/${file.name}`);
        const { error: removeError } = await supabase.storage.from(bucket).remove(paths);
        if (removeError) throw removeError;
      }
    }

    const { error } = await supabase.rpc('delete_own_account');
    if (error) throw error;
  };

  return (
    <ProfileContext.Provider
      value={{ profile, loading, createProfile, updateUsername, uploadAvatar, setDiscoverable, deleteAccount }}>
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
