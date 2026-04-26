-- Limpeza de políticas antigas e conflitantes para visitor_activity_logs
DROP POLICY IF EXISTS "Anyone can insert their own activity logs" ON public.visitor_activity_logs;
DROP POLICY IF EXISTS "Users can insert their own logs" ON public.visitor_activity_logs;
DROP POLICY IF EXISTS "Users can view their own logs" ON public.visitor_activity_logs;
DROP POLICY IF EXISTS "Users view own activity logs" ON public.visitor_activity_logs;
DROP POLICY IF EXISTS "Admins view all activity logs" ON public.visitor_activity_logs;

-- Habilitar RLS (garantindo que esteja on)
ALTER TABLE public.visitor_activity_logs ENABLE ROW LEVEL SECURITY;

-- Política de Inserção: permite que qualquer usuário (anon ou autenticado) insira logs
-- O check garante que o session_id enviado coincida com o auth.uid() do Supabase.
-- Como agora usamos auth anônimo, auth.uid() sempre terá um valor.
CREATE POLICY "visitor_logs_insert_policy" 
ON public.visitor_activity_logs 
FOR INSERT 
TO public
WITH CHECK (
  auth.uid() IS NOT NULL AND 
  (auth.uid())::text = session_id
);

-- Política de Leitura: usuários só veem seus próprios logs
CREATE POLICY "visitor_logs_select_policy" 
ON public.visitor_activity_logs 
FOR SELECT 
TO public
USING (
  auth.uid() IS NOT NULL AND 
  (auth.uid())::text = session_id
);

-- Política para Admins (se a função is_admin existir)
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'is_admin') THEN
        EXECUTE 'CREATE POLICY "visitor_logs_admin_policy" ON public.visitor_activity_logs FOR ALL TO public USING (is_admin())';
    END IF;
END $$;
