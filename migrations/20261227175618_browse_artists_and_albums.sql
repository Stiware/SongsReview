-- browse artists and albums
-- Pages for artists, albums and songs of the saved catalog (S17): addresses made from
-- names, one entry per artist, and full track lists saved the first time they are asked for.

-- "Beyoncé" -> "beyonce"; letters of any alphabet are kept.
create function public.slugify(value text) returns text
  language sql stable parallel safe set search_path = ''
  as $$ select btrim(regexp_replace(public.search_normalize(value), '[^[:alnum:]]+', '-', 'g'), '-') $$;

-- "Drake feat. The Weeknd" belongs to Drake.
create function public.main_artist(value text) returns text
  language sql immutable parallel safe set search_path = ''
  as $$ select regexp_replace(value, '\s+\(?(feat\.|ft\.|featuring)\s.*$', '', 'i') $$;

alter table public.catalog_items
  add column slug        text not null default '',
  add column artist_slug text not null default '',
  -- Songs only: matches the slug of the album, together with artist_slug.
  add column album_slug  text;

create function public.set_catalog_slugs() returns trigger
  language plpgsql set search_path = ''
  as $$
  begin
    new.slug := public.slugify(new.title);
    new.artist_slug := public.slugify(public.main_artist(new.artist));
    new.album_slug := case when new.kind = 'song' then nullif(public.slugify(new.album), '') end;
    return new;
  end
  $$;

create trigger catalog_items_set_slugs
  before insert or update of title, artist, album, slug, artist_slug, album_slug
  on public.catalog_items for each row execute function public.set_catalog_slugs();
update public.catalog_items set slug = '';

create index catalog_items_slug_idx on public.catalog_items (kind, slug);
create index catalog_items_artist_idx on public.catalog_items (artist_slug, kind, listen_count desc);
create index catalog_items_popular_idx on public.catalog_items (kind, listen_count desc, mbid);

-- One row per artist, most listened first; only_slug limits it to one artist. The cover is
-- that of the most listened album, or song when no album is saved.
create function public.catalog_artists(
    max_results integer default 48, skip integer default 0, only_slug text default null
  )
  returns table (
    slug text, name text, album_count integer, song_count integer,
    listen_count bigint, cover_url text, total integer
  )
  language sql stable security invoker set search_path = ''
  as $$
    select c.artist_slug,
           (array_agg(public.main_artist(c.artist) order by c.listen_count desc, c.mbid))[1],
           (count(*) filter (where c.kind = 'album'))::integer,
           (count(*) filter (where c.kind = 'song'))::integer,
           sum(c.listen_count)::bigint,
           (array_agg(c.cover_url order by c.kind, c.listen_count desc, c.mbid)
             filter (where c.cover_url is not null))[1],
           (count(*) over ())::integer
    from public.catalog_items c
    where c.artist_slug not in ('', 'various-artists')
      and (only_slug is null or c.artist_slug = only_slug)
      and (c.expires_at is null or c.expires_at > now())
    group by c.artist_slug
    order by 5 desc, 1
    limit least(greatest(coalesce(max_results, 48), 1), 100)
    offset greatest(coalesce(skip, 0), 0)
  $$;

create table public.album_tracks (
  album_mbid uuid not null,
  disc       smallint not null check (disc > 0),
  position   smallint not null check (position > 0),
  mbid       uuid not null,
  title      text not null check (char_length(title) between 1 and 500),
  artist     text not null check (char_length(artist) <= 500),
  length_ms  integer check (length_ms > 0),
  primary key (album_mbid, disc, position)
);
create index album_tracks_mbid_idx on public.album_tracks (mbid);

alter table public.album_tracks enable row level security;
create policy album_tracks_select_all on public.album_tracks for select to anon, authenticated using (true);
grant select on public.album_tracks to anon, authenticated;

-- Saves an album's track list in one step. service_role only, like save_catalog_items.
create function public.save_album_tracks(album uuid, tracks jsonb) returns void
  language sql volatile security invoker set search_path = ''
  as $$
    insert into public.album_tracks as t (album_mbid, disc, position, mbid, title, artist, length_ms)
    select album, x.disc, x.position, x.mbid, x.title, x.artist, nullif(x.length_ms, 0)
    from jsonb_to_recordset(tracks) as x(
      disc smallint, position smallint, mbid uuid, title text, artist text, length_ms integer
    )
    on conflict (album_mbid, disc, position) do update set
      mbid = excluded.mbid, title = excluded.title, artist = excluded.artist, length_ms = excluded.length_ms;
  $$;

grant execute on function public.slugify(text), public.main_artist(text) to anon, authenticated;
grant execute on function public.catalog_artists(integer, integer, text) to anon, authenticated;
