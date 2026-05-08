import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CalendarDays, ArrowRight, Loader2 } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { useUpcomingQueue } from "@/lib/agenda-api";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

export function HomeAgendaSummary() {
  const navigate = useNavigate();
  const { data: upcomingPosts = [], isLoading, error } = useUpcomingQueue(5);

   if (isLoading) {
     return (
       <Card>
         <CardHeader className="flex flex-row items-center justify-between pb-2">
           <CardTitle className="text-sm font-semibold flex items-center gap-2">
             <CalendarDays className="w-4 h-4 text-primary" />
             Agenda
           </CardTitle>
         </CardHeader>
         <CardContent className="space-y-4">
           {[1, 2, 3].map((i) => (
             <div key={i} className="flex items-center justify-between border-b pb-2 last:border-0 last:pb-0 animate-pulse">
               <div className="space-y-2 w-full">
                 <div className="h-4 bg-muted rounded w-3/4" />
                 <div className="h-3 bg-muted rounded w-1/2" />
               </div>
             </div>
           ))}
           <div className="flex items-center justify-center py-2">
             <p className="text-[10px] text-muted-foreground italic">Carregando seus próximos posts...</p>
           </div>
         </CardContent>
       </Card>
     );
   }

  if (error) {
    return (
      <Card>
        <CardContent className="flex h-[180px] items-center justify-center p-6 text-center">
          <p className="text-xs text-destructive">Não foi possível carregar os próximos posts.</p>
        </CardContent>
      </Card>
    );
  }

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
                <div className="max-w-[70%]">
                  <p className="text-sm font-medium truncate">{post.title || "Sem título"}</p>
                  <p className="text-xs text-muted-foreground">
                    {post.post_type} • {post.scheduled_at ? format(new Date(post.scheduled_at), "dd/MM, HH:mm", { locale: ptBR }) : "Não agendado"}
                  </p>
                </div>
                <div className={`text-[10px] px-2 py-0.5 rounded-full font-medium uppercase ${
                  post.status === 'scheduled' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'
                }`}>
                  {post.status === 'scheduled' ? 'Agendado' : 'Fila'}
                </div>
              </div>
            ))
          ) : (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <p className="text-xs text-muted-foreground">Nenhum post agendado na fila.</p>
              <Button 
                variant="link" 
                size="sm" 
                className="h-auto p-0 mt-1 text-[11px]"
                onClick={() => navigate({ to: "/agenda", search: { mode: "create" } })}
              >
                Criar primeiro post
              </Button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}