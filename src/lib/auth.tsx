import { bootstrapUserProfile, resetBootstrapCache, type BootstrapStage } from "./user-bootstrap";
import { createContext, useContext, useEffect, useState, useRef, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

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
    authStatus: 'loading' | 'authenticated' | 'unauthenticated';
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
    authStatus: 'loading',
 });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
   const [loading, setLoading] = useState(true);
   const [bootstrapStage, setBootstrapStage] = useState<BootstrapStage>("authenticating");
   const [bootstrapError, setBootstrapError] = useState<string | null>(null);
   const lastBootstrappedUser = useRef<string | null>(null);
   const bootstrapInProgress = useRef<string | null>(null);
 
   const runBootstrap = async (u: User) => {
     console.log("[Auth:runBootstrap] User:", u.id, "Stage:", bootstrapStage);
     // Evita chamadas duplicadas para o mesmo usuário (concorrência)
     if (lastBootstrappedUser.current === u.id && bootstrapStage === 'ready') {
       console.log("[Auth:runBootstrap] User already bootstrapped and ready. Skipping.");
       return;
     }
     if (bootstrapInProgress.current === u.id) {
       console.log("[Auth:runBootstrap] Bootstrap already in progress for this user. Skipping.");
       return;
     }
 
     bootstrapInProgress.current = u.id;
     setBootstrapStage("creating_profile");
     setBootstrapError(null);
     
     try {
       console.log("[Auth:runBootstrap] Calling bootstrapUserProfile for:", u.id);
       const result = await bootstrapUserProfile(u);
       console.log("[Auth:runBootstrap] Result for", u.id, ":", result.success ? "Success" : "Failed", result.error || "");
       
       if (result.success) {
         lastBootstrappedUser.current = u.id;
         setBootstrapStage("ready");
         setBootstrapError(null);
       } else {
         setBootstrapStage("failed");
         setBootstrapError(result.error || "Erro ao preparar perfil");
       }
     } catch (err) {
       console.error("[Auth:runBootstrap] Critical failure:", err);
       setBootstrapStage("failed");
       setBootstrapError(err instanceof Error ? err.message : "Falha crítica no bootstrap");
     } finally {
       bootstrapInProgress.current = null;
     }
   };


  useEffect(() => {
    if (typeof window === "undefined") return;
    let mounted = true;

     const { data: subscription } = supabase.auth.onAuthStateChange(async (event, newSession) => {
       if (!mounted) return;
       console.log("[Auth:onAuthStateChange] Event:", event, "Session exists:", !!newSession);
       
        if (event === 'SIGNED_OUT' || (event === 'USER_UPDATED' && !newSession)) {
          console.log("[Auth:onAuthStateChange] User signed out or update with no session.");
          setSession(null);
          setLoading(false);
          
          const currentPath = window.location.pathname;
          const protectedPaths = ['/agenda', '/fluxos'];
          
          if (protectedPaths.some(p => currentPath.startsWith(p))) {
            const redirectParam = encodeURIComponent(currentPath + window.location.search);
            console.log("[Auth:onAuthStateChange] Redirecting to login (protected path detected)");
            window.location.href = `/login?expired=true&redirect=${redirectParam}`;
          }
          return;
        }
 
        setSession(newSession);
        if (newSession?.user) {
          console.log("[Auth:onAuthStateChange] Authenticated user detected, triggering bootstrap");
          void runBootstrap(newSession.user);
        } else {
          setBootstrapStage("authenticating");
        }
        setLoading(false);
     });

    const initSession = async () => {
      console.log("[Auth:initSession] Initializing...");
      try {
        const { data, error: sessionError } = await supabase.auth.getSession();
        console.log("[Auth:initSession] getSession result - Session:", !!data.session, "Error:", sessionError?.message);
        
        if (sessionError) {
          console.error("Auth init error:", sessionError);
          if (sessionError.status === 400 || sessionError.status === 401) {
             console.log("[Auth:initSession] Invalid session, clearing local auth storage.");
             await supabase.auth.signOut({ scope: "local" });
             
             const storage = window.localStorage;
             const keysToRemove = [];
             for (let i = 0; i < storage.length; i++) {
               const key = storage.key(i);
               if (key && (key.startsWith('sb-') || key.includes('auth-token') || key.includes('supabase.auth'))) {
                 keysToRemove.push(key);
               }
             }
             keysToRemove.forEach(k => storage.removeItem(k));
          }
          if (mounted) setLoading(false);
          return;
        }

        if (!mounted) return;

         if (data.session) {
           console.log("[Auth:initSession] Found existing session, setting state.");
           setSession(data.session);
           if (data.session.user) {
             void runBootstrap(data.session.user);
           }
           if (mounted) setLoading(false);
           return;
         }

        const isAuthRoute = window.location.pathname.startsWith('/auth') || 
                          window.location.pathname === '/login' ||
                          window.location.hash.includes('access_token=');
        
        console.log("[Auth:initSession] No session. isAuthRoute:", isAuthRoute);
        
        if (!isAuthRoute) {
          console.log("[Auth:initSession] Not an auth route, attempting anonymous login.");
          const { data: anonData, error: anonError } = await supabase.auth.signInAnonymously();
          if (anonError) {
            console.error("Anonymous login failed:", anonError);
           } else if (mounted && anonData.session) {
             console.log("[Auth:initSession] Anonymous login success.");
             setSession(anonData.session);
             if (anonData.session.user) {
               void runBootstrap(anonData.session.user);
             }
           }
        }
      } catch (err) {
        console.error("Critical auth error:", err);
      } finally {
        if (mounted) {
          console.log("[Auth:initSession] Initialization complete.");
          setLoading(false);
        }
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
   const authStatus = loading ? 'loading' : (session ? 'authenticated' : 'unauthenticated');
 
   return (
     <AuthContext.Provider
       value={{
         user,
         session,
         loading,
         isAnonymous,
         authStatus,
         signInAnonymously: async () => {
           console.log("[Auth:signInAnonymously] Explicit call");
           await supabase.auth.signInAnonymously();
         },
          signOut: async () => {
            console.log("[Auth:signOut] Explicit call");
            resetBootstrapCache();
            lastBootstrappedUser.current = null;
            
            const currentPath = window.location.pathname;
            const restricted = ['/agenda', '/fluxos'].some(p => currentPath.startsWith(p));
            
            await supabase.auth.signOut();
            
            if (restricted) {
              window.location.href = '/login';
            } else {
              setSession(null);
            }
          },
        bootstrapStage,
        bootstrapError,
        retryBootstrap: async () => {
          console.log("[Auth:retryBootstrap] Explicit call");
          if (user) void runBootstrap(user);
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
