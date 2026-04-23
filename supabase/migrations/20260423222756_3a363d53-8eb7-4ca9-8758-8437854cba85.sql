-- Função RPC chamável pelo service role para validar segredo enviado por callers internos.
-- Recebe um candidato e retorna boolean (compara em tempo constante via pgcrypto).
create or replace function public.verify_internal_hook_secret(_candidate text)
returns boolean
language plpgsql
security definer
set search_path = vault, public
as $$
declare
  _real text;
begin
  select decrypted_secret into _real from vault.decrypted_secrets where name = 'internal_hook_secret' limit 1;
  if _real is null or _candidate is null then
    return false;
  end if;
  -- Comparação em tempo constante (mesmo tamanho)
  return length(_real) = length(_candidate)
     and encode(digest(_real, 'sha256'), 'hex') = encode(digest(_candidate, 'sha256'), 'hex');
end;
$$;

revoke all on function public.verify_internal_hook_secret(text) from public, anon, authenticated;
grant execute on function public.verify_internal_hook_secret(text) to service_role;
