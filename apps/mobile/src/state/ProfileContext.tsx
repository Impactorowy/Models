import { useSQLiteContext } from "expo-sqlite";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { loadProfile, saveProfile } from "../db/repo";
import type { Profile } from "../lib/profile";

interface ProfileState {
  profile: Profile | null;
  loading: boolean;
  setProfile: (p: Profile) => Promise<void>;
}

const ProfileContext = createContext<ProfileState | null>(null);

export function ProfileProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [profile, setState] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadProfile(db)
      .then(setState)
      .finally(() => setLoading(false));
  }, [db]);

  const setProfile = useCallback(
    async (p: Profile) => {
      await saveProfile(db, p);
      setState(p);
    },
    [db],
  );

  return <ProfileContext.Provider value={{ profile, loading, setProfile }}>{children}</ProfileContext.Provider>;
}

export function useProfile(): ProfileState {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error("useProfile poza ProfileProvider");
  return ctx;
}

/** Profil na ekranach, które są dostępne tylko po konfiguracji. */
export function useRequiredProfile(): Profile {
  const { profile } = useProfile();
  if (!profile) throw new Error("Brak profilu – ekran powinien być osłonięty przekierowaniem do kreatora");
  return profile;
}
