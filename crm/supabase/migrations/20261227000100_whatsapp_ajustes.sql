-- =====================================================================
-- Ajustes de WhatsApp:
-- 1. La orden desde el chat no exige describir el problema (lo anota el
--    técnico): si viene vacío queda el nombre del equipo.
-- 2. Se limpia el texto que Kapso pone a las fotos y archivos enviados
--    desde el celular ("Image attached (x.jpeg) [Size…] URL: …").
-- =====================================================================

create or replace function public.crear_orden_desde_chat(
  p_conv uuid,
  p_tipo text,
  p_tipo_equipo public.tipo_equipo,
  p_problema text,
  p_fecha timestamptz default null,
  p_tecnico_id uuid default null,
  p_barrio text default null,
  p_direccion text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cliente uuid;
  v_campana uuid;
  v_valor integer;
  v_orden uuid;
begin
  if not private.es_admin() then
    raise exception 'Solo un administrador puede crear órdenes' using errcode = '42501';
  end if;
  if p_tipo not in ('revision', 'reparacion') then
    raise exception 'Elige si es revisión o reparación' using errcode = '23514';
  end if;
  if p_tipo = 'revision' and p_fecha is null then
    raise exception 'Elige la fecha y hora de la revisión' using errcode = '23514';
  end if;

  v_cliente := private.wa_contacto_de_chat(p_conv);
  if v_cliente is null then
    raise exception 'Este chat no tiene número de teléfono: crea la orden desde Contactos' using errcode = '23514';
  end if;

  update public.clientes c set
    barrio = coalesce(nullif(trim(p_barrio), ''), c.barrio),
    direccion = coalesce(nullif(trim(p_direccion), ''), c.direccion)
  where c.id = v_cliente;

  select coalesce(c.campana_id, w.campana_id) into v_campana
  from public.clientes c, public.wa_conversaciones w
  where c.id = v_cliente and w.id = p_conv;

  select valor_revision_predeterminado into v_valor from public.configuracion_negocio where id = 1;

  insert into public.ordenes (cliente_id, campana_id, tipo_equipo, equipo_o_problema, etapa,
                              fecha_revision, tecnico_id, valor_revision, reparacion_aceptada, created_by)
  values (v_cliente, v_campana, p_tipo_equipo,
          coalesce(nullif(trim(p_problema), ''), initcap(p_tipo_equipo::text)),
          case p_tipo when 'revision' then 'revision_agendada' else 'reparacion_aprobada' end::public.etapa_orden,
          p_fecha, p_tecnico_id, coalesce(v_valor, 30000), p_tipo = 'reparacion', auth.uid())
  returning id into v_orden;
  return v_orden;
end;
$$;

-- Texto de Kapso en fotos y archivos ya guardados.
update public.wa_mensajes m set texto = nullif(trim(regexp_replace(m.texto,
    '^\s*(image|video|audio|voice|document|sticker|file)s? attached\s*\([^)]*\)\s*(\[[^]]*\])?\s*(URL:\s*\S+)?', '', 'i')), '')
where m.texto ~* '^\s*(image|video|audio|voice|document|sticker|file)s? attached\s*\(';

update public.wa_mensajes m set texto = case m.tipo
    when 'image' then '📷 Foto' when 'sticker' then 'Sticker' when 'video' then '🎥 Video'
    when 'audio' then '🎤 Audio' when 'voice' then '🎤 Audio' when 'document' then '📄 Documento' else m.texto end
where m.texto is null and m.tipo in ('image', 'sticker', 'video', 'audio', 'voice', 'document');

update public.wa_conversaciones c set ultimo_texto = (
    select m.texto from public.wa_mensajes m where m.conversacion_id = c.id order by m.enviado_at desc limit 1)
where c.ultimo_texto ~* '^\s*(image|video|audio|voice|document|sticker|file)s? attached\s*\(';
