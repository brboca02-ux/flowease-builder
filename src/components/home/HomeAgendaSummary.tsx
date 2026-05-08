import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CalendarDays, ArrowRight } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";

export function HomeAgendaSummary() {
  const navigate = useNavigate();

  // Mock data for upcoming posts
  const upcomingPosts = [
    { id: 1, title: "Dicas de Produtividade", type: "Reel", time: "Hoje, 18:00", status: "scheduled" },
    { id: 2, title: "Bastidores do App", type: "Post", time: "Amanhã, 10:00", status: "draft" },
  ];

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <CalendarDays className="w-4 h-4 text-primary" />
          Próximos na Agenda
        </CardTitle>
        <Button variant="ghost" size="sm" onClick={() => navigate({ to: "/agenda" })} className="h-7 text-xs">
          Ver todos
          <ArrowRight className="ml-1 w-3 h-3" />
        </Button>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {upcomingPosts.length > 0 ? (
            upcomingPosts.map((post) => (
              <div key={post.id} className="flex items-center justify-between border-b pb-2 last:border-0 last:pb-0">
                <div>
                  <p className="text-sm font-medium">{post.title}</p>
                  <p className="text-xs text-muted-foreground">{post.type} • {post.time}</p>
                </div>
                <div className={`text-[10px] px-2 py-0.5 rounded-full font-medium uppercase ${
                  post.status === 'scheduled' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'
                }`}>
                  {post.status === 'scheduled' ? 'Agendado' : 'Rascunho'}
                </div>
              </div>
            ))
          ) : (
            <p className="text-xs text-muted-foreground py-4 text-center">Nenhum post agendado para os próximos dias.</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}