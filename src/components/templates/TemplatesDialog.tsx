 import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
  import { TEMPLATES, NICHE_MAPPING, Template } from "./templateDefinitions";
 import { useWorkflowStore } from "@/store/workflowStore";
 import { useContentProfile } from "@/lib/agenda-api";
  import { ArrowRight, Clock, Star, Info, Target, AlertTriangle } from "lucide-react";
 import { toast } from "sonner";
 import { useMemo } from "react";
 import { Badge } from "@/components/ui/badge";
 import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
  import { getProfileFingerprint } from "@/lib/profile-utils";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

 export function TemplatesDialog({ open, onOpenChange }: Props) {
   const loadTemplate = useWorkflowStore((s) => s.loadTemplate);
   const { data: profile } = useContentProfile();
 
    const fingerprint = getProfileFingerprint(profile);

    const { rankedTemplates, isAdapted } = useMemo(() => {
      if (!profile) return { rankedTemplates: TEMPLATES.map(t => ({ ...t, matchScore: 0 })), isAdapted: false };

      const userNiche = (profile.niche || "").toLowerCase();
      const userOffer = (profile.core_offer || profile.main_offer || "").toLowerCase();
      const relevantTags = NICHE_MAPPING[userNiche] || [];
      const isProfileAdapted = profile.is_adapted;
      
      const ranked = TEMPLATES.map(tpl => {
        let score = 0;
        const tplTags = tpl.niche_tags || [];
        const tplTitle = tpl.title.toLowerCase();
        const tplDesc = tpl.description.toLowerCase();

        // Match 1: Direct Niche Mapping (High weight)
        if (relevantTags.some(tag => tplTags.includes(tag))) score += 60;
        
        // Match 2: Textual Niche Match
        if (userNiche && (tplTitle.includes(userNiche) || tplDesc.includes(userNiche))) score += 20;

        // Match 3: Offer Textual Match
        if (userOffer && (tplTitle.includes(userOffer) || tplDesc.includes(userOffer))) score += 20;

        // Penalty: If adapted and NO match, demote heavily
        if (isProfileAdapted && score === 0) score = -50;
        
        return { ...tpl, matchScore: score };
      })
      .filter(tpl => !isProfileAdapted || tpl.matchScore > -10) // Hide irrelevant templates for adapted profiles
      .sort((a, b) => b.matchScore - a.matchScore);

      return { rankedTemplates: ranked, isAdapted: isProfileAdapted };
    }, [fingerprint]); // Depends on the fingerprint for immediate reranking
 
   return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="!max-w-6xl h-[80vh] overflow-y-auto p-0">
        <DialogHeader className="border-b p-6 pb-4">
          <div className="flex items-center justify-between pr-8">
            <div>
              <DialogTitle className="text-2xl font-bold">Galeria de Modelos Quick Start</DialogTitle>
              <p className="text-sm text-muted-foreground">
                Modelos otimizados e ranqueados para seu perfil.
              </p>
            </div>
            {isAdapted ? (
              <Badge variant="outline" className="bg-indigo-50 text-indigo-700 border-indigo-200 gap-1.5 h-7">
                <Target className="size-3.5" /> PERFIL ADAPTADO
              </Badge>
            ) : (
              <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200 gap-1.5 h-7">
                <AlertTriangle className="size-3.5" /> PERFIL INCOMPLETO
              </Badge>
            )}
          </div>
        </DialogHeader>
         <div className="grid gap-5 p-6 md:grid-cols-2 xl:grid-cols-3">
           {rankedTemplates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => {
                loadTemplate(tpl.nodes, tpl.edges, tpl.title);
                onOpenChange(false);
                toast.success(`Template "${tpl.title}" carregado`, {
                  description: "Personalize os módulos no canvas.",
                });
              }}
               className="group relative flex flex-col rounded-xl border border-border bg-card p-5 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary hover:shadow-lg overflow-hidden"
             >
               {tpl.matchScore >= 50 && (
                 <div className="absolute top-0 right-0">
                   <div className="bg-primary text-primary-foreground text-[10px] font-bold px-3 py-1 rounded-bl-lg flex items-center gap-1">
                     <Star className="size-3 fill-current" /> RECOMENDADO
                   </div>
                 </div>
               )}
               <div className="flex items-center justify-between">
                 <div className="text-3xl">{tpl.emoji}</div>
                 {tpl.matchScore > 0 && (
                   <TooltipProvider>
                     <Tooltip>
                       <TooltipTrigger>
                         <Badge variant="outline" className="text-[9px] bg-emerald-50 text-emerald-700 border-emerald-200">
                           {tpl.matchScore}% MATCH
                         </Badge>
                       </TooltipTrigger>
                       <TooltipContent className="text-[10px]">
                         Este modelo é compatível com seu nicho de {profile?.niche}.
                       </TooltipContent>
                     </Tooltip>
                   </TooltipProvider>
                 )}
               </div>
              <h3 className="mt-3 text-lg font-semibold text-foreground">{tpl.title}</h3>
              <p className="mt-1 flex-1 text-sm text-muted-foreground">{tpl.description}</p>
              <div className="mt-4 flex flex-wrap items-center gap-1.5">
                {tpl.flow.map((step, i) => (
                  <div key={step} className="flex items-center gap-1.5">
                    <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-foreground">
                      {step}
                    </span>
                    {i < tpl.flow.length - 1 && (
                      <ArrowRight className="size-3 text-muted-foreground" />
                    )}
                  </div>
                ))}
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <Clock className="size-3" /> Setup: {tpl.setupTime}
                </span>
                <span className="text-xs font-semibold text-primary opacity-0 transition-opacity group-hover:opacity-100">
                  Usar template →
                </span>
              </div>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
