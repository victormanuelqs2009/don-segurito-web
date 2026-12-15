-- =====================================================================
-- WhatsApp: foto del contacto y respuestas rápidas.
--
-- 1. WhatsApp (Cloud API / Kapso) no entrega la foto de perfil de los
--    clientes. Se puede poner una a mano en el chat: queda en el bucket
--    privado "wa-fotos" ("<conversacion_id>/<archivo>") y solo la ve el admin.
-- 2. Respuestas rápidas: textos guardados que se insertan en el chat con
--    un toque. Son del equipo (todos los admin ven las mismas).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Foto del contacto
-- ---------------------------------------------------------------------
alter table public.wa_conversaciones add column if not exists foto_path text;
comment on column public.wa_conversaciones.foto_path is
  'Foto que el equipo le puso al chat (bucket wa-fotos). WhatsApp no da la foto de perfil.';

alter table public.wa_conversaciones drop constraint if exists foto_en_carpeta_del_chat;
alter table public.wa_conversaciones add constraint foto_en_carpeta_del_chat
  check (foto_path is null or foto_path like id::text || '/%');

grant update (foto_path) on public.wa_conversaciones to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wa-fotos', 'wa-fotos', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "wa-fotos: admin todo" on storage.objects;
create policy "wa-fotos: admin todo" on storage.objects
  for all to authenticated
  using (bucket_id = 'wa-fotos' and (select private.es_admin()))
  with check (bucket_id = 'wa-fotos' and (select private.es_admin()));

-- ---------------------------------------------------------------------
-- 2. Respuestas rápidas
-- ---------------------------------------------------------------------
create table if not exists public.wa_respuestas_rapidas (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (length(trim(titulo)) between 1 and 40),
  texto text not null check (length(trim(texto)) between 1 and 1000),
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

alter table public.wa_respuestas_rapidas enable row level security;

drop policy if exists "wa_respuestas_rapidas: admin todo" on public.wa_respuestas_rapidas;
create policy "wa_respuestas_rapidas: admin todo" on public.wa_respuestas_rapidas
  for all to authenticated
  using ((select private.es_admin()))
  with check ((select private.es_admin()));

revoke all on public.wa_respuestas_rapidas from anon, authenticated;
grant select, insert, delete on public.wa_respuestas_rapidas to authenticated;

-- Unas para empezar (solo si todavía no hay ninguna).
insert into public.wa_respuestas_rapidas (titulo, texto, created_by)
select t, x, null
from (values
  ('Saludo', 'Hola, gracias por escribir a Don Segurito. ¿Qué equipo necesitas revisar (lavadora o nevera) y qué le está pasando?'),
  ('Pedir dirección', '¿Me compartes tu dirección y barrio para agendar la visita del técnico?'),
  ('Valor revisión', 'La revisión a domicilio vale $30.000. Si aceptas la reparación, la revisión no se cobra.'),
  ('Confirmar cita', 'Listo, quedó agendada tu revisión. El técnico te escribe antes de llegar.'),
  ('Gracias', '¡Gracias por confiar en Don Segurito! Cualquier cosa, aquí estamos.')
) as v(t, x)
where not exists (select 1 from public.wa_respuestas_rapidas);
