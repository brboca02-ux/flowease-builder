import {
  Outlet,
  Link,
  createRootRouteWithContext,
  HeadContent,
  Scripts,
  retainSearchParams,
} from "@tanstack/react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/sonner";
 import { AuthProvider } from "@/lib/auth";
 import { IntentResumption } from "@/components/auth/IntentResumption";
import { BootstrapOverlay } from "@/components/profile/BootstrapOverlay";
import { ErrorBoundary } from "react-error-boundary";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

import appCss from "../styles.css?url";

interface RouterContext {
  queryClient: QueryClient;
}

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Página não encontrada</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          A página que você procura não existe ou foi movida.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Início
          </Link>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<RouterContext>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Lovable App" },
      { name: "description", content: "Flow Weaver is a no-code visual platform for building automated workflows." },
      { name: "author", content: "AutoFlow" },
      { property: "og:title", content: "Lovable App" },
      { property: "og:description", content: "Flow Weaver is a no-code visual platform for building automated workflows." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:title", content: "Lovable App" },
      { name: "twitter:description", content: "Flow Weaver is a no-code visual platform for building automated workflows." },
      { property: "og:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/RCq3SSMVRhfLbDWuvjxqJ4y2SvS2/social-images/social-1776777121134-Gemini_Generated_Image_tzirg8tzirg8tzir.webp" },
      { name: "twitter:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/RCq3SSMVRhfLbDWuvjxqJ4y2SvS2/social-images/social-1776777121134-Gemini_Generated_Image_tzirg8tzirg8tzir.webp" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
    ],
  }),
  search: {
    middlewares: [retainSearchParams(["view", "status"])],
  },
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function ErrorFallback({ error, resetErrorBoundary }: { error: any; resetErrorBoundary: () => void }) {
  const isAuthError = error?.message?.includes('400') || error?.status === 400 || error?.message?.includes('auth');

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md w-full text-center space-y-4 rounded-2xl border border-border bg-card p-8 shadow-sm">
        <AlertCircle className="mx-auto size-12 text-destructive" />
        <h2 className="text-xl font-bold text-foreground">Ocorreu um erro inesperado</h2>
        <p className="text-sm text-muted-foreground">
          {isAuthError 
            ? "Houve um problema com sua sessão de acesso. Por favor, tente entrar novamente." 
            : "Não conseguimos processar sua solicitação no momento."}
        </p>
        <div className="flex flex-col gap-2 pt-2">
          <Button onClick={resetErrorBoundary} className="w-full">
            Tentar novamente
          </Button>
          <Button variant="outline" onClick={() => window.location.href = '/login'} className="w-full">
            Ir para o Login
          </Button>
        </div>
      </div>
    </div>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  return (
    <QueryClientProvider client={queryClient}>
      <ErrorBoundary 
        FallbackComponent={ErrorFallback}
        onReset={() => {
          // Limpa cache se necessário ou redireciona
          if (window.location.pathname === '/login') {
            window.location.reload();
          }
        }}
      >
         <AuthProvider>
           <BootstrapOverlay>
             <IntentResumption />
             <Outlet />
           </BootstrapOverlay>
           <Toaster position="top-right" richColors closeButton />
         </AuthProvider>
      </ErrorBoundary>
    </QueryClientProvider>
  );
}
