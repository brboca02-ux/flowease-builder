import { useState, useEffect } from "react";
 import { useContentProfile } from "@/lib/agenda-api";
 import { useAuth } from "@/lib/auth";
 import { calculateCompleteness, isUserFullyValidated } from "@/lib/profile-utils";
import { Link } from "@tanstack/react-router";
import { motion, AnimatePresence } from "framer-motion";
import { AlertCircle, X, Sparkles, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

 const BANNER_COOLDOWN_MS = 12 * 60 * 60 * 1000;
 const MODAL_COOLDOWN_MS = 24 * 60 * 60 * 1000;
 const ALERT_DISMISS_KEY = "profile_alert_dismissed_at";
 const BANNER_DISMISS_KEY = "profile_banner_dismissed_at";
 const MODAL_DISMISS_KEY = "profile_modal_dismissed_at";

export function ProfileCompletionCall() {
  const { data: contentProfile, isLoading } = useContentProfile();
  const { accessLevel } = useAuth();
  const [showAlert, setShowAlert] = useState(false);
  const [showBanner, setShowBanner] = useState(false);
  const [showModal, setShowModal] = useState(false);

   useEffect(() => {
     if (isLoading || !contentProfile) return;

    const isFullyValidated = isUserFullyValidated(contentProfile);
    const { completeness } = calculateCompleteness(contentProfile);
    const now = Date.now();

     const isFullyValidatedVal = isUserFullyValidated(contentProfile);
     if (isFullyValidatedVal) {
      setShowAlert(false);
      setShowBanner(false);
      setShowModal(false);
      return;
    }

    // Only show messages if NOT fully validated
    if (!isFullyValidated) {
      // 1. Mandatory Alert (Priority 1)
      if (accessLevel === 'authenticated_incomplete') {
        const lastAlertDismiss = Number(localStorage.getItem(ALERT_DISMISS_KEY) || 0);
        if (now - lastAlertDismiss > 4 * 60 * 60 * 1000) {
          setShowAlert(true);
        } else {
          setShowAlert(false);
        }
      } else {
        setShowAlert(false);
      }

      // 2. Optimization Banner (Priority 2) - Only show if alert is not visible
      if (!showAlert) {
        const lastBannerDismiss = Number(localStorage.getItem(BANNER_DISMISS_KEY) || 0);
        if (now - lastBannerDismiss > BANNER_COOLDOWN_MS) {
          setShowBanner(true);
        } else {
          setShowBanner(false);
        }
      } else {
        setShowBanner(false);
      }

      // 3. Modal logic (Priority 3)
      const lastModalDismiss = Number(localStorage.getItem(MODAL_DISMISS_KEY) || 0);
      if (now - lastModalDismiss > MODAL_COOLDOWN_MS && (completeness < 40 || now % 3 === 0)) {
        setShowModal(true);
      } else {
        setShowModal(false);
      }
    } else {
      // If fully validated, ensure everything is closed immediately
      setShowAlert(false);
      setShowBanner(false);
      setShowModal(false);
    }
  }, [contentProfile, isLoading, accessLevel, showAlert]);

  const dismissAlert = () => {
    localStorage.setItem(ALERT_DISMISS_KEY, Date.now().toString());
    setShowAlert(false);
  };

  const dismissBanner = () => {
    localStorage.setItem(BANNER_DISMISS_KEY, Date.now().toString());
    setShowBanner(false);
  };

  const dismissModal = () => {
    localStorage.setItem(MODAL_DISMISS_KEY, Date.now().toString());
    setShowModal(false);
  };

   if (isLoading || !contentProfile || accessLevel === 'guest_readonly') return null;

  return (
    <>
      {/* Priority 1: Mandatory Alert */}
      <AnimatePresence>
        {showAlert && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-b border-amber-500/20 bg-amber-500/10"
          >
            <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-2 text-[11px] font-semibold">
              <div className="flex items-center gap-2 text-amber-700">
                <AlertCircle className="size-3.5" />
                <p>
                  ✨ Seu perfil pode ser aprimorado para resultados mais precisos.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Button asChild variant="link" size="sm" className="h-auto p-0 font-bold text-amber-700">
                  <Link to="/agenda/ops" search={{ tab: "setup" }}>
                    Aprimorar Perfil
                  </Link>
                </Button>
                <button
                  onClick={dismissAlert}
                  className="rounded-full p-1 text-amber-600/50 hover:bg-amber-500/10 hover:text-amber-600"
                >
                  <X className="size-3" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

       {/* Priority 2: Optimization Banner */}
      <AnimatePresence>
        {showBanner && !showAlert && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-b border-amber-500/20 bg-amber-500/5"
          >
            <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-2.5 text-xs">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-400">
                <div className="rounded-full bg-amber-500/20 p-1">
                  <Sparkles className="size-3 text-amber-600 dark:text-amber-400" />
                </div>
                <p>
                  <span className="font-bold uppercase tracking-wider text-[10px] mr-2">Personalização:</span>
                  Complete alguns campos para melhorar a assertividade da IA.{" "}
                  <span className="hidden sm:inline">
                    Aperfeiçoe seu perfil para resultados mais assertivos.
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Button asChild variant="link" className="h-auto p-0 font-bold text-amber-700 dark:text-amber-400">
                  <Link to="/agenda/ops" search={{ tab: "setup" }}>
                    Configurar agora
                  </Link>
                </Button>
                <button
                  onClick={dismissBanner}
                  className="rounded-full p-1 text-amber-600/50 hover:bg-amber-500/10 hover:text-amber-600"
                >
                  <X className="size-3" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Popup / Modal Inteligente */}
      <Dialog open={showModal} onOpenChange={(open) => !open && dismissModal()}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <div className="mx-auto mb-4 grid size-12 place-items-center rounded-full bg-primary/10 text-primary">
              <Sparkles className="size-6" />
            </div>
            <DialogTitle className="text-center text-xl">Melhore seus Resultados</DialogTitle>
            <DialogDescription className="text-center">
              Você pode continuar usando a plataforma normalmente, mas completar seu perfil 
              permite que a IA gere conteúdos muito mais alinhados ao seu negócio.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-4">
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <div className={cn("size-2 rounded-full", contentProfile.company_name ? "bg-emerald-500" : "bg-muted")} />
                Nome do Negócio
              </div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <div className={cn("size-2 rounded-full", contentProfile.core_offer ? "bg-emerald-500" : "bg-muted")} />
                Oferta Principal
              </div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <div className={cn("size-2 rounded-full", contentProfile.communication_tone ? "bg-emerald-500" : "bg-muted")} />
                Tom de Voz
              </div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <div className={cn("size-2 rounded-full", (contentProfile.services_list?.length || 0) > 0 ? "bg-emerald-500" : "bg-muted")} />
                Tópicos de Serviço
              </div>
            </div>
          </div>
          <DialogFooter className="flex-col gap-2 sm:flex-col">
            <Button asChild className="w-full gap-2 py-6 text-base font-bold shadow-lg shadow-primary/20">
              <Link to="/agenda/ops" search={{ tab: "setup" }} onClick={dismissModal}>
                Personalizar agora <ArrowRight className="size-4" />
              </Link>
            </Button>
            <Button variant="ghost" className="w-full text-xs text-muted-foreground hover:bg-transparent" onClick={dismissModal}>
              Continuar usando normalmente
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}