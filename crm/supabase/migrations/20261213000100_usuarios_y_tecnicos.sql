-- =====================================================================
-- Don Segurito CRM · Migración 7 (Fase 3)
-- Guarda el correo en profiles para que el admin pueda enlazar cada
-- usuario con su técnico desde la app (sin entrar a Supabase).
-- =====================================================================

alter table public.profiles add column if not exists email text;

update public.profiles p set email = u.email
from auth.users u
where u.id = p.id and p.email is distinct from u.email;

-- Crea el perfil (si falta) y mantiene el correo al día.
create or replace function private.tg_nuevo_usuario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, nombre, rol, email)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'nombre', ''), split_part(coalesce(new.email, ''), '@', 1)),
    'tecnico',
    new.email
  )
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function private.tg_nuevo_usuario();

-- Perfiles de usuarios creados antes de que existiera el trigger.
insert into public.profiles (id, nombre, rol, email)
select u.id, split_part(coalesce(u.email, ''), '@', 1), 'tecnico', u.email
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id);

-- Un admin no se puede quitar a sí mismo el rol ni desactivarse
-- (evita quedarse sin acceso por error).
create or replace function private.tg_profiles_proteger()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is not null and not private.es_admin()
     and (new.rol is distinct from old.rol or new.activo is distinct from old.activo or new.id is distinct from old.id
          or new.email is distinct from old.email) then
    raise exception 'Solo un administrador puede cambiar el rol o el estado de un usuario'
      using errcode = '42501';
  end if;
  if auth.uid() is not null and new.id = auth.uid()
     and (new.rol is distinct from old.rol or new.activo is distinct from old.activo) then
    raise exception 'No puedes cambiar tu propio rol ni desactivarte; pídeselo al otro administrador'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
