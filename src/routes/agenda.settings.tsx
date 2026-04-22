import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  useProfile,
  useUpdateProfile,
  useContentProfile,
  useUpdateContentProfile,
} from "@/lib/agenda-api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { COMMON_TIMEZONES } from "@/lib/timezone";
import { toast } from "sonner";
import { AutoPilotConfig } from "@/components/agenda/AutoPilotConfig";
import { SiteImportDialog } from "@/components/agenda/SiteImportDialog";

export const Route = createFileRoute("/agenda/settings")({
  head: () => ({ meta: [{ title: "Ajustes — Agenda Instagram" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const { data: profile } = useProfile();
  const { data: contentProfile } = useContentProfile();
  const updateProfile = useUpdateProfile();
  const updateContent = useUpdateContentProfile();

  const [tz, setTz] = useState("America/Sao_Paulo");
  const [bufferProfileId, setBufferProfileId] = useState("");
  const [niche, setNiche] = useState("");
  const [voice, setVoice] = useState("");
  const [audience, setAudience] = useState("");
  const [signature, setSignature] = useState("");
  const [forbidden, setForbidden] = useState("");
  const [siteUrl, setSiteUrl] = useState("");
  // Campos recém-importados pela IA (highlight visual temporário)
  const [highlighted, setHighlighted] = useState<Set<"niche" | "voice" | "audience" | "signature">>(new Set());

  useEffect(() => {
    if (highlighted.size === 0) return;
    const t = setTimeout(() => setHighlighted(new Set()), 6000);
    return () => clearTimeout(t);
  }, [highlighted]);

  useEffect(() => {
    if (profile) {
      setTz(profile.timezone);
      setBufferProfileId(profile.default_buffer_profile_id ?? "");
    }
  }, [profile]);

  useEffect(() => {
    if (contentProfile) {
      setNiche(contentProfile.niche ?? "");
      setVoice(contentProfile.voice_tone ?? "");
      setAudience(contentProfile.target_audience ?? "");
      setSignature((contentProfile.signature_phrases ?? []).join("\n"));
      setForbidden((contentProfile.forbidden_topics ?? []).join("\n"));
      setSiteUrl(contentProfile.site_url ?? "");
    }
  }, [contentProfile]);

  async function saveProfile() {
    try {
      await updateProfile.mutateAsync({
        timezone: tz,
        default_buffer_profile_id: bufferProfileId || null,
      });
      toast.success("Preferências salvas");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function saveContent() {
    try {
      await updateContent.mutateAsync({
        niche: niche || null,
        voice_tone: voice || null,
        target_audience: audience || null,
        site_url: siteUrl || null,
        signature_phrases: signature.split("\n").map((s) => s.trim()).filter(Boolean),
        forbidden_topics: forbidden.split("\n").map((s) => s.trim()).filter(Boolean),
      });
      toast.success("Perfil de conteúdo salvo");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="grid h-full grid-cols-1 gap-4 overflow-auto p-4 lg:grid-cols-2">
      {/* Coluna 1: Preferências + Piloto Automático */}
      <div className="space-y-4">
        <Card className="p-4">
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-muted-foreground">
            Preferências
          </h3>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="tz">Fuso horário</Label>
              <select
                id="tz"
                value={tz}
                onChange={(e) => setTz(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
              >
                {COMMON_TIMEZONES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bp">ID do perfil de publicação (opcional)</Label>
              <Input
                id="bp"
                value={bufferProfileId}
                onChange={(e) => setBufferProfileId(e.target.value)}
                placeholder="5f8a1b..."
              />
              <p className="text-xs text-muted-foreground">
                Deixe vazio para usar o configurado no servidor.
              </p>
            </div>

            <Button onClick={saveProfile} disabled={updateProfile.isPending} className="w-full">
              Salvar preferências
            </Button>
          </div>
        </Card>

        {/* Piloto Automático centro de controle */}
        <AutoPilotConfig />
      </div>

      {/* Coluna 2: Perfil de Conteúdo (com Import por IA) */}
      <Card className="p-4">
        <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
          Perfil de conteúdo (contexto da IA)
        </h3>
        <p className="mb-3 mt-1 text-xs text-muted-foreground">
          Quanto mais detalhes, melhores os posts gerados.
        </p>

        <div className="mb-3">
          <SiteImportDialog
            current={{ niche, voice, audience }}
            onApplied={(next) => {
              if (next.niche !== undefined) setNiche(next.niche);
              if (next.voice !== undefined) setVoice(next.voice);
              if (next.audience !== undefined) setAudience(next.audience);
              if (next.signature?.length) setSignature(next.signature.join("\n"));
            }}
          />
        </div>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="site">URL do seu site</Label>
            <Input
              id="site"
              value={siteUrl}
              onChange={(e) => setSiteUrl(e.target.value)}
              placeholder="https://dsvsolucoes.com.br"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="niche">Nicho</Label>
            <Input
              id="niche"
              value={niche}
              onChange={(e) => setNiche(e.target.value)}
              placeholder="Ex.: Recuperação de crédito"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="voice">Tom de voz</Label>
            <Input
              id="voice"
              value={voice}
              onChange={(e) => setVoice(e.target.value)}
              placeholder="Ex.: Autoridade empática, técnico mas acessível"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="aud">Audiência-alvo</Label>
            <Input
              id="aud"
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              placeholder="Ex.: Adultos 28-55 com nome negativado"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sig">Frases-assinatura (uma por linha)</Label>
            <Textarea
              id="sig"
              rows={3}
              value={signature}
              onChange={(e) => setSignature(e.target.value)}
              placeholder="DSV Soluções&#10;Pagamento antes do protocolo"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="forb">Tópicos proibidos (uma por linha)</Label>
            <Textarea
              id="forb"
              rows={3}
              value={forbidden}
              onChange={(e) => setForbidden(e.target.value)}
              placeholder="política&#10;religião"
            />
          </div>
          <Button onClick={saveContent} disabled={updateContent.isPending} className="w-full">
            Salvar perfil de conteúdo
          </Button>
        </div>
      </Card>
    </div>
  );
}
