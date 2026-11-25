-- Carpetas para ordenar la Biblioteca (un solo nivel). Un texto está en una
-- carpeta o en ninguna. Borrar una carpeta NO borra los textos: vuelven a "Sin carpeta".

create table public.folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  created_at timestamptz not null default now()
);
create index folders_user_idx on public.folders (user_id, created_at);

alter table public.documents
  add column folder_id uuid references public.folders (id) on delete set null;
create index documents_folder_idx on public.documents (folder_id);

alter table public.folders enable row level security;
create policy "dueño habilitado" on public.folders for all to authenticated
  using (user_id = (select auth.uid()) and (select private.is_allowed_user()))
  with check (user_id = (select auth.uid()) and (select private.is_allowed_user()));
