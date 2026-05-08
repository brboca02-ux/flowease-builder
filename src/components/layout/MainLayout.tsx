 import React, { useState, useEffect, useRef, useLayoutEffect } from "react";
 import { Link, useMatches, useLocation, Outlet } from "@tanstack/react-router";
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
   Settings
 } from "lucide-react";
 import { Button } from "@/components/ui/button";
 import { useAuth } from "@/lib/auth";
 import { useProfile, usePendingApprovalCount, useGlobalRealtimeSync } from "@/lib/agenda-api";
 import { SystemHealthBanner } from "@/components/agenda/SystemHealthBanner";
 import { MakeStatusAlert } from "./MakeStatusAlert";
 
 interface TabDef {
   to: string;
   label: string;
   icon: React.ComponentType<{ className?: string }>;
   exact: boolean;
 }
 
 const MAIN_TABS: TabDef[] = [
   { to: "/home", label: "Cockpit", icon: Home, exact: true },
   { to: "/agenda/acelera-ia", label: "Criar", icon: Sparkles, exact: false },
   { to: "/agenda", label: "Agenda", icon: Calendar, exact: true },
   { to: "/agenda/aprovacao", label: "Aprovar", icon: CheckSquare, exact: true },
   { to: "/agenda/trends", label: "Ideias", icon: TrendingUp, exact: true },
   { to: "/agenda/ops", label: "Automações", icon: Activity, exact: false },
 ];
 
 export function MainLayout({ children }: { children?: React.ReactNode }) {
   const { user, signOut, isAnonymous } = useAuth();
   const { data: profile } = useProfile();
   
   // Sync and state
   useGlobalRealtimeSync();
 
   return (
     <div className="flex h-screen flex-col bg-background">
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
             to={tab.to}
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