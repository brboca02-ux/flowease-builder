import { useState } from "react";
import { Zap, Loader2 } from "lucide-react";
import { PlusFeatureCard } from "./PlusFeatureCard";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { generateOneClickPosts, GeneratedOneClickPost } from "@/lib/acelera/one-click-posts";
import { OneClickPostsGrid } from "./OneClickPostsGrid";
import { toast } from "sonner";
import { useRevisaoHumanaStore } from "@/stores/revisaoHumanaStore";

export function OneClickTenPostsEntry() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [topic, setTopic] = useState("");
  const [objective, setObjective] = useState("authority");
  const [format, setFormat] = useState("Misto");
  const [generatedPosts, setGeneratedPosts] = useState<GeneratedOneClickPost[]>([]);
  
  const sendToReview = useRevisaoHumanaStore(s => s.sendToReview);

  const handleGenerate = async () => {
    if (!topic.trim()) {
      toast.error("Informe um tema para gerar os posts.");
      return;
    }

    setLoading(true);
    try {
      const { posts, source, warning } = await generateOneClickPosts({
        topic,
        objective,
        format,
      });
      setGeneratedPosts(posts);
      if (source === "ai") {
        toast.success(`${posts.length} posts gerados com IA.`);
      } else if (warning) {
        toast.warning(warning);
      } else {
        toast.message(`${posts.length} posts criados (modo local).`);
      }
    } catch (error) {
      toast.error("Erro ao gerar posts. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (id: string) => {
    const post = generatedPosts.find(p => p.id === id);
    if (!post) return;

    try {
      await sendToReview({
        sourceId: `one-click-${post.id}`,
        title: post.title,
        copy: post.copy,
        format: post.format,
        prompt: `Gerado via 1-Clique: ${topic} | ${objective}`,
      });
      
      setGeneratedPosts(prev => prev.filter(p => p.id !== id));
      toast.success("Post enviado para revisão!");
    } catch (error) {
      toast.error("Erro ao aprovar post.");
    }
  };

  const handleApproveAll = async () => {
    setLoading(true);
    let successCount = 0;
    
    for (const post of generatedPosts) {
      try {
        await sendToReview({
          sourceId: `one-click-${post.id}`,
          title: post.title,
          copy: post.copy,
          format: post.format,
          prompt: `Gerado via 1-Clique: ${topic} | ${objective}`,
        });
        successCount++;
      } catch (e) {
        console.error("Erro ao aprovar post em lote", e);
      }
    }
    
    setGeneratedPosts([]);
    setLoading(false);
    toast.success(`${successCount} posts enviados para revisão!`);
  };

  return (
    <>
      <PlusFeatureCard
        icon={Zap}
        title="1 Clique = 10 Posts"
        description="Informe um tema e gere um lote de conteúdos prontos para revisar."
        status="Próxima implementação"
        active
        onClick={() => setOpen(true)}
      />
      <Dialog open={open} onOpenChange={(val) => {
        setOpen(val);
        if (!val) setGeneratedPosts([]); // Limpa ao fechar
      }}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Gerar 10 posts</DialogTitle>
            <DialogDescription>
              Informe um tema, escolha o objetivo e o formato. O FlowEase cria um lote de conteúdos prontos para revisar.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="topic">Tema ou ideia</Label>
              <Input
                id="topic"
                placeholder="Ex: como vender mais pelo Instagram"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="objective">Objetivo</Label>
                <Select value={objective} onValueChange={setObjective}>
                  <SelectTrigger id="objective">
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="authority">Autoridade</SelectItem>
                    <SelectItem value="sales">Vendas</SelectItem>
                    <SelectItem value="education">Educação</SelectItem>
                    <SelectItem value="engagement">Engajamento</SelectItem>
                    <SelectItem value="relationship">Relacionamento</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="format">Formato</Label>
                <Select value={format} onValueChange={setFormat}>
                  <SelectTrigger id="format">
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Misto">Misto</SelectItem>
                    <SelectItem value="Instagram Feed">Feed</SelectItem>
                    <SelectItem value="Stories">Stories</SelectItem>
                    <SelectItem value="Reels">Reels</SelectItem>
                    <SelectItem value="Carrossel">Carrossel</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <DialogFooter className="sm:justify-start">
            <Button 
              type="button" 
              onClick={handleGenerate} 
              disabled={loading || !topic.trim()}
              className="w-full sm:w-auto"
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Gerando...
                </>
              ) : (
                "Gerar 10 posts"
              )}
            </Button>
          </DialogFooter>

          {generatedPosts.length > 0 && (
            <OneClickPostsGrid 
              posts={generatedPosts} 
              onApprove={handleApprove}
              onApproveAll={handleApproveAll}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
