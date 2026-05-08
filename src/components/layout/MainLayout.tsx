 import React, { useState, useEffect, useRef, useLayoutEffect, useMemo } from "react";
 import { Link, useMatches, useLocation, Outlet, useNavigate } from "@tanstack/react-router";
 import { motion } from "framer-motion";
 import { 
   Home, 
   Sparkles, 
   Calendar, 
   CheckSquare, 
   TrendingUp, 
   Activity, 
   LogOut, 
   AlertCircle,
   Settings,
   RefreshCw
 } from "lucide-react";
 import { Button } from "@/components/ui/button";
 import { useAuth } from "@/lib/auth";
 import { useProfile, usePendingApprovalCount, useGlobalRealtimeSync, useContentProfile } from "@/lib/agenda-api";
 import { SystemHealthBanner } from "@/components/agenda/SystemHealthBanner";
 import { RegistrationSuccessDialog } from "@/components/profile/RegistrationSuccessDialog";
 import { ProfileCompletionCall } from "@/components/profile/ProfileCompletionCall";
 import { MakeStatusAlert } from "./MakeStatusAlert";
 
 interface TabDef {
   to: string;
   label: string;
   icon: React.ComponentType<{ className?: string }>;
   exact: boolean;
   search?: Record<string, any>;
 }
 
 const MAIN_TABS: TabDef[] = [
   { to: "/home", label: "Cockpit", icon: Home, exact: true },
   { to: "/agenda/acelera-ia", label: "Criar", icon: Sparkles, exact: false },
   { to: "/agenda", label: "Agenda", icon: Calendar, exact: true },
   { to: "/agenda/aprovacao", label: "Aprovar", icon: CheckSquare, exact: true },
   { to: "/agenda/trends", label: "Ideias", icon: TrendingUp, exact: true },
   { to: "/agenda/ops", label: "Automações", icon: Activity, exact: false, search: { tab: 'overview' } },
 ];
 
 export function MainLayout({ children }: { children?: React.ReactNode }) {
   const { user, authStatus, signOut, isAnonymous, bootstrapStage, bootstrapError, retryBootstrap, refreshIsAdapted } = useAuth();
   const { data: profile } = useProfile();
   const { data: contentProfile } = useContentProfile();
   const [successOpen, setSuccessOpen] = useState(false);
   
   // Sync and state
   useGlobalRealtimeSync();
 
   useEffect(() => {
     if (contentProfile) {
       refreshIsAdapted(!!contentProfile.is_adapted, contentProfile);
     }
   }, [contentProfile, refreshIsAdapted]);
 
   if (authStatus === "loading" || bootstrapStage === "authenticating" || bootstrapStage === "creating_profile") {
     return (
       <div className="grid min-h-screen place-items-center bg-background">
         <div className="flex flex-col items-center gap-4 text-center">
           <div className="relative">
             <div className="size-12 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
             <div className="absolute inset-0 flex items-center justify-center">
               <Sparkles className="size-5 text-primary animate-pulse" />
             </div>
           </div>
           <div className="space-y-1">
             <p className="text-sm font-bold uppercase tracking-widest text-foreground">
               {bootstrapStage === "creating_profile" ? "Preparando seu ambiente" : "Autenticando"}
             </p>
             <p className="text-xs text-muted-foreground">
               {bootstrapStage === "creating_profile" ? "Garantindo que tudo esteja pronto para você..." : "Validando acesso..."}
             </p>
           </div>
         </div>
       </div>
     );
   }
 
   if (bootstrapStage === "failed") {
     return (
       <div className="grid min-h-screen place-items-center bg-background px-4">
         <div className="max-w-md w-full space-y-6 text-center">
           <div className="mx-auto size-16 rounded-full bg-destructive/10 flex items-center justify-center">
             <AlertCircle className="size-8 text-destructive" />
           </div>
           <div className="space-y-2">
             <h1 className="text-xl font-bold">Não conseguimos preparar seu perfil</h1>
             <p className="text-sm text-muted-foreground leading-relaxed">
               Ocorreu uma falha técnica ao configurar seu ambiente inicial. 
               Isso pode ser um problema temporário de conexão.
             </p>
             {bootstrapError && (
               <pre className="mt-4 p-3 bg-muted rounded-lg text-[10px] font-mono text-destructive text-left overflow-auto max-h-32">
                 {bootstrapError}
               </pre>
             )}
           </div>
           <div className="flex flex-col gap-2">
             <Button onClick={() => void retryBootstrap()} className="w-full gap-2">
               <RefreshCw className="size-4" /> Tentar novamente
             </Button>
             <Button variant="ghost" onClick={() => void signOut()} className="w-full">
               Sair e entrar de novo
             </Button>
           </div>
         </div>
       </div>
     );
   }
 
   return (
     <div className="flex h-screen flex-col bg-background">
       <RegistrationSuccessDialog 
         open={successOpen} 
         onOpenChange={setSuccessOpen}
       />
       <ProfileCompletionCall />
 
       {/* Header */}
       <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-card px-4">
         <div className="flex items-center gap-4">
           <Link to="/home" className="flex items-center gap-2">
             <div
               className="grid size-8 place-items-center rounded-lg text-white shadow-sm"
               style={{
                 background: "linear-gradient(135deg, var(--brand-buffer) 0%, var(--brand-instagram) 100%)",
               }}
             >
               <span className="text-sm font-black">⚡</span>
             </div>
             <span className="text-sm font-bold">AutoFlow</span>
           </Link>
         </div>
         
         <div className="flex items-center gap-3">
           <span className="hidden text-xs font-medium text-muted-foreground md:inline">
             {isAnonymous ? "Sessão Visitante" : user?.email}
           </span>
           <Link to="/agenda/ops" search={{ tab: 'setup' }} className="p-2 text-muted-foreground hover:text-foreground" title="Avançado">
             <Settings className="size-4" />
           </Link>
           <Button variant="ghost" size="sm" onClick={() => void signOut()} title={isAnonymous ? "Limpar Sessão" : "Sair"}>
             <LogOut className="size-4" />
           </Button>
         </div>
       </header>
 
       {/* Navigation Tabs */}
       <MainTabNav />
 
       {/* Alerts */}
       <SystemHealthBanner />
       <MakeStatusAlert />
 
       {/* Main Content */}
       <main className="flex-1 overflow-y-auto">
         {children || <Outlet />}
       </main>
     </div>
   );
 }
 
 function MainTabNav() {
   const location = useLocation();
   const currentPath = location.pathname;
   const tabRefs = useRef<Map<string, HTMLAnchorElement>>(new Map());
   const containerRef = useRef<HTMLDivElement>(null);
   const [indicator, setIndicator] = useState<{ left: number; width: number } | null>(null);
   const { data: pendingCount = 0 } = usePendingApprovalCount();
 
   const activeTab = [...MAIN_TABS]
     .sort((a, b) => b.to.length - a.to.length)
     .find((t) => (t.exact ? currentPath === t.to : currentPath.startsWith(t.to))) ?? MAIN_TABS[0];
 
   useLayoutEffect(() => {
     const el = tabRefs.current.get(activeTab.to);
     const container = containerRef.current;
     if (!el || !container) return;
     const elRect = el.getBoundingClientRect();
     const cRect = container.getBoundingClientRect();
     setIndicator({ left: elRect.left - cRect.left, width: elRect.width });
   }, [activeTab.to, currentPath]);
 
   return (
     <nav
       ref={containerRef}
       className="relative flex shrink-0 items-center gap-1 border-b border-border bg-card px-4"
     >
       {MAIN_TABS.map((tab) => {
         const Icon = tab.icon;
         const isActive = tab.to === activeTab.to;
         const showBadge = tab.to === "/agenda/aprovacao" && pendingCount > 0;
         
         return (
           <Link
             key={tab.to}
             to={tab.to as any}
             search={tab.search as any}
             ref={(el) => {
               if (el) tabRefs.current.set(tab.to, el);
               else tabRefs.current.delete(tab.to);
             }}
             className={`relative flex items-center gap-1.5 px-3 py-2 text-xs font-medium transition-colors ${
               isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"
             }`}
           >
             <Icon className="size-3.5" />
             {tab.label}
             {showBadge && (
               <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
                 {pendingCount}
               </span>
             )}
           </Link>
         );
       })}
       {indicator && (
         <motion.span
           layoutId="main-tab-indicator"
           className="absolute bottom-0 h-[2px] rounded-full bg-primary"
           initial={false}
           animate={{ left: indicator.left, width: indicator.width }}
           transition={{ type: "spring", stiffness: 380, damping: 30 }}
         />
       )}
     </nav>
   );
 }