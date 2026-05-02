import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
 import { Loader2, AlertCircle } from "lucide-react";
 import { isSafePath } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/auth/callback")({
  component: AuthCallbackPage,
});

function AuthCallbackPage() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleAuthCallback = async () => {
      try {
        // O supabase processa o hash/query automaticamente se detectSessionInUrl: true (padrão)
        // Mas vamos forçar o getSession para garantir que a sessão foi estabelecida
        // Aguarda um pequeno delay para garantir que o Supabase processou os tokens da URL
        // await new Promise(resolve => setTimeout(resolve, 500));
        
        const { data: { user }, error: sessionError } = await supabase.auth.getUser();
        const session = !!user;
        
        if (sessionError) {
          console.error("[AuthCallback] Session error:", sessionError);
          setError(sessionError.message);
          return;
        }

        if (user) {
          console.log("[AuthCallback] Session established for user:", user.id);
          toast.success("Login realizado com sucesso!");
          
          const params = new URLSearchParams(window.location.search);
          const hashParams = new URLSearchParams(window.location.hash.substring(1));
          
            let next = (params.get("next") || hashParams.get("next") || "/") as string;
            
            if (!isSafePath(next)) {
              console.warn("[Security] Safe redirect failed in callback, falling back to home:", next);
              next = "/";
            }
            
            console.log("[AUTH-DEBUG] next typeof:", typeof next, next); console.log("[DEBUG:AuthCallback] Navigating to next:", typeof next, next); void navigate({ to: next as any, replace: true });
        } else {
          // Se não houver sessão mas houver erro na URL (ex: acess_denied do OAuth)
          const params = new URLSearchParams(window.location.search);
          const errorMsg = params.get("error_description") || params.get("error") || "Falha na autenticação";
          
          if (errorMsg) {
            console.error("[AuthCallback] Auth error from URL:", errorMsg);
            setError(errorMsg);
          } else {
            console.warn("[AuthCallback] No session and no error parameters found.");
            void navigate({ to: "/login", replace: true });
          }
        }
      } catch (err) {
        console.error("[AuthCallback] Unexpected error:", err);
        setError("Ocorreu um erro inesperado ao processar o login.");
      }
    };

    void handleAuthCallback();
  }, [navigate]);

  if (error) {
    return (
      <div className="grid min-h-screen place-items-center bg-background px-4 text-center">
        <div className="max-w-sm space-y-4">
          <AlertCircle className="mx-auto size-12 text-destructive" />
          <h1 className="text-xl font-bold">Erro na autenticação</h1>
          <p className="text-sm text-muted-foreground">{error}</p>
          <button
            onClick={() => navigate({ to: "/login", replace: true })}
            className="w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Voltar para o login
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid min-h-screen place-items-center bg-background px-4 text-center">
      <div className="max-w-sm space-y-3">
        <Loader2 className="mx-auto size-10 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground font-medium animate-pulse">
          Finalizando sua autenticação...
        </p>
      </div>
    </div>
  );
}
