-- Garante que RLS está habilitado em tabelas críticas
ALTER TABLE public.creative_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitor_activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Remove políticas duplicadas ou conflitantes para simplificar auditoria
DROP POLICY IF EXISTS "Users can manage their own drafts" ON public.creative_drafts;
DROP POLICY IF EXISTS "Users can update their own creative drafts" ON public.creative_drafts;
DROP POLICY IF EXISTS "Users can view their own creative drafts" ON public.creative_drafts;
DROP POLICY IF EXISTS "drafts delete own" ON public.creative_drafts;
DROP POLICY IF EXISTS "drafts insert own" ON public.creative_drafts;
DROP POLICY IF EXISTS "drafts select own" ON public.creative_drafts;
DROP POLICY IF EXISTS "drafts update own" ON public.creative_drafts;

-- Cria políticas definitivas para rascunhos (suporta anon via auth.uid())
CREATE POLICY "drafts_owner_access" 
ON public.creative_drafts 
FOR ALL 
TO public
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Refina políticas de logs para evitar bypass via manipulação de session_id
DROP POLICY IF EXISTS "visitor_logs_insert_policy" ON public.visitor_activity_logs;
DROP POLICY IF EXISTS "visitor_logs_select_policy" ON public.visitor_activity_logs;

CREATE POLICY "visitor_logs_insert" 
ON public.visitor_activity_logs 
FOR INSERT 
TO public
WITH CHECK (auth.uid()::text = session_id);

CREATE POLICY "visitor_logs_select" 
ON public.visitor_activity_logs 
FOR SELECT 
TO public
USING (auth.uid()::text = session_id);

-- Proteção extra para perfis: anônimos NÃO podem listar perfis de outros
DROP POLICY IF EXISTS "Profiles are viewable by everyone" ON public.profiles;
CREATE POLICY "profiles_individual_access" 
ON public.profiles 
FOR SELECT 
TO public
USING (
  auth.uid() = user_id 
  OR (
    auth.uid() IS NOT NULL 
    AND NOT (COALESCE((auth.jwt() ->> 'is_anonymous')::boolean, false))
    AND is_admin()
  )
);
