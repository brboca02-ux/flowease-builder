 import { bootstrapUserProfile, resetBootstrapCache, type BootstrapStage } from "./user-bootstrap";
 import { isUserFullyValidated } from "./profile-utils";
import { createContext, useContext, useEffect, useState, useRef, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

 export type AccessLevel = 'guest_readonly' | 'authenticated_incomplete' | 'authenticated_validated';
 
 interface AuthContextValue {
  user: User | null;
  session: Session | null;
  loading: boolean;
  isAnonymous: boolean;
  signInAnonymously: () => Promise<void>;
  signOut: () => Promise<void>;
  bootstrapStage: BootstrapStage;
  bootstrapError: string | null;
   retryBootstrap: () => Promise<void>;
    refreshIsAdapted: (val: boolean, profile?: any) => void;
   authStatus: 'loading' | 'authenticated' | 'unauthenticated';
   isAdapted: boolean;
   accessLevel: AccessLevel;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  session: null,
  loading: true,
  isAnonymous: false,
  signInAnonymously: async () => {},
  signOut: async () => {},
  bootstrapStage: 'ready',
  bootstrapError: null,
   retryBootstrap: async () => {},
    refreshIsAdapted: () => {},
   authStatus: 'loading',
   isAdapted: false,
   accessLevel: 'guest_readonly',
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [bootstrapStage, setBootstrapStage] = useState<BootstrapStage>("authenticating");
   const [bootstrapError, setBootstrapError] = useState<string | null>(null);
    const [isAdapted, setIsAdapted] = useState(false);
    const [isFullyValidated, setIsFullyValidated] = useState(false);
  const lastBootstrappedUser = useRef<string | null>(null);
  const bootstrapInProgress = useRef<string | null>(null);

  const runBootstrap = async (u: User) => {
    // Avoid double bootstrap for same user if already ready
    if (lastBootstrappedUser.current === u.id && bootstrapStage === 'ready') return;
    if (bootstrapInProgress.current === u.id) return;

    bootstrapInProgress.current = u.id;
    setBootstrapStage("creating_profile");
    setBootstrapError(null);
    
    try {
      const result = await bootstrapUserProfile(u);
        if (result.success) {
          setIsAdapted(result.contentProfile?.is_adapted ?? false);
          setIsFullyValidated(isUserFullyValidated(result.contentProfile));
          lastBootstrappedUser.current = u.id;
        setBootstrapStage("ready");
        setBootstrapError(null);
      } else {
        setBootstrapStage("failed");
        setBootstrapError(result.error || "Erro ao preparar perfil");
      }
    } catch (err) {
      console.error("[Auth:Bootstrap] Failed:", err);
      setBootstrapStage("failed");
      setBootstrapError(err instanceof Error ? err.message : "Falha crítica no bootstrap");
    } finally {
      bootstrapInProgress.current = null;
    }
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    let mounted = true;

    // Listen for auth events
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, newSession) => {
      if (!mounted) return;
      
      console.log(`[Auth:onAuthStateChange] ${event}`, newSession?.user?.id);

        if (event === 'SIGNED_OUT' || (event === 'USER_UPDATED' && !newSession)) {
          setIsAdapted(false);
          setIsFullyValidated(false);
          setSession(null);
        setLoading(false);
        setBootstrapStage("authenticating");
        
        const currentPath = window.location.pathname;
        const isAuthPage = currentPath === '/login' || currentPath.startsWith('/auth');
        const protectedPaths = ['/agenda', '/fluxos'];
        
        // Only redirect if NOT on an auth page and on a protected path
        if (!isAuthPage && protectedPaths.some(p => typeof currentPath === "string" && currentPath.startsWith(p))) {
          const redirectValue = String(currentPath + window.location.search);
          if (import.meta.env.DEV) {
            console.log("[AUTH-DEBUG] AuthProvider sign-out redirect:", redirectValue);
          }
          const redirectParam = encodeURIComponent(redirectValue);
          window.location.href = `/login?expired=true&redirect=${redirectParam}`;
        }
        return;
      }

      if (newSession) {
        setSession(newSession);
        void runBootstrap(newSession.user);
      } else {
        setSession(null);
        setBootstrapStage("authenticating");
      }
      
      setLoading(false);
    });

    const initSession = async () => {
      try {
        const { data, error: sessionError } = await supabase.auth.getSession();
        
        if (sessionError) {
          console.warn("[Auth:Init] Session error:", sessionError);
          // Only clear local storage on definitive auth errors (not network)
          if (sessionError.status === 400 || sessionError.status === 401) {
            await supabase.auth.signOut({ scope: "local" });
            localStorage.removeItem('sb-' + import.meta.env.VITE_SUPABASE_URL?.split('//')[1]?.split('.')[0] + '-auth-token');
          }
          if (mounted) setLoading(false);
          return;
        }

        if (!mounted) return;

        if (data.session) {
          setSession(data.session);
          void runBootstrap(data.session.user);
          if (mounted) setLoading(false);
          return;
        }

        // If no session, decide if we should do anonymous login
        const currentPath = window.location.pathname;
        const isAuthRoute = currentPath.startsWith('/auth') || 
                          currentPath === '/login' ||
                          window.location.hash.includes('access_token=');
        
        if (!isAuthRoute) {
          const { data: anonData, error: anonError } = await supabase.auth.signInAnonymously();
          if (anonError) {
            console.error("[Auth:Init] Anonymous login failed:", anonError);
          } else if (mounted && anonData.session) {
            setSession(anonData.session);
            void runBootstrap(anonData.session.user);
          }
        }
      } catch (err) {
        console.error("[Auth:Init] Critical error:", err);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    void initSession();

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const user = session?.user ?? null;
   const isAnonymous = user?.is_anonymous ?? false;
   const authStatus = loading ? 'loading' : (session ? 'authenticated' : 'unauthenticated');
 
    const accessLevel: AccessLevel = isAnonymous 
      ? 'guest_readonly' 
      : (isFullyValidated ? 'authenticated_validated' : 'authenticated_incomplete');

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        isAnonymous,
         authStatus,
         isAdapted,
         accessLevel,
        signInAnonymously: async () => {
          await supabase.auth.signInAnonymously();
        },
        signOut: async () => {
          resetBootstrapCache();
          lastBootstrappedUser.current = null;
          
          const currentPath = window.location.pathname;
          const restricted = (['/agenda', '/fluxos'].some(p => typeof currentPath === "string" && currentPath.startsWith(p)));
          
          await supabase.auth.signOut();
          
          if (restricted) {
            window.location.href = '/login';
          } else {
            setSession(null);
            setBootstrapStage("authenticating");
          }
        },
        bootstrapStage,
        bootstrapError,
         retryBootstrap: async () => {
           if (user) void runBootstrap(user);
         },
          refreshIsAdapted: (val: boolean, profile?: any) => {
            setIsAdapted(val);
            if (profile) setIsFullyValidated(isUserFullyValidated(profile));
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
