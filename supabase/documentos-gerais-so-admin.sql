-- PROPOSTA, por decidir pela Margarida. Não está aplicada nem faz parte do schema.sql.
-- Colar no SQL Editor do Supabase. Repetível.
--
-- Efeito: quem não é administrador deixa de poder abrir os documentos da pasta Geral (IRS,
-- correspondência), mesmo fora da app. Os das casas continuam visíveis para todos.
-- Limite: um documento com um artigo que já não corresponde a nenhuma casa continua legível
-- na base de dados; a app só o mostra a administradores.
drop policy if exists documentos_read on storage.objects;
create policy documentos_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'documentos'
    and (
      public.is_admin()
      or (strpos(name, '__') > 0 and split_part(name, '__', 1) <> 'geral')
    )
  );

-- Para voltar atrás:
-- drop policy if exists documentos_read on storage.objects;
-- create policy documentos_read on storage.objects
--   for select to authenticated using (bucket_id = 'documentos');
