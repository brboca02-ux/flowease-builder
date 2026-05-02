import { useState, useEffect } from "react";
import { useContentProfile } from "@/lib/agenda-api";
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

const BANNER_COOLDOWN_MS = 12 * 60 * 60 * 1000; // 12 hours
const MODAL_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24 hours

export function ProfileCompletionCall() {
  const { data: contentProfile, isLoading } = useContentProfile();
  const [showBanner, setShowBanner] = useState(false);
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    if (isLoading || !contentProfile) return;

    const completeness = contentProfile.profile_completeness ?? 0;
    const criticalFields = [
      "company_name",
      "niche",
      "core_offer",
      "site_url",
      "primary_cta",
      "communication_tone",
    ];
    
    const hasCriticalPending = criticalFields.some(
      (f) => !contentProfile[f as keyof typeof contentProfile]
    );

    const needsAttention = completeness < 70 || hasCriticalPending;

    if (!needsAttention) {
      setShowBanner(false);
      setShowModal(false);
      return;
    }

    // Check cooldowns
    const now = Date.now();
    const lastBannerDismiss = Number(localStorage.getItem("profile_banner_dismissed_at") || 0);
    const lastModalDismiss = Number(localStorage.getItem("profile_modal_dismissed_at") || 0);

    if (now - lastBannerDismiss > BANNER_COOLDOWN_MS) {
      setShowBanner(true);
    }

    // Modal is more restrictive: only if very incomplete (< 40) or after some time
    if (now - lastModalDismiss > MODAL_COOLDOWN_MS && (completeness < 40 || now % 3 === 0)) {
      setShowModal(true);
    }
  }, [contentProfile, isLoading]);

  const dismissBanner = () => {
    localStorage.setItem("profile_banner_dismissed_at", Date.now().toString());
    setShowBanner(false);
  };

  const dismissModal = () => {
    localStorage.setItem("profile_modal_dismissed_at", Date.now().toString());
    setShowModal(false);
  };

  if (isLoading || !contentProfile) return null;

  return (
    <>
      {/* Top Banner Alerta */}
      <AnimatePresence>
        {showBanner && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-b border-amber-500/20 bg-amber-500/5"
          >
            <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-2 text-xs">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-400">
                <AlertCircle className="size-3.5 shrink-0" />
                <p>
                  Falta pouco para você usar a ferramenta completa.{" "}
                  <span className="hidden sm:inline">
                    Complete seu perfil para ter resultados mais precisos.
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Link
                  to="/agenda/ops"
                  search={{ tab: "setup" }}
                  className="font-bold text-amber-700 underline underline-offset-2 hover:text-amber-900 dark:text-amber-300 dark:hover:text-amber-100"
                >
                  Completar perfil
                </Link>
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
            <DialogTitle className="text-center text-xl">Potencialize sua IA</DialogTitle>
            <DialogDescription className="text-center">
              Falta pouco para liberar todo o potencial da ferramenta. Complete seu perfil para
              gerar conteúdos e análises muito mais precisas e alinhadas ao seu negócio.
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
                Tom de Comunicação
              </div>
            </div>
          </div>
          <DialogFooter className="flex-col gap-2 sm:flex-col">
            <Button asChild className="w-full gap-2 py-6 text-base font-bold shadow-lg shadow-primary/20">
              <Link to="/agenda/ops" search={{ tab: "setup" }} onClick={dismissModal}>
                Completar agora <ArrowRight className="size-4" />
              </Link>
            </Button>
            <Button variant="ghost" className="w-full text-xs text-muted-foreground" onClick={dismissModal}>
              Continuar assim mesmo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}