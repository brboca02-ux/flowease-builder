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
      
      console.log(`[Auth] Event: ${event}`, newSession?.user?.id ? `User: ${newSession.user.id}` : 'No user');

      // Se a sessão foi invalidada (por logout ou expiração)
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
        // Usamos getSession() primeiro para verificar se já existe sessão válida
        const { data, error: sessionError } = await supabase.auth.getSession();
        
        if (sessionError) {
          console.error("Auth init error:", sessionError);
          // Se erro 400 no init, limpamos localmente
          if (sessionError.status === 400) {
             await supabase.auth.signOut({ scope: "local" });
          }
          if (mounted) setLoading(false);
          return;
        }

        if (!mounted) return;

        if (data.session) {
          console.log("Found existing session:", data.session.user.id, data.session.user.is_anonymous ? "(Anonymous)" : "(Authenticated)");
          setSession(data.session);
          if (mounted) setLoading(false);
          return;
        }

        // Se não houver sessão, decidimos se criamos anônima
        const isAuthRoute = window.location.pathname.startsWith('/auth') || 
                          window.location.pathname === '/login' ||
                          window.location.hash.includes('access_token=');
        
        if (!isAuthRoute) {
          console.log("No session found, signing in anonymously...");
          const { data: anonData, error: anonError } = await supabase.auth.signInAnonymously();
          if (anonError) {
            console.error("Anonymous login failed:", anonError);
          } else if (mounted) {
            console.log("Anonymous session established:", anonData.session?.user.id);
            setSession(anonData.session);
          }
        } else {
          console.log("On auth/callback route, skipping anonymous login to avoid interference");
        }
      } catch (err) {
        console.error("Critical auth error during init:", err);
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
