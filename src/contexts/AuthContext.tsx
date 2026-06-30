import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Session } from '@supabase/supabase-js';

interface AuthContextType {
  session: Session | null;
  accessToken: string | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType>({
  session: null, accessToken: null, loading: true,
  signOut: async () => {},
});

const DEV_BYPASS = import.meta.env.VITE_DEV_BYPASS_AUTH === 'true';

const DEV_SESSION = DEV_BYPASS ? {
  access_token: 'dev-token',
  token_type: 'bearer',
  expires_in: 99999,
  refresh_token: 'dev-refresh',
  user: {
    id: '00000000-0000-0000-0000-000000000001',
    email: 'dev@quanticle.local',
    role: 'authenticated',
    aud: 'authenticated',
    created_at: new Date().toISOString(),
    app_metadata: {},
    user_metadata: { full_name: 'Dev User' },
  },
} as unknown as Session : null;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(DEV_SESSION);
  const [loading, setLoading] = useState(!DEV_BYPASS);

  useEffect(() => {
    if (DEV_BYPASS) return; // skip Supabase entirely in dev bypass mode
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setLoading(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });
    return () => subscription.unsubscribe();
  }, []);

  const signOut = async () => {
    if (!DEV_BYPASS) await supabase.auth.signOut();
    setSession(null);
  };

  return (
    <AuthContext.Provider value={{
      session,
      accessToken: session?.access_token || null,
      loading,
      signOut,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
