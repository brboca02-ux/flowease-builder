-- Create dna_evolution_logs table
CREATE TABLE public.dna_evolution_logs (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    previous_dna JSONB,
    current_dna JSONB NOT NULL,
    changes JSONB NOT NULL, -- { reinforced: string[], penalized: string[], delta: string }
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.dna_evolution_logs ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Users can view their own dna logs" 
ON public.dna_evolution_logs 
FOR SELECT 
USING (auth.uid() = user_id);

-- Index for performance
CREATE INDEX idx_dna_logs_user_id ON public.dna_evolution_logs(user_id);
CREATE INDEX idx_dna_logs_created_at ON public.dna_evolution_logs(created_at);
