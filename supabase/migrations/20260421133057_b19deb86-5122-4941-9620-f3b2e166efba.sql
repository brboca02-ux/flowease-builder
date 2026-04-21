-- ============================================================
-- WORKFLOWS — fluxos do usuário
-- ============================================================
CREATE TABLE public.workflows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL DEFAULT 'Untitled Workflow',
  description text,
  is_template boolean NOT NULL DEFAULT false,
  current_version int NOT NULL DEFAULT 1,
  snapshot jsonb NOT NULL DEFAULT '{"nodes":[],"edges":[]}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_workflows_user ON public.workflows(user_id, updated_at DESC);

ALTER TABLE public.workflows ENABLE ROW LEVEL SECURITY;

CREATE POLICY "workflows_select_own" ON public.workflows
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "workflows_insert_own" ON public.workflows
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "workflows_update_own" ON public.workflows
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "workflows_delete_own" ON public.workflows
  FOR DELETE USING (auth.uid() = user_id);

CREATE TRIGGER trg_workflows_updated_at
  BEFORE UPDATE ON public.workflows
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- WORKFLOW_VERSIONS — histórico das últimas 5 versões
-- ============================================================
CREATE TABLE public.workflow_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id uuid NOT NULL REFERENCES public.workflows(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  version int NOT NULL,
  snapshot jsonb NOT NULL,
  snapshot_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_versions_workflow ON public.workflow_versions(workflow_id, version DESC);
CREATE UNIQUE INDEX idx_versions_dedupe ON public.workflow_versions(workflow_id, snapshot_hash);

ALTER TABLE public.workflow_versions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "versions_select_own" ON public.workflow_versions
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "versions_insert_own" ON public.workflow_versions
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "versions_delete_own" ON public.workflow_versions
  FOR DELETE USING (auth.uid() = user_id);

-- Cleanup: mantém só as 5 últimas versões por workflow
CREATE OR REPLACE FUNCTION public.cleanup_old_versions()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.workflow_versions
  WHERE workflow_id = NEW.workflow_id
    AND id NOT IN (
      SELECT id FROM public.workflow_versions
      WHERE workflow_id = NEW.workflow_id
      ORDER BY version DESC
      LIMIT 5
    );
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_cleanup_versions
  AFTER INSERT ON public.workflow_versions
  FOR EACH ROW EXECUTE FUNCTION public.cleanup_old_versions();

-- ============================================================
-- WORKFLOW_EXECUTIONS — execuções (simulação ou produção)
-- ============================================================
CREATE TYPE public.execution_mode AS ENUM ('simulation', 'production');
CREATE TYPE public.execution_status AS ENUM ('queued', 'running', 'success', 'partial', 'error', 'cancelled');

CREATE TABLE public.workflow_executions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id uuid NOT NULL REFERENCES public.workflows(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  mode public.execution_mode NOT NULL DEFAULT 'simulation',
  status public.execution_status NOT NULL DEFAULT 'queued',
  started_at timestamptz,
  finished_at timestamptz,
  duration_ms int,
  node_count int NOT NULL DEFAULT 0,
  error_summary text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_executions_workflow ON public.workflow_executions(workflow_id, created_at DESC);
CREATE INDEX idx_executions_user ON public.workflow_executions(user_id, created_at DESC);

ALTER TABLE public.workflow_executions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "executions_select_own" ON public.workflow_executions
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "executions_insert_own" ON public.workflow_executions
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "executions_update_own" ON public.workflow_executions
  FOR UPDATE USING (auth.uid() = user_id);

-- ============================================================
-- EXECUTION_STEPS — cada nó executado
-- ============================================================
CREATE TYPE public.step_status AS ENUM ('pending', 'running', 'success', 'error', 'skipped', 'empty_result');

CREATE TABLE public.execution_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  execution_id uuid NOT NULL REFERENCES public.workflow_executions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  node_id text NOT NULL,
  node_type text NOT NULL,
  step_order int NOT NULL,
  status public.step_status NOT NULL DEFAULT 'pending',
  input_payload jsonb,
  output_payload jsonb,
  error_code text,
  error_message text,
  attempt int NOT NULL DEFAULT 1,
  started_at timestamptz,
  finished_at timestamptz,
  duration_ms int,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_steps_execution ON public.execution_steps(execution_id, step_order);

ALTER TABLE public.execution_steps ENABLE ROW LEVEL SECURITY;

CREATE POLICY "steps_select_own" ON public.execution_steps
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "steps_insert_own" ON public.execution_steps
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "steps_update_own" ON public.execution_steps
  FOR UPDATE USING (auth.uid() = user_id);

-- Cleanup: apaga steps de execuções > 30 dias
CREATE OR REPLACE FUNCTION public.cleanup_old_execution_steps()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM public.execution_steps
  WHERE execution_id IN (
    SELECT id FROM public.workflow_executions
    WHERE created_at < now() - interval '30 days'
  );
$$;

-- ============================================================
-- EXECUTION_QUEUE — fila in-database
-- ============================================================
CREATE TYPE public.queue_status AS ENUM ('queued', 'running', 'done', 'failed');

CREATE TABLE public.execution_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id uuid NOT NULL REFERENCES public.workflows(id) ON DELETE CASCADE,
  execution_id uuid REFERENCES public.workflow_executions(id) ON DELETE SET NULL,
  user_id uuid NOT NULL,
  mode public.execution_mode NOT NULL DEFAULT 'simulation',
  status public.queue_status NOT NULL DEFAULT 'queued',
  priority int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz
);

CREATE INDEX idx_queue_pending ON public.execution_queue(status, priority DESC, created_at)
  WHERE status = 'queued';
CREATE INDEX idx_queue_user ON public.execution_queue(user_id, created_at DESC);

ALTER TABLE public.execution_queue ENABLE ROW LEVEL SECURITY;

CREATE POLICY "queue_select_own" ON public.execution_queue
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "queue_insert_own" ON public.execution_queue
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "queue_update_own" ON public.execution_queue
  FOR UPDATE USING (auth.uid() = user_id);

-- ============================================================
-- USER_CREDENTIALS — credenciais centralizadas (sem expor secret)
-- ============================================================
CREATE TYPE public.credential_provider AS ENUM ('openai', 'webhook', 'buffer', 'google_sheets');

CREATE TABLE public.user_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  provider public.credential_provider NOT NULL,
  label text NOT NULL,
  encrypted_secret text NOT NULL,  -- base64 cifrado server-side
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_valid boolean NOT NULL DEFAULT false,
  last_validated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_credentials_user ON public.user_credentials(user_id, provider);

ALTER TABLE public.user_credentials ENABLE ROW LEVEL SECURITY;

-- Frontend NÃO pode ler encrypted_secret diretamente
CREATE POLICY "credentials_select_own_meta" ON public.user_credentials
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "credentials_insert_own" ON public.user_credentials
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "credentials_update_own" ON public.user_credentials
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "credentials_delete_own" ON public.user_credentials
  FOR DELETE USING (auth.uid() = user_id);

CREATE TRIGGER trg_credentials_updated_at
  BEFORE UPDATE ON public.user_credentials
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- ADVISORY LOCK helper para evitar execução duplicada
-- ============================================================
CREATE OR REPLACE FUNCTION public.try_lock_workflow(_workflow_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT pg_try_advisory_lock(hashtext(_workflow_id::text));
$$;

CREATE OR REPLACE FUNCTION public.unlock_workflow(_workflow_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT pg_advisory_unlock(hashtext(_workflow_id::text));
$$;