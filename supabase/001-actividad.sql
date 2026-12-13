-- Registro de actividad de usuarios (auditoría). Lo escribe solo el servidor (funciones de Vercel con la clave service_role).
create table if not exists public.actividad (
  id bigint generated always as identity primary key,
  fecha timestamptz not null default now(),
  usuario_id text,
  email text,
  accion text not null check (char_length(accion) <= 40),
  detalle jsonb
);
create index if not exists actividad_fecha_idx on public.actividad (fecha desc);

alter table public.actividad enable row level security;
grant usage on schema public to service_role;
grant all on public.actividad to service_role;
revoke all on public.actividad from anon, authenticated;
