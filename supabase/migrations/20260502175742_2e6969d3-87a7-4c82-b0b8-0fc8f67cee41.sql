-- Create a partial unique index on scheduled_at to prevent double booking at the same time
-- Only applies when scheduled_at is not NULL.
-- We use a partial index to allow multiple drafts (NULL scheduled_at).
CREATE UNIQUE INDEX idx_instagram_posts_user_schedule_unique 
ON public.instagram_posts (user_id, scheduled_at) 
WHERE (scheduled_at IS NOT NULL);
