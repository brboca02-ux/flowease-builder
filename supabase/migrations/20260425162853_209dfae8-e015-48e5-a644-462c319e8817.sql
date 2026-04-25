-- Create table for AI error logging
CREATE TABLE public.ai_error_logs (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    user_id UUID NOT NULL REFERENCES auth.users(id),
    item_id UUID REFERENCES public.human_review_items(id),
    block_id TEXT,
    status_code INTEGER,
    error_type TEXT,
    provider_status TEXT,
    fallback_used BOOLEAN DEFAULT false,
    retry_after_seconds INTEGER,
    message TEXT
);

-- Enable RLS
ALTER TABLE public.ai_error_logs ENABLE ROW LEVEL SECURITY;

-- Policies: users can view and insert their own logs
CREATE POLICY "Users can insert their own AI logs"
ON public.ai_error_logs
FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can view their own AI logs"
ON public.ai_error_logs
FOR SELECT
USING (auth.uid() = user_id);

-- Index for performance
CREATE INDEX idx_ai_error_logs_user_id ON public.ai_error_logs(user_id);
CREATE INDEX idx_ai_error_logs_item_id ON public.ai_error_logs(item_id);
