-- Public catalog and reviews. Anyone reads; signed-in users write their own rows;
-- works are written only by the server (service_role).

create table public.profiles (
  user_id      text primary key default auth.uid() references auth."user" (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 50),
  created_at   timestamptz not null default now()
);

create table public.admins (
  user_id text primary key references auth."user" (id) on delete cascade
);

create table public.works (
  id          bigint generated always as identity primary key,
  kind        text not null check (kind in ('song', 'album')),
  title       text not null,
  artist      text not null,
  artist_slug text not null,
  slug        text not null,
  cover_url   text,
  deezer_id   bigint not null,
  isrc        text,
  upc         text,
  created_at  timestamptz not null default now(),
  unique (kind, deezer_id)
);

create index works_kind_slug_idx on public.works (kind, slug);
create index works_artist_slug_idx on public.works (artist_slug);

create table public.reviews (
  id         bigint generated always as identity primary key,
  user_id    text not null default auth.uid() references public.profiles (user_id) on delete cascade,
  work_id    bigint not null references public.works (id) on delete cascade,
  rating     smallint not null check (rating between 1 and 5),
  body       text not null check (char_length(btrim(body)) >= 1 and char_length(body) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, work_id)
);

create index reviews_work_idx on public.reviews (work_id);
create index reviews_created_at_idx on public.reviews (created_at desc);

-- The database sets the edit time, whatever the client sends.
create function public.set_updated_at() returns trigger
  language plpgsql set search_path = ''
  as $$ begin new.updated_at := now(); return new; end $$;

create trigger reviews_set_updated_at before update on public.reviews
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.admins enable row level security;
alter table public.works enable row level security;
alter table public.reviews enable row level security;

-- works: public catalog, no write policy or grant for clients.
create policy works_select_all on public.works for select to anon, authenticated using (true);
grant select on public.works to anon, authenticated;

-- profiles: display names are public next to each review.
create policy profiles_select_all on public.profiles for select to anon, authenticated using (true);
create policy profiles_insert_own on public.profiles for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select on public.profiles to anon, authenticated;
grant insert (display_name), update (display_name) on public.profiles to authenticated;

-- admins: each user sees only their own row; rows are added by hand.
create policy admins_select_own on public.admins for select to authenticated
  using (user_id = (select auth.uid()));
grant select on public.admins to authenticated;

-- reviews: public to read. Column grants keep the author, work and dates out of reach.
create policy reviews_select_all on public.reviews for select to anon, authenticated using (true);
create policy reviews_insert_own on public.reviews for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy reviews_update_own on public.reviews for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy reviews_delete_own_or_admin on public.reviews for delete to authenticated
  using (
    user_id = (select auth.uid())
    or exists (select 1 from public.admins a where a.user_id = (select auth.uid()))
  );
grant select on public.reviews to anon, authenticated;
grant insert (work_id, rating, body), update (rating, body, updated_at) on public.reviews to authenticated;
grant delete on public.reviews to authenticated;
