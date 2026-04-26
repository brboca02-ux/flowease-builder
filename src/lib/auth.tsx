import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  loading: boolean;
  isAnonymous: boolean;
  signInAnonymously: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  session: null,
  loading: true,
  isAnonymous: false,
  signInAnonymously: async () => {},
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let mounted = true;

    const { data: subscription } = supabase.auth.onAuthStateChange(async (event, newSession) => {
      if (!mounted) return;
      
      // Sanitized log for production hardening
      console.log(`[Auth] Event: ${event}`, newSession?.user?.id ? `User detected` : 'No user');

      if (event === 'SIGNED_OUT' || (event === 'USER_UPDATED' && !newSession)) {
        setSession(null);
        setLoading(false);
        return;
      }

      setSession(newSession);
      setLoading(false);
    });

    const initSession = async () => {
      try {
        const { data, error: sessionError } = await supabase.auth.getSession();
        
        if (sessionError) {
          console.error("Auth init error:", sessionError);
          if (sessionError.status === 400 || sessionError.status === 401) {
             await supabase.auth.signOut({ scope: "local" });
             
             // Hardening: Selective cleanup instead of localStorage.clear()
             // This preserves visitor drafts and local preferences.
             const storage = window.localStorage;
             const keysToRemove = [];
             for (let i = 0; i < storage.length; i++) {
               const key = storage.key(i);
               // Remove keys starting with 'sb-' (standard Supabase prefix)
               // or specific auth temp keys.
               if (key && (key.startsWith('sb-') || key.includes('auth-token') || key.includes('supabase.auth'))) {
                 keysToRemove.push(key);
               }
             }
             keysToRemove.forEach(k => storage.removeItem(keysk));
          }
          if (mounted) setLoading(false);
          return;
        }

        if (!mounted) return;

        if (data.session) {
          setSession(data.session);
          if (mounted) setLoading(false);
          return;
        }

        const isAuthRoute = window.location.pathname.startsWith('/auth') || 
                          window.location.pathname === '/login' ||
                          window.location.hash.includes('access_token=');
        
        if (!isAuthRoute) {
          const { data: anonData, error: anonError } = await supabase.auth.signInAnonymously();
          if (anonError) {
            console.error("Anonymous login failed:", anonError);
          } else if (mounted) {
            setSession(anonData.session);
          }
        }
      } catch (err) {
        console.error("Critical auth error:", err);
      } finally {
        if (mounted) setLoading(false);
      }
    };


    void initSession();

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const user = session?.user ?? null;
  const isAnonymous = user?.is_anonymous ?? false;

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        isAnonymous,
        signInAnonymously: async () => {
          await supabase.auth.signInAnonymously();
        },
        signOut: async () => {
          await supabase.auth.signOut();
        },
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

export function useRequireAuth() {
  const { user, loading } = useAuth();
  return { user, loading };
}
