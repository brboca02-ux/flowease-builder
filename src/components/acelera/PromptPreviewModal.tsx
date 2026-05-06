import { motion, AnimatePresence } from "framer-motion";
import { X, Rocket, AlertCircle, CheckCircle2, Fingerprint, Edit3, Save, RefreshCcw } from "lucide-react";
import { buildFinalPromptPreview, validateInputs, type AceleraSetup } from "@/lib/prompt-sanitizer";
import CryptoJS from "crypto-js";
import { useMemo, useState, useEffect } from "react";
import { PromptDiffViewer } from "./PromptDiffViewer";
import { toast } from "sonner";

export function PromptPreviewModal({ open, setup, fullPrompt, onClose, onConfirm }: {
  open: boolean;
  setup: AceleraSetup;
  fullPrompt: string;
  onClose: () => void;
  onConfirm: (overrides?: { finalPrompt: string }) => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editedPrompt, setEditedPrompt] = useState(fullPrompt);

  // Sync if fullPrompt changes from parent
  useEffect(() => {
    setEditedPrompt(fullPrompt);
  }, [fullPrompt]);

  const v = validateInputs(setup);
  
  // Validação de integridade: O prompt mostrado deve ser idêntico ao que o sanitizer gera agora
  const currentSanitizedPreview = buildFinalPromptPreview(setup);
  const isIntegrityOK = fullPrompt === currentSanitizedPreview;

  const currentPrompt = isEditing ? editedPrompt : (editedPrompt || fullPrompt);
  const isPromptModified = editedPrompt !== fullPrompt;

  const promptHash = useMemo(() => {
    return CryptoJS.SHA256(currentPrompt).toString().substring(0, 12).toUpperCase();
  }, [currentPrompt]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="relative flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-amber-500/30 bg-gradient-to-b from-slate-900 to-slate-950 shadow-[0_0_60px_-10px_rgba(212,175,55,0.4)]"
            initial={{ scale: 0.95, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 20 }}
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 bg-slate-950/50 px-5 py-3">
              <div>
                <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-amber-300">
                  ◆ Preview do Prompt Final
                </h2>
                <div className="mt-0.5 flex items-center gap-2">
                  <p className="text-[11px] text-white/50">
                    Confira antes de gerar {setup.count} criativos
                  </p>
                  <div className="flex items-center gap-1 rounded bg-white/5 px-1.5 py-0.5 text-[9px] font-mono text-amber-400/70 border border-amber-500/20">
                    <Fingerprint className="size-2.5" />
                    ID: {promptHash}
                  </div>
                </div>
              </div>
              <button
                onClick={onClose}
                className="rounded-md p-1 text-white/50 hover:bg-white/10 hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {/* Diff Viewer (Show only if modified) */}
              {isPromptModified && !isEditing && (
                <PromptDiffViewer 
                  oldText={fullPrompt} 
                  newText={editedPrompt} 
                  oldLabel="Prompt Automático"
                  newLabel="Prompt Customizado"
                />
              )}

              {/* Validations */}
              <div className="space-y-1.5">
                {v.errors.map((e) => (
                  <div
                    key={e}
                    className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200"
                  >
                    <AlertCircle className="mt-0.5 size-3.5 shrink-0" /> {e}
                  </div>
                ))}
                {v.warnings.map((w) => (
                  <div
                    key={w}
                    className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
                  >
                    <AlertCircle className="mt-0.5 size-3.5 shrink-0" /> {w}
                  </div>
                ))}
                {v.ok && v.warnings.length === 0 && (
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                    <CheckCircle2 className="size-3.5" /> Tudo validado — pronto para gerar.
                  </div>
                )}
              </div>

              {/* Prompt preview / Editor */}
              <div className="relative group">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-white/40">
                    {isEditing ? "Modo de Edição Direta" : "Corpo do Prompt"}
                  </span>
                  <div className="flex items-center gap-2">
                    {isPromptModified && (
                      <button
                        onClick={() => {
                          setEditedPrompt(fullPrompt);
                          toast.info("Prompt restaurado para o original.");
                        }}
                        className="flex items-center gap-1 text-[10px] font-bold text-amber-500/60 hover:text-amber-500 transition-colors"
                      >
                        <RefreshCcw className="size-3" /> Restaurar
                      </button>
                    )}
                    <button
                      onClick={() => setIsEditing(!isEditing)}
                      className="flex items-center gap-1.5 rounded-md bg-white/5 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/60 transition hover:bg-white/10 hover:text-white border border-white/10"
                    >
                      {isEditing ? <><Save className="size-3" /> Salvar</> : <><Edit3 className="size-3" /> Editar Prompt</>}
                    </button>
                  </div>
                </div>

                {isEditing ? (
                  <textarea
                    value={editedPrompt}
                    onChange={(e) => setEditedPrompt(e.target.value)}
                    className="w-full min-h-[300px] max-h-[50vh] overflow-y-auto rounded-lg border border-amber-500/30 bg-slate-950 p-4 font-mono text-[11px] leading-relaxed text-white/90 focus:border-amber-500/50 focus:outline-none focus:ring-1 focus:ring-amber-500/30 transition-all"
                    autoFocus
                  />
                ) : (
                  <pre className="max-h-[40vh] overflow-y-auto whitespace-pre-wrap rounded-lg border border-white/10 bg-slate-950 p-4 font-mono text-[11px] leading-relaxed text-white/80">
                    {editedPrompt}
                  </pre>
                )}
                
                {!isEditing && !isIntegrityOK && !isPromptModified && (
                   <div className="mt-2 flex items-center gap-2 rounded-md border border-red-500/50 bg-red-500/10 px-3 py-1.5 text-[10px] text-red-400">
                     <AlertCircle className="size-3" />
                     Aviso: O preview pode estar dessincronizado com os inputs atuais.
                   </div>
                )}
              </div>
            </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between gap-3 border-t border-white/10 bg-slate-950/50 px-5 py-3">
              <button
                onClick={onClose}
                className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-xs font-medium text-white/70 transition hover:bg-white/10"
              >
                Voltar e ajustar
              </button>
              <button
                onClick={() => {
                  if (isEditing) {
                    setIsEditing(false);
                    toast.success("Prompt atualizado com sucesso!");
                    return;
                  }
                  onConfirm({ finalPrompt: editedPrompt });
                }}
                disabled={!v.ok || (isEditing && !editedPrompt.trim())}
                className="group relative flex items-center gap-2 overflow-hidden rounded-lg bg-gradient-to-r from-amber-400 via-amber-500 to-amber-600 px-5 py-2.5 text-xs font-black uppercase tracking-wider text-slate-950 shadow-[0_0_30px_-5px_rgba(212,175,55,0.6)] transition disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/30 to-transparent transition-transform duration-1000 group-hover:translate-x-full" />
                {isEditing ? <Save className="size-4" /> : <Rocket className="size-4" />}
                {isEditing ? "Salvar Alterações" : `Confirmar e Gerar ${setup.count}`}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
