CREATE TABLE public.signal_diagnosis_logs (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    signal_id TEXT NOT NULL, -- Termo ou ID da notícia
    signal_type TEXT NOT NULL CHECK (signal_type IN ('trend', 'news')),
    match_score NUMERIC NOT NULL DEFAULT 0,
    match_level TEXT CHECK (match_level IN ('low', 'medium', 'high')),
    problem TEXT,
    impact TEXT,
    solution TEXT,
    action TEXT,
    action_path TEXT,
    clicked BOOLEAN DEFAULT false,
    clicked_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.signal_diagnosis_logs ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Users can view their own signal logs" 
ON public.signal_diagnosis_logs 
FOR SELECT 
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own signal logs" 
ON public.signal_diagnosis_logs 
FOR INSERT 
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own signal logs" 
ON public.signal_diagnosis_logs 
FOR UPDATE 
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Index for performance
CREATE INDEX idx_signal_logs_user_id ON public.signal_diagnosis_logs(user_id);
CREATE INDEX idx_signal_logs_created_at ON public.signal_diagnosis_logs(created_at);