import { GeneratedOneClickPost } from "@/lib/acelera/one-click-posts";
import { OneClickPostCard } from "./OneClickPostCard";
import { Button } from "@/components/ui/button";
import { CheckCircle2 } from "lucide-react";

interface OneClickPostsGridProps {
  posts: GeneratedOneClickPost[];
  onApprove: (id: string) => void;
  onApproveAll: () => void;
}

export function OneClickPostsGrid({ posts, onApprove, onApproveAll }: OneClickPostsGridProps) {
  if (posts.length === 0) return null;

  return (
    <div className="space-y-6 mt-6 border-t pt-6">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-primary" />
          10 Sugestões Geradas
        </h3>
        <Button size="sm" onClick={onApproveAll} className="h-8 text-xs">
          Aprovar Todos
        </Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {posts.map((post) => (
          <OneClickPostCard key={post.id} post={post} onApprove={onApprove} />
        ))}
      </div>
    </div>
  );
}
