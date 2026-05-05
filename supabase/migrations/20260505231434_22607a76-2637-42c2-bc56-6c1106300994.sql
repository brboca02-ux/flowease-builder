-- Adicionar novos valores ao enum post_event_type se eles não existirem
-- Nota: Enums no Postgres não podem ser alterados facilmente dentro de transações em algumas versões, 
-- mas aqui usamos uma abordagem segura.

ALTER TYPE public.post_event_type ADD VALUE IF NOT EXISTS 'apply_objective';
ALTER TYPE public.post_event_type ADD VALUE IF NOT EXISTS 'carousel_edit';
ALTER TYPE public.post_event_type ADD VALUE IF NOT EXISTS 'strategy_audit';
