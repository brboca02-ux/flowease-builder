-- Criar o bucket se não existir
INSERT INTO storage.buckets (id, name, public) 
VALUES ('acelera-creatives', 'acelera-creatives', true)
ON CONFLICT (id) DO NOTHING;

-- Política para permitir que usuários autenticados enviem arquivos para suas próprias pastas
CREATE POLICY "Users can upload their own creatives"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'acelera-creatives' AND 
  (storage.foldername(name))[1] = auth.uid()::text
);

-- Política para permitir que usuários atualizem seus próprios arquivos
CREATE POLICY "Users can update their own creatives"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'acelera-creatives' AND 
  (storage.foldername(name))[1] = auth.uid()::text
);

-- Política para que qualquer pessoa possa ver os criativos (público)
CREATE POLICY "Creatives are publicly accessible"
ON storage.objects FOR SELECT
USING (bucket_id = 'acelera-creatives');

-- Política para permitir que usuários deletem seus próprios criativos
CREATE POLICY "Users can delete their own creatives"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'acelera-creatives' AND 
  (storage.foldername(name))[1] = auth.uid()::text
);