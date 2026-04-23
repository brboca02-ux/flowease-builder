// Auto-cleanup: remove media for posts published > 30 days ago.
// Chamado pelo pg_cron diariamente — protegido por X-Internal-Secret.
import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { assertInternalSecret } from "@/lib/internal-hook-auth.server";

export const Route = createFileRoute("/api/public/hooks/storage-cleanup")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = await assertInternalSecret(request);
        if (!auth.ok) return auth.response;

        const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

        const { data: oldPosts, error } = await supabaseAdmin
          .from("instagram_posts")
          .select("id, media_url")
          .eq("status", "posted")
          .lt("posted_at", cutoff)
          .not("media_url", "is", null);

        if (error) {
          return new Response(JSON.stringify({ error: error.message }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          });
        }

        let deleted = 0;
        for (const p of oldPosts ?? []) {
          const m = (p.media_url as string | null)?.match(/post-media\/(.+)$/);
          if (!m) continue;
          const { error: rmErr } = await supabaseAdmin.storage.from("post-media").remove([m[1]]);
          if (!rmErr) {
            deleted++;
            await supabaseAdmin
              .from("instagram_posts")
              .update({ media_url: null, media_type: null })
              .eq("id", p.id);
          }
        }

        return new Response(
          JSON.stringify({
            ok: true,
            cleaned: deleted,
            considered: oldPosts?.length ?? 0,
            cutoff,
          }),
          { headers: { "Content-Type": "application/json" } },
        );
      },
    },
  },
});
