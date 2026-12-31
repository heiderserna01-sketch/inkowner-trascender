-- INKOWNER TRASCENDER · ejecutar completo en Supabase > SQL Editor (proyecto NUEVO)
create schema if not exists private;

create table private.admins (user_id uuid primary key references auth.users on delete cascade);

create function private.es_admin() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from private.admins where user_id = (select auth.uid())) $$;
create function public.soy_admin() returns boolean language sql stable set search_path = '' as
$$ select private.es_admin() $$;

create table public.ajustes (
  id int primary key default 1 check (id = 1),
  precios jsonb not null default '{}', sitio jsonb not null default '{}');
insert into public.ajustes (id) values (1);

create table public.galeria (
  id uuid primary key default gen_random_uuid(), creado timestamptz not null default now(),
  titulo text not null, categoria text not null, imagen_url text not null);

create table public.cotizaciones (
  id uuid primary key default gen_random_uuid(), creado timestamptz not null default now(),
  nombre text not null check (char_length(nombre) between 2 and 80),
  edad int not null check (edad between 18 and 100),
  whatsapp text not null check (whatsapp ~ '^[0-9]{10,15}$'),
  email text check (char_length(email) <= 120),
  zona text not null check (char_length(zona) <= 40),
  ancho numeric not null check (ancho between 1 and 200),
  alto numeric not null check (alto between 1 and 200),
  estilo text not null check (char_length(estilo) <= 40),
  color text not null check (color in ('Blanco y negro','A color')),
  detalle text not null check (char_length(detalle) <= 20),
  descripcion text not null check (char_length(descripcion) between 10 and 1500),
  presupuesto numeric check (presupuesto >= 0),
  fecha_tentativa date,
  referencias text[] not null default '{}' check (cardinality(referencias) <= 4),
  estimado_min numeric, estimado_max numeric,
  estado text not null default 'nueva', notas text);

create table public.reservas (
  id uuid primary key default gen_random_uuid(), creado timestamptz not null default now(),
  codigo text not null unique, nombre text not null check (char_length(nombre) between 2 and 80),
  whatsapp text not null check (whatsapp ~ '^[0-9]{10,15}$'),
  edad int not null check (edad between 18 and 100),
  fecha date not null, hora text not null, nota text check (char_length(nota) <= 500),
  anticipo numeric not null default 0, anticipo_pagado boolean not null default false,
  estado text not null default 'pendiente'
    check (estado in ('pendiente','confirmada','completada','cancelada','rechazada')));
create unique index reservas_slot_libre on public.reservas (fecha, hora)
  where estado not in ('cancelada','rechazada');
create index reservas_whatsapp on public.reservas (whatsapp, creado);
create index cotizaciones_whatsapp on public.cotizaciones (whatsapp, creado);

create table public.mensajes (
  id uuid primary key default gen_random_uuid(), creado timestamptz not null default now(),
  nombre text not null check (char_length(nombre) between 2 and 80),
  contacto text not null check (char_length(contacto) between 5 and 120),
  mensaje text not null check (char_length(mensaje) between 5 and 1000),
  estado text not null default 'nuevo');

create table public.bloqueos (fecha date primary key);

-- Límite de envíos (frena spam básico)
create function private.limitar_envios() returns trigger language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if tg_table_name = 'cotizaciones' then
    select count(*) into n from public.cotizaciones where whatsapp = new.whatsapp and creado > now() - interval '1 hour';
    if n >= 3 then raise exception 'Demasiadas solicitudes. Intenta más tarde.'; end if;
    select count(*) into n from public.cotizaciones where creado > now() - interval '1 hour';
  else
    select count(*) into n from public.mensajes where creado > now() - interval '1 hour';
  end if;
  if n >= 40 then raise exception 'Demasiadas solicitudes. Intenta más tarde.'; end if;
  new.creado := now();
  return new;
end $$;
create trigger limite before insert on public.cotizaciones for each row execute function private.limitar_envios();
create trigger limite before insert on public.mensajes for each row execute function private.limitar_envios();

-- RLS
alter table public.ajustes enable row level security;
alter table public.galeria enable row level security;
alter table public.cotizaciones enable row level security;
alter table public.reservas enable row level security;
alter table public.mensajes enable row level security;
alter table public.bloqueos enable row level security;

create policy leer on public.ajustes for select using (true);
create policy leer on public.galeria for select using (true);
do $$ declare t text; begin
  foreach t in array array['ajustes','galeria','cotizaciones','reservas','mensajes','bloqueos'] loop
    execute format('create policy admin on public.%I for all to authenticated using ((select private.es_admin())) with check ((select private.es_admin()))', t);
  end loop;
end $$;
create policy enviar on public.cotizaciones for insert to anon with check (estado = 'nueva' and notas is null);
create policy enviar on public.mensajes for insert to anon with check (estado = 'nuevo');

revoke all on public.ajustes, public.galeria, public.cotizaciones, public.reservas, public.mensajes, public.bloqueos from anon, authenticated;
grant select on public.ajustes, public.galeria to anon;
grant insert (nombre,edad,whatsapp,email,zona,ancho,alto,estilo,color,detalle,descripcion,presupuesto,fecha_tentativa,referencias,estimado_min,estimado_max) on public.cotizaciones to anon;
grant insert (nombre,contacto,mensaje) on public.mensajes to anon;
grant select, insert, update, delete on public.ajustes, public.galeria, public.cotizaciones, public.reservas, public.mensajes, public.bloqueos to authenticated;

-- Reservas: el público solo pasa por estas funciones
create function private.validar_slot(p_fecha date, p_hora text) returns void language plpgsql security definer set search_path = '' as $$
declare s jsonb;
begin
  select sitio into s from public.ajustes where id = 1;
  if p_fecha is null or p_hora is null
     or p_fecha <= (now() at time zone 'America/Bogota')::date
     or p_fecha > (now() at time zone 'America/Bogota')::date + 180
     or not coalesce(s->'dias', '[1,2,3,4,5,6]') @> to_jsonb(extract(dow from p_fecha)::int)
     or not coalesce(s->'horas', '["10:00","12:00","14:00","16:00"]') ? p_hora
     or exists (select 1 from public.bloqueos where fecha = p_fecha)
  then raise exception 'Esa fecha u hora no está disponible.'; end if;
end $$;

create function public.disponibilidad(desde date, hasta date) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'horas', coalesce((select jsonb_agg(fecha::text || ' ' || hora) from public.reservas
              where fecha between desde and hasta and estado not in ('cancelada','rechazada')), '[]'),
    'dias', coalesce((select jsonb_agg(fecha::text) from public.bloqueos where fecha between desde and hasta), '[]')) $$;

create function public.crear_reserva(p_nombre text, p_whatsapp text, p_fecha date, p_hora text, p_edad int, p_nota text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare v_codigo text := upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)); v_anticipo numeric;
begin
  perform private.validar_slot(p_fecha, p_hora);
  if (select count(*) from public.reservas where whatsapp = p_whatsapp and estado = 'pendiente') >= 2
     or (select count(*) from public.reservas where creado > now() - interval '1 hour') >= 20
  then raise exception 'Ya hay solicitudes pendientes. Escríbenos por WhatsApp.'; end if;
  select coalesce((precios->>'anticipo')::numeric, 50000) into v_anticipo from public.ajustes where id = 1;
  insert into public.reservas (codigo,nombre,whatsapp,edad,fecha,hora,nota,anticipo)
  values (v_codigo,p_nombre,p_whatsapp,p_edad,p_fecha,p_hora,p_nota,v_anticipo);
  return v_codigo;
exception when unique_violation then raise exception 'Ese horario acaba de ser reservado. Elige otro.';
end $$;

create function public.gestionar_reserva(p_codigo text, p_whatsapp text, p_accion text, p_fecha date default null, p_hora text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  select id into v_id from public.reservas
   where codigo = p_codigo and whatsapp = p_whatsapp and estado in ('pendiente','confirmada') for update;
  if v_id is null then raise exception 'No encontramos una cita activa con esos datos.'; end if;
  if p_accion = 'cancelar' then
    update public.reservas set estado = 'cancelada' where id = v_id;
  elsif p_accion = 'reprogramar' then
    perform private.validar_slot(p_fecha, p_hora);
    update public.reservas set fecha = p_fecha, hora = p_hora, estado = 'pendiente' where id = v_id;
  else raise exception 'Acción no válida.'; end if;
exception when unique_violation then raise exception 'Ese horario ya está ocupado.';
end $$;

revoke execute on all functions in schema private from public;
grant usage on schema private to anon, authenticated;
grant execute on function private.es_admin() to anon, authenticated;
revoke execute on function public.soy_admin(), public.disponibilidad(date,date),
  public.crear_reserva(text,text,date,text,int,text), public.gestionar_reserva(text,text,text,date,text) from public, anon, authenticated;
grant execute on function public.soy_admin() to authenticated;
grant execute on function public.disponibilidad(date,date), public.crear_reserva(text,text,date,text,int,text),
  public.gestionar_reserva(text,text,text,date,text) to anon, authenticated;

-- Archivos
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types) values
 ('galeria','galeria',true,5242880,'{image/jpeg,image/png,image/webp}'),
 ('referencias','referencias',false,5242880,'{image/jpeg,image/png,image/webp}');
create policy ink_subir_referencia on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'referencias' and (storage.foldername(name))[1] = 'publico');
create policy ink_admin_archivos on storage.objects for all to authenticated
  using (bucket_id in ('galeria','referencias') and (select private.es_admin()))
  with check (bucket_id in ('galeria','referencias') and (select private.es_admin()));

-- Último paso: crea tu usuario en Authentication > Users, desactiva el registro público y ejecuta:
-- insert into private.admins select id from auth.users where email = 'TU_CORREO';
