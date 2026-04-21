-- Remove the wide public read policy and require signed URLs (bucket stays
-- public for direct CDN access, but listing is now restricted)
DROP POLICY IF EXISTS "Post media public read" ON storage.objects;

CREATE POLICY "Users read own post media"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'post-media'
    AND (
      auth.uid()::text = (storage.foldername(name))[1]
      OR auth.role() = 'service_role'
    )
  );

-- Make bucket private so files require signed URLs (Buffer will use signed URLs we generate)
UPDATE storage.buckets SET public = false WHERE id = 'post-media';