-- =====================================================================
-- Don Segurito CRM · Migración 4: bucket privado para fotos de órdenes
-- Ruta de cada archivo: "<orden_id>/<nombre-archivo>"
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('orden-fotos', 'orden-fotos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

-- Convierte la primera carpeta de la ruta en uuid (o null si no lo es).
create or replace function private.orden_de_ruta(p_name text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return split_part(p_name, '/', 1)::uuid;
exception when others then
  return null;
end;
$$;

grant execute on function private.orden_de_ruta(text) to authenticated;

create policy "orden-fotos: admin todo" on storage.objects
  for all to authenticated
  using (bucket_id = 'orden-fotos' and (select private.es_admin()))
  with check (bucket_id = 'orden-fotos' and (select private.es_admin()));

create policy "orden-fotos: tecnico ve las de sus ordenes" on storage.objects
  for select to authenticated
  using (bucket_id = 'orden-fotos' and private.es_mi_orden(private.orden_de_ruta(name)));

create policy "orden-fotos: tecnico sube a sus ordenes abiertas" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'orden-fotos'
    and private.es_mi_orden(private.orden_de_ruta(name))
    and private.orden_abierta(private.orden_de_ruta(name))
  );

create policy "orden-fotos: tecnico borra de sus ordenes abiertas" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'orden-fotos'
    and private.es_mi_orden(private.orden_de_ruta(name))
    and private.orden_abierta(private.orden_de_ruta(name))
  );
