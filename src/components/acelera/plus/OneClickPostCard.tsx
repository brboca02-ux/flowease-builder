import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GeneratedOneClickPost } from "@/lib/acelera/one-click-posts";
import { Edit2, Check, Calendar, RefreshCcw } from "lucide-react";
import { toast } from "sonner";

interface OneClickPostCardProps {
  post: GeneratedOneClickPost;
  onApprove: (id: string) => void;
}

export function OneClickPostCard({ post, onApprove }: OneClickPostCardProps) {
  return (
    <Card className="flex flex-col h-full hover:shadow-md transition-shadow">
      <CardHeader className="pb-2">
        <div className="flex justify-between items-start gap-2">
          <Badge variant="outline" className="text-[10px] uppercase">{post.format}</Badge>
          <Badge variant="secondary" className="text-[10px] uppercase">{post.status}</Badge>
        </div>
        <CardTitle className="text-sm font-bold line-clamp-2 mt-2">{post.title}</CardTitle>
      </CardHeader>
      <CardContent className="flex-1 pb-2">
        <p className="text-xs text-muted-foreground line-clamp-4">{post.copy}</p>
        <div className="mt-2 p-2 bg-muted/30 rounded text-[10px] text-muted-foreground italic">
          <strong>CTA:</strong> {post.cta}
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          {post.hashtags.slice(0, 3).map((tag, i) => (
            <span key={i} className="text-[10px] text-primary">{tag}</span>
          ))}
          {post.hashtags.length > 3 && <span className="text-[10px] text-muted-foreground">+{post.hashtags.length - 3}</span>}
        </div>
      </CardContent>
      <CardFooter className="pt-2 grid grid-cols-2 gap-2">
        <Button variant="outline" size="sm" className="h-8 text-xs px-2" onClick={() => toast.info("Edição será implementada na próxima rodada")}>
          <Edit2 className="w-3 h-3 mr-1" /> Editar
        </Button>
        <Button variant="outline" size="sm" className="h-8 text-xs px-2" onClick={() => toast.info("Regeneração será implementada na próxima rodada")}>
          <RefreshCcw className="w-3 h-3 mr-1" /> Refazer
        </Button>
        <Button variant="secondary" size="sm" className="h-8 text-xs px-2 col-span-2" onClick={() => onApprove(post.id)}>
          <Check className="w-3 h-3 mr-1" /> Aprovar e Agendar
        </Button>
      </CardFooter>
    </Card>
  );
}
