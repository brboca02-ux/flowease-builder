-- Adiciona o valor 'media_generated' ao enum post_event_type se ele não existir
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_enum e ON t.oid = e.enumtypid WHERE t.typname = 'post_event_type' AND e.enumlabel = 'media_generated') THEN
        ALTER TYPE public.post_event_type ADD VALUE 'media_generated';
    END IF;
END
$$;