import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent, useRef } from "react";
import { z } from "zod";
import { fallback, zodValidator } from "@tanstack/zod-adapter";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { toast } from "sonner";
 import { Loader2, Mail, Lock, Sparkles } from "lucide-react";
 import { isSafePath } from "@/lib/utils";
import { migrateVisitorData, logVisitorActivity } from "@/lib/visitor-audit";

  const loginSearchSchema = z.object({
    redirect: fallback(z.string(), "/").default("/"),
    mode: fallback(z.enum(["signin", "signup", "forgot"]), "signin").default("signin"),
    expired: fallback(z.string(), "").optional(),
  });

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Entrar — AutoFlow Academy" },
      { name: "description", content: "Acesse sua conta para gerenciar a agenda e o piloto automático do Instagram." },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  validateSearch: zodValidator(loginSearchSchema),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const search = useSearch({ from: "/login" });
  const { user, loading: authLoading, isAnonymous, session } = useAuth();
  const anonUserIdRef = useRef<string | null>(null);

  const [tab, setTab] = useState<"signin" | "signup" | "forgot">(search.mode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
    const [busy, setBusy] = useState(false);
    const [lastError, setLastError] = useState<string | null>(null);
    const [securityWarning, setSecurityError] = useState<string | null>(null);
 
    const isValidRedirect = (url: string) => {
      if (!url) return true;
      // Block external URLs and protocol-relative URLs
      if (url.startsWith('http') || url.startsWith('//')) return false;
      // Must start with /
      return url.startsWith('/');
    };
 
    useEffect(() => {
    console.log("[AUTH-DEBUG] LoginPage Search Redirect:", typeof search.redirect, search.redirect);
      if (search.redirect && !isValidRedirect(search.redirect)) {
        setSecurityError("O endereço de redirecionamento fornecido é inválido ou externo.");
      }
    }, [search.redirect]);
  const [debugInfo, setDebugInfo] = useState<string | null>(null);

  // Capture current anonymous ID if present
  useEffect(() => {
    console.log("[AUTH-DEBUG] LoginPage Search Redirect:", typeof search.redirect, search.redirect);
    if (isAnonymous && user?.id) {
      anonUserIdRef.current = user.id;
    }
  }, [user?.id, isAnonymous]);

  // Já logado (não anônimo)? Redireciona automaticamente.
  useEffect(() => {
    console.log("[AUTH-DEBUG] LoginPage Search Redirect:", typeof search.redirect, search.redirect);
    let mounted = true;
    const hasFullSession = session && user && !isAnonymous;
    
    if (!authLoading && hasFullSession) {
      const handleMigration = async () => {
        if (anonUserIdRef.current && anonUserIdRef.current !== user.id) {
          try {
            console.log("[Login:Migration] Migrating from", anonUserIdRef.current, "to", user.id);
            await migrateVisitorData(anonUserIdRef.current, user.id);
            if (mounted) toast.success("Seus rascunhos foram migrados com sucesso!");
          } catch (err) {
            console.warn("Migration error (non-critical):", err);
          } finally {
            anonUserIdRef.current = null;
          }
        }
        
        if (mounted) {
          let target = typeof search.redirect === "string" ? search.redirect : "/";
          if (!isValidRedirect(target)) {
            console.warn("[Security] External redirect blocked during login success:", target);
            target = '/';
          }

          console.log("[AUTH-DEBUG] target typeof:", typeof target, target); console.log("[Login:Redirect] Target:", target, "hasFullSession:", session && user && !isAnonymous, "authLoading:", authLoading);
          console.log("[DEBUG:Login] Navigating to target:", typeof target, target); void navigate({ to: target as any, replace: true }).catch(err => {
            console.error("Navigation error:", err);
            console.log("[DEBUG:Login] window.location.href =", typeof target, target); window.location.href = String(target);
          });
        }
      };
      
      handleMigration();
    }
    return () => { mounted = false; };
  }, [user?.id, authLoading, isAnonymous, session?.access_token]);

  // Mantém ?mode= sincronizado com a tab para deep-links amigáveis
  useEffect(() => {
    console.log("[AUTH-DEBUG] LoginPage Search Redirect:", typeof search.redirect, search.redirect);
    if (tab !== search.mode) {
      void navigate({
        to: "/login",
        search: { ...search, mode: tab },
        replace: true,
      });
    }
  }, [tab, search.mode, search]);

  async function handleGoogle() {
    setBusy(true);
    setLastError(null);
    try {
      const callbackUrl = `${window.location.origin}/auth/callback`;
      console.log("[Login:Google] Callback:", callbackUrl);
      
      const result = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callbackUrl,
          queryParams: {
            access_type: "offline",
            prompt: "consent",
          },
        },
      });

      if (result && "error" in result && result.error) {
        console.error("Google login error:", result.error);
        const msg = `Falha no Google: ${result.error.message ?? "tente novamente"}`;
        setLastError(msg);
        toast.error(msg);
        setBusy(false);
        return;
      }

      if (result && "redirected" in result && result.redirected) {
        return;
      }
    } catch (e) {
      console.error("Unexpected Google error:", e);
      const msg = `Erro Google: ${(e as Error).message}`;
      setLastError(msg);
      toast.error(msg);
      setBusy(false);
    }
  }

   async function handleSignIn(e: FormEvent) {
     e.preventDefault();
     if (busy) return;
     if (!email.includes("@")) {
       toast.error("Por favor, insira um e-mail válido.");
       return;
     }
     setBusy(true);
     setLastError(null);
     
     try {
       const { data, error } = await supabase.auth.signInWithPassword({ 
         email: email.trim(), 
         password 
       });
       
       if (error) {
         let msg = "Não foi possível fazer login. Verifique os dados.";
         if (error.status === 400) {
           if (/invalid login credentials/i.test(error.message)) {
             msg = "E-mail ou senha incorretos.";
           } else if (/email.*not found/i.test(error.message)) {
             msg = "E-mail não cadastrado.";
           }
         } else if (error.status === 422 || error.status === 429) {
           msg = error.status === 429 ? "Muitas tentativas. Tente novamente em instantes." : "Dados inválidos.";
         }
         
         setLastError(msg);
         toast.error(msg);
       } else {
         toast.success("Bem-vindo de volta!");
       }
     } catch (err) {
       toast.error("Erro temporário ao conectar. Tente novamente.");
     } finally {
       setBusy(false);
     }
   }

   async function handleSignUp(e: FormEvent) {
     e.preventDefault();
     if (busy) return;
     if (password.length < 8) {
       toast.error("A senha deve ter pelo menos 8 caracteres.");
       return;
     }
     setBusy(true);
     setLastError(null);
     try {
       const { error } = await supabase.auth.signUp({
         email: email.trim(),
         password,
         options: {
           emailRedirectTo: `${window.location.origin}/auth/callback`,
         },
       });
 
       if (error) {
         let msg = error.message;
         if (error.status === 400) {
           if (/already registered/i.test(error.message)) {
             msg = "Este e-mail já tem conta. Use 'Entrar'.";
           } else if (/password.*weak|pwned|leaked/i.test(error.message)) {
             msg = "Senha fraca ou já vazada. Escolha outra.";
           } else {
             msg = "Falha ao criar conta. Verifique os dados.";
           }
         }
         setLastError(msg);
         toast.error(msg);
       } else {
         toast.success("Conta criada! Verifique seu e-mail para confirmar.");
         setTab("signin");
       }
     } catch (err) {
       toast.error("Erro ao criar conta. Tente novamente.");
     } finally {
       setBusy(false);
     }
   }


  async function handleForgot(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
    });
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Se o e-mail existir, enviaremos um link de recuperação.");
    setTab("signin");
  }

  return (
    <div className="grid min-h-screen place-items-center bg-background px-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div
            className="mx-auto mb-3 grid size-12 place-items-center rounded-xl text-white shadow-lg"
            style={{
              background:
                "linear-gradient(135deg, var(--brand-buffer) 0%, var(--brand-instagram) 100%)",
            }}
          >
            <Sparkles className="size-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">AutoFlow Academy</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Sua agenda e o piloto automático do Instagram, em um lugar só.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
          <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="signin">Entrar</TabsTrigger>
              <TabsTrigger value="signup">Criar conta</TabsTrigger>
              <TabsTrigger value="forgot">Esqueci</TabsTrigger>
            </TabsList>

             <TabsContent value="signin" className="mt-4 space-y-4">
              {search.expired === 'true' && (
                <div className="rounded-lg bg-amber-500/10 p-3 text-sm text-amber-700 border border-amber-500/20">
                  Sua sessão expirou por segurança. Faça login novamente.
                </div>
              )}
              {securityWarning && (
                <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive border border-destructive/20">
                  {securityWarning}
                </div>
              )}
              {lastError && (
                <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive flex flex-col gap-2 border border-destructive/20">
                  <p className="font-medium">Erro no acesso</p>
                  <p className="text-xs opacity-90">{lastError}</p>
                  {debugInfo && (
                    <div className="mt-2 pt-2 border-t border-destructive/10">
                      <p className="text-[10px] font-mono opacity-50 uppercase tracking-tighter">Debug Info</p>
                      <pre className="text-[10px] font-mono bg-black/5 p-1.5 rounded mt-1 overflow-x-auto">
                        {debugInfo}
                      </pre>
                    </div>
                  )}
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="w-fit h-7 text-[11px] mt-1"
                    onClick={() => {
                      setLastError(null);
                      setDebugInfo(null);
                    }}
                  >
                    Tentar novamente
                  </Button>
                </div>
              )}

              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={handleGoogle}
                disabled={busy}
              >
                {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : <GoogleIcon />}
                Continuar com Google
              </Button>
              <Divider />
              <form onSubmit={handleSignIn} className="space-y-3">
                <Field
                  id="signin-email"
                  label="E-mail"
                  type="email"
                  icon={<Mail className="size-4" />}
                  value={email}
                  onChange={setEmail}
                  required
                  autoComplete="email"
                />
                <Field
                  id="signin-password"
                  label="Senha"
                  type="password"
                  icon={<Lock className="size-4" />}
                  value={password}
                  onChange={setPassword}
                  required
                  autoComplete="current-password"
                />
                 <Button type="submit" className="w-full" disabled={busy}>
                   {busy ? (
                     <>
                       <Loader2 className="mr-2 size-4 animate-spin" />
                       Entrando...
                     </>
                   ) : "Entrar"}
                 </Button>
              </form>
            </TabsContent>

            <TabsContent value="signup" className="mt-4 space-y-4">
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={handleGoogle}
                disabled={busy}
              >
                {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : <GoogleIcon />}
                Criar conta com Google
              </Button>
              <Divider />
              <form onSubmit={handleSignUp} className="space-y-3">
                <Field
                  id="signup-email"
                  label="E-mail"
                  type="email"
                  icon={<Mail className="size-4" />}
                  value={email}
                  onChange={setEmail}
                  required
                  autoComplete="email"
                />
                <Field
                  id="signup-password"
                  label="Senha (mínimo 8 caracteres)"
                  type="password"
                  icon={<Lock className="size-4" />}
                  value={password}
                  onChange={setPassword}
                  required
                  minLength={8}
                  autoComplete="new-password"
                />
                 <Button type="submit" className="w-full" disabled={busy || password.length < 8}>
                   {busy ? (
                     <>
                       <Loader2 className="mr-2 size-4 animate-spin" />
                       Criando conta...
                     </>
                   ) : "Criar conta"}
                 </Button>
                <p className="text-center text-xs text-muted-foreground">
                  Você receberá um e-mail para confirmar antes de poder entrar.
                </p>
              </form>
            </TabsContent>

            <TabsContent value="forgot" className="mt-4 space-y-3">
              <p className="text-sm text-muted-foreground">
                Informe seu e-mail. Enviaremos um link para você redefinir a senha.
              </p>
              <form onSubmit={handleForgot} className="space-y-3">
                <Field
                  id="forgot-email"
                  label="E-mail"
                  type="email"
                  icon={<Mail className="size-4" />}
                  value={email}
                  onChange={setEmail}
                  required
                  autoComplete="email"
                />
                <Button type="submit" className="w-full" disabled={busy}>
                  {busy && <Loader2 className="mr-2 size-4 animate-spin" />}
                  Enviar link
                </Button>
              </form>
            </TabsContent>
          </Tabs>
        </div>

        <div className="mt-4">
          <Button
            variant="ghost"
            className="w-full text-muted-foreground hover:text-foreground"
             onClick={async () => {
               if (busy) return;
               setBusy(true);
               try {
                 const { error } = await supabase.auth.signInAnonymously();
                 if (error) throw error;
               } catch (err) {
                 toast.error("Não foi possível entrar como visitante.");
                 setBusy(false);
               }
             }}
            disabled={busy}
          >
            {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
            Entrar como visitante
          </Button>
        </div>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Ao continuar, você concorda com a política de uso.{" "}
          <Link to="/" className="underline-offset-2 hover:underline">
            Voltar à home
          </Link>
        </p>
      </div>
    </div>
  );
}

function Divider() {
  return (
    <div className="relative">
      <div className="absolute inset-0 flex items-center">
        <span className="w-full border-t border-border" />
      </div>
      <div className="relative flex justify-center text-xs uppercase tracking-wider">
        <span className="bg-card px-2 text-muted-foreground">ou com e-mail</span>
      </div>
    </div>
  );
}

interface FieldProps {
  id: string;
  label: string;
  type: string;
  value: string;
  onChange: (v: string) => void;
  icon?: React.ReactNode;
  required?: boolean;
  minLength?: number;
  autoComplete?: string;
}

function Field({ id, label, type, value, onChange, icon, required, minLength, autoComplete }: FieldProps) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        {icon && (
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
            {icon}
          </span>
        )}
        <Input
          id={id}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required={required}
          minLength={minLength}
          autoComplete={autoComplete}
          className={icon ? "pl-9" : undefined}
        />
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="mr-2 size-4" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.16c-.27 1.4-1.07 2.59-2.28 3.39v2.82h3.69C21.7 18.79 23 15.83 23 12.27z"
      />
      <path
        fill="#34A853"
        d="M12 23c3.08 0 5.65-1.02 7.54-2.78l-3.69-2.82c-1.02.69-2.34 1.1-3.85 1.1-2.96 0-5.47-2-6.36-4.69H1.86v2.91A11 11 0 0 0 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.64 13.81A6.6 6.6 0 0 1 5.27 12c0-.62.13-1.24.37-1.81V7.28H1.86A11 11 0 0 0 1 12c0 1.78.42 3.45 1.16 4.92l3.48-2.71z"
      />
      <path
        fill="#EA4335"
        d="M12 5.5c1.67 0 3.16.57 4.34 1.71l3.26-3.26C17.65 2.05 15.08 1 12 1A11 11 0 0 0 1.86 7.28l3.78 2.91C6.53 7.5 9.04 5.5 12 5.5z"
      />
    </svg>
  );
}
