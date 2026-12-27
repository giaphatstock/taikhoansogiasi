"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

export type Role = "super_admin" | "admin" | "staff" | "customer";

interface Profile {
  full_name: string | null;
  avatar_url: string | null;
  role: Role;
}

interface AuthValue {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  refreshAuth: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(
    async (u: User | null) => {
      setUser(u);
      if (!u) {
        setProfile(null);
        setLoading(false);
        return;
      }
      const { data } = await supabase.from("profiles").select("full_name, avatar_url, role").eq("id", u.id).single();
      setProfile((data as Profile | null) ?? null);
      setLoading(false);
    },
    [supabase],
  );

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => loadProfile(data.user));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      // Defer to avoid deadlocks inside the auth callback.
      setTimeout(() => loadProfile(session?.user ?? null), 0);
    });
    return () => sub.subscription.unsubscribe();
  }, [supabase, loadProfile]);

  const refreshAuth = useCallback(async () => {
    const { data } = await supabase.auth.getUser();
    await loadProfile(data.user);
  }, [supabase, loadProfile]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    window.location.replace(window.location.origin);
  }, [supabase]);

  const value = useMemo(
    () => ({ user, profile, loading, refreshAuth, signOut }),
    [user, profile, loading, refreshAuth, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
