 import { createFileRoute, Link } from "@tanstack/react-router";
 import { useQuery } from "@tanstack/react-query";
 import { supabase } from "@/integrations/supabase/client";
 import { 
   Image, 
   Download, 
   Filter, 
   Search, 
   Calendar, 
   ArrowLeft, 
   ExternalLink, 
   Loader2,
   Grid,
   FileText
 } from "lucide-react";
 import { useState } from "react";
 import { Button } from "@/components/ui/button";
 import { Input } from "@/components/ui/input";
 import { Card } from "@/components/ui/card";
 import { Badge } from "@/components/ui/badge";
 import { toast } from "sonner";
 import { format } from "date-fns";
 import { ptBR } from "date-fns/locale";
 
 export const Route = createFileRoute("/agenda/acelera-ia/galeria")({
   head: () => ({
     meta: [
       { title: "Galeria de Criativos — Acelera IA" },
       { name: "description", content: "Visualize e gerencie todas as imagens geradas pelo Acelera IA." }
     ],
   }),
   component: GaleriaRoute,
 });
 
 function GaleriaRoute() {
   const [searchTerm, setSearchTerm] = useState("");
   const [statusFilter, setStatusFilter] = useState<string>("all");
 
   const { data: images = [], isLoading } = useQuery({
     queryKey: ["creative-gallery"],
     queryFn: async () => {
       const { data, error } = await supabase
         .from("creative_jobs")
         .select(`
           id,
           image_url,
           prompt,
           status,
           created_at,
           batch_id,
           slot_index,
           result_content,
           provider
         `)
         .not("image_url", "is", null)
         .order("created_at", { ascending: false })
         .limit(100);
 
       if (error) throw error;
       return data;
     }
   });
 
   const filteredImages = images.filter(img => {
     const matchesSearch = img.prompt?.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          img.id.includes(searchTerm);
     const matchesStatus = statusFilter === "all" || img.status === statusFilter;
     return matchesSearch && matchesStatus;
   });
 
   const handleDownload = async (url: string, id: string) => {
     try {
       const response = await fetch(url);
       const blob = await response.blob();
       const downloadUrl = window.URL.createObjectURL(blob);
       const link = document.createElement("a");
       link.href = downloadUrl;
       link.download = `criativo-${id.slice(0, 8)}.png`;
       document.body.appendChild(link);
       link.click();
       link.remove();
       window.URL.revokeObjectURL(downloadUrl);
       toast.success("Download iniciado!");
     } catch (err) {
       toast.error("Erro ao baixar imagem");
     }
   };
 
   return (
     <div className="min-h-full bg-slate-950 px-4 py-8 text-white">
       <div className="mx-auto max-w-7xl">
         <header className="mb-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
           <div className="space-y-1">
             <div className="flex items-center gap-2">
               <Link 
                 to="/agenda/acelera-ia"
                 className="p-2 rounded-full hover:bg-white/5 text-white/40 transition-colors"
               >
                 <ArrowLeft className="size-5" />
               </Link>
               <div className="grid size-10 place-items-center rounded-xl bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/20">
                 <Image className="size-6" />
               </div>
               <h1 className="text-2xl font-black uppercase tracking-tight text-white">
                 Galeria de <span className="text-amber-500">Criativos</span>
               </h1>
             </div>
             <p className="text-sm text-white/40 ml-12">
               Gerencie e baixe todos os seus resultados visuais gerados.
             </p>
           </div>
 
           <div className="flex flex-wrap items-center gap-3 ml-12 md:ml-0">
             <div className="relative">
               <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-white/30" />
               <Input 
                 placeholder="Buscar por prompt ou ID..." 
                 className="h-10 w-64 border-white/10 bg-white/5 pl-9 text-xs focus:border-amber-500/50"
                 value={searchTerm}
                 onChange={(e) => setSearchTerm(e.target.value)}
               />
             </div>
           </div>
         </header>
 
         {isLoading ? (
           <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
             {Array.from({ length: 10 }).map((_, i) => (
               <Card key={i} className="aspect-square animate-pulse border-white/5 bg-white/5" />
             ))}
           </div>
         ) : filteredImages.length === 0 ? (
           <div className="flex flex-col items-center justify-center py-20 text-center">
             <Grid className="size-12 text-white/10 mb-4" />
             <h3 className="text-lg font-bold text-white/60">Nenhum criativo encontrado</h3>
             <p className="text-sm text-white/30">Tente ajustar seus filtros ou gere novos posts.</p>
           </div>
         ) : (
           <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
             {filteredImages.map((img) => (
               <div 
                 key={img.id} 
                 className="group relative aspect-square overflow-hidden rounded-2xl border border-white/10 bg-slate-900 transition-all hover:border-amber-500/50"
               >
                 <img 
                   src={img.image_url || undefined} 
                   alt={img.prompt || undefined} 
                   className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                 />
                 
                 <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/0 to-black/40 p-3 opacity-0 transition-opacity group-hover:opacity-100">
                   <div className="flex h-full flex-col justify-between">
                     <div className="flex justify-end">
                       <Badge className="bg-amber-500 text-slate-950 font-black text-[9px] uppercase">
                         {img.provider || "IA"}
                       </Badge>
                     </div>
                     
                     <div className="space-y-2">
                       <p className="line-clamp-2 text-[10px] text-white/80 leading-tight">
                         {img.prompt}
                       </p>
                       <div className="flex gap-2">
                         <button 
                           onClick={() => handleDownload(img.image_url!, img.id)}
                           className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-white py-1.5 text-[10px] font-black uppercase text-slate-950 transition hover:bg-amber-400"
                         >
                           <Download className="size-3" /> Baixar
                         </button>
                          <a 
                            href={img.image_url || undefined} 
                            target="_blank" 
                           rel="noreferrer"
                           className="flex size-8 items-center justify-center rounded-lg bg-white/10 text-white backdrop-blur-md hover:bg-white/20"
                         >
                           <ExternalLink className="size-3.5" />
                         </a>
                       </div>
                     </div>
                   </div>
                 </div>
                 
                 <div className="absolute left-2 top-2 pointer-events-none">
                   <span className="rounded bg-black/60 px-1.5 py-0.5 text-[8px] font-bold text-white/60 backdrop-blur-sm">
                     {format(new Date(img.created_at), "dd MMM", { locale: ptBR })}
                   </span>
                 </div>
               </div>
             ))}
           </div>
         )}
       </div>
     </div>
   );
 }