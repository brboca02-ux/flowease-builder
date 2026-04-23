ALTER TABLE public.trend_items
  ADD COLUMN IF NOT EXISTS analysis_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS confianca_extracao smallint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS fonte_extracao text NOT NULL DEFAULT 'html_full';

CREATE POLICY "Users insert own trend items"
  ON public.trend_items
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);