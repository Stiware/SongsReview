-- add catalog items and search
-- Search our own database before MusicBrainz (S14, S15). catalog_items keeps MusicBrainz
-- results for 30 days and a starting catalog from ListenBrainz that never expires
-- (expires_at is null). It is separate from works, which holds only what users chose.
-- Anyone reads it; only the server (service_role) writes it.

create extension if not exists "pg_trgm" with schema extensions cascade;
create extension if not exists "unaccent" with schema extensions cascade;

-- Lower case, no accents, typographic quotes as plain ones. unaccent is only stable,
-- so the result is kept in a column set by trigger, not in an expression index.
create function public.search_normalize(value text) returns text
  language sql stable parallel safe set search_path = ''
  as $$
    select lower(extensions.unaccent(
      'extensions.unaccent'::regdictionary,
      translate(coalesce(value, ''), '’‘ʼ`´“”„', repeat('''', 5) || '"""')
    ))
  $$;

create table public.catalog_items (
  id           bigint generated always as identity primary key,
  kind         text not null check (kind in ('song', 'album')),
  mbid         uuid not null,
  title        text not null check (char_length(title) between 1 and 500),
  artist       text not null check (char_length(artist) <= 500),
  album        text check (char_length(album) <= 500),
  cover_url    text check (cover_url like 'https://%' and char_length(cover_url) <= 300),
  listen_count bigint not null default 0 check (listen_count >= 0),
  expires_at   timestamptz,
  -- Title and artist normalized, one per line, for matching. Set by trigger.
  search_text  text not null default '',
  unique (kind, mbid)
);

create index catalog_items_search_text_idx on public.catalog_items
  using gin (search_text extensions.gin_trgm_ops);
create index catalog_items_expires_at_idx on public.catalog_items (expires_at)
  where expires_at is not null;

create function public.set_search_text() returns trigger
  language plpgsql set search_path = ''
  as $$
  begin
    new.search_text := public.search_normalize(new.title) || E'\n' || public.search_normalize(new.artist);
    return new;
  end
  $$;

create trigger catalog_items_set_search_text before insert or update of title, artist, search_text
  on public.catalog_items for each row execute function public.set_search_text();

-- Reviewed works are searched the same way.
alter table public.works add column search_text text not null default '';
create trigger works_set_search_text before insert or update of title, artist, search_text
  on public.works for each row execute function public.set_search_text();
update public.works set search_text = '';
create index works_search_text_idx on public.works using gin (search_text extensions.gin_trgm_ops);

alter table public.catalog_items enable row level security;

-- Expired rows are hidden from everyone but the server, which deletes them.
create policy catalog_items_select_live on public.catalog_items for select to anon, authenticated
  using (expires_at is null or expires_at > (select now()));
grant select on public.catalog_items to anon, authenticated;

-- Searches reviewed works (at least one review) and live catalog rows of one kind.
-- Every word must appear in the title or the artist, ignoring case and accents; words
-- without letters or digits are skipped unless nothing else is left. If nothing matches,
-- close spellings (pg_trgm word similarity) are tried. Reviewed works first, then the
-- most listened. Words are passed as values; LIKE wildcards in them are escaped.
create function public.search_catalog(q text, search_kind text, max_results integer default 25)
  returns table (
    kind text, mbid uuid, title text, artist text, album text, cover_url text,
    listen_count bigint, reviewed boolean
  )
  language plpgsql stable security invoker set search_path = ''
  as $$
  declare
    words text[];
    patterns text[];
    lim integer := least(greatest(coalesce(max_results, 25), 1), 25);
  begin
    if search_kind is null or search_kind not in ('song', 'album') then
      raise exception 'search_kind must be "song" or "album"' using errcode = '22023';
    end if;
    words := array(
      select w from regexp_split_to_table(public.search_normalize(left(btrim(coalesce(q, '')), 100)), '\s+') w
      where w <> '' limit 10
    );
    if exists (select 1 from unnest(words) w where w ~ '[^[:punct:]]') then
      words := array(select w from unnest(words) w where w ~ '[^[:punct:]]');
    end if;
    if cardinality(words) = 0 then
      return;
    end if;
    patterns := array(
      select '%' || replace(replace(replace(w, '\', '\\'), '%', '\%'), '_', '\_') || '%'
      from unnest(words) w
    );

    return query
      select m.kind, m.mbid, m.title, m.artist, m.album, m.cover_url, m.listen_count, m.reviewed
      from (
        select distinct on (x.mbid) x.*
        from (
          select w.kind, w.mbid, w.title, w.artist, c.album,
                 coalesce(w.cover_url, c.cover_url) as cover_url,
                 coalesce(c.listen_count, 0) as listen_count, true as reviewed
          from public.works w
          left join public.catalog_items c
            on c.kind = w.kind and c.mbid = w.mbid and (c.expires_at is null or c.expires_at > now())
          where w.kind = search_kind
            and w.search_text like all (patterns)
            and exists (select 1 from public.reviews r where r.work_id = w.id)
          union all
          select c.kind, c.mbid, c.title, c.artist, c.album, c.cover_url, c.listen_count, false
          from public.catalog_items c
          where c.kind = search_kind
            and (c.expires_at is null or c.expires_at > now())
            and c.search_text like patterns[1]
            and c.search_text like all (patterns)
        ) x
        order by x.mbid, x.reviewed desc
      ) m
      order by m.reviewed desc, m.listen_count desc, m.title, m.mbid
      limit lim;
    if found then
      return;
    end if;

    return query
      select m.kind, m.mbid, m.title, m.artist, m.album, m.cover_url, m.listen_count, m.reviewed
      from (
        select distinct on (x.mbid) x.*
        from (
          select w.kind, w.mbid, w.title, w.artist, c.album,
                 coalesce(w.cover_url, c.cover_url) as cover_url,
                 coalesce(c.listen_count, 0) as listen_count, true as reviewed
          from public.works w
          left join public.catalog_items c
            on c.kind = w.kind and c.mbid = w.mbid and (c.expires_at is null or c.expires_at > now())
          where w.kind = search_kind
            and not exists (
              select 1 from unnest(words) v
              where not (w.search_text operator(extensions.%>) v)
            )
            and exists (select 1 from public.reviews r where r.work_id = w.id)
          union all
          select c.kind, c.mbid, c.title, c.artist, c.album, c.cover_url, c.listen_count, false
          from public.catalog_items c
          where c.kind = search_kind
            and (c.expires_at is null or c.expires_at > now())
            and c.search_text operator(extensions.%>) words[1]
            and not exists (
              select 1 from unnest(words) v
              where not (c.search_text operator(extensions.%>) v)
            )
        ) x
        order by x.mbid, x.reviewed desc
      ) m
      order by m.reviewed desc, m.listen_count desc, m.title, m.mbid
      limit lim;
  end
  $$;

-- Saves MusicBrainz results for 30 days (renewed when found again) and deletes expired
-- rows. Rows of the starting catalog stay permanent; only their listen count changes.
create function public.save_catalog_items(items jsonb) returns void
  language sql volatile security invoker set search_path = ''
  as $$
    insert into public.catalog_items as c
      (kind, mbid, title, artist, album, cover_url, listen_count, expires_at)
    select distinct on (x.kind, x.mbid)
      x.kind, x.mbid, x.title, x.artist, x.album, x.cover_url,
      greatest(coalesce(x.listen_count, 0), 0), now() + interval '30 days'
    from jsonb_to_recordset(items) as x(
      kind text, mbid uuid, title text, artist text, album text, cover_url text, listen_count bigint
    )
    on conflict (kind, mbid) do update set
      title        = case when c.expires_at is null then c.title else excluded.title end,
      artist       = case when c.expires_at is null then c.artist else excluded.artist end,
      album        = case when c.expires_at is null then c.album else coalesce(excluded.album, c.album) end,
      cover_url    = case when c.expires_at is null then c.cover_url else coalesce(excluded.cover_url, c.cover_url) end,
      listen_count = case when excluded.listen_count > 0 then excluded.listen_count else c.listen_count end,
      expires_at   = case when c.expires_at is null then null else excluded.expires_at end;
    delete from public.catalog_items where expires_at <= now();
  $$;

-- New functions run for service_role only by default; search is public.
grant execute on function public.search_normalize(text) to anon, authenticated;
grant execute on function public.search_catalog(text, text, integer) to anon, authenticated;
