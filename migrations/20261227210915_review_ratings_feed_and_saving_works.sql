-- review ratings, feed and saving works
-- Writing and reading reviews (S20). Averages come from a view that runs with the caller's
-- rights (S20g); the feed gives each review with its work, album and author; save_work
-- saves a work once from what the server already saved from MusicBrainz (S20c).

-- Count and average (1 to 5, two decimals) of each reviewed work.
create view public.work_ratings with (security_invoker = true) as
  select w.id as work_id, w.kind, w.mbid,
         count(*)::integer as review_count,
         round(avg(r.rating), 2) as average_rating
  from public.works w
  join public.reviews r on r.work_id = w.id
  group by w.id;

-- Every review with its work and author; the album of a song while its catalog row lives.
create view public.review_feed with (security_invoker = true) as
  select r.id, r.user_id, r.rating, r.body, r.created_at, r.updated_at,
         w.id as work_id, w.kind, w.mbid, w.title, w.artist, w.slug, w.cover_url,
         c.album,
         p.display_name as author
  from public.reviews r
  join public.works w on w.id = r.work_id
  join public.profiles p on p.user_id = r.user_id
  left join public.catalog_items c on c.kind = w.kind and c.mbid = w.mbid;

grant select on public.work_ratings, public.review_feed to anon, authenticated;

-- The works row of a song or album, saved once from a live catalog row or, for a song, a
-- saved track list (cover from its album: a saved one first, as the song page picks it).
-- Returns null for an id we have not saved. Two calls at once end with one row.
create function public.save_work(work_kind text, work_mbid uuid) returns bigint
  language plpgsql volatile security invoker set search_path = ''
  as $$
  declare
    found_id bigint;
    found_title text;
    found_artist text;
    found_cover text;
  begin
    if work_kind is null or work_kind not in ('song', 'album') or work_mbid is null then
      raise exception 'work_kind must be "song" or "album"' using errcode = '22023';
    end if;

    select w.id into found_id from public.works w where w.kind = work_kind and w.mbid = work_mbid;
    if found_id is not null then
      return found_id;
    end if;

    select c.title, c.artist, c.cover_url into found_title, found_artist, found_cover
    from public.catalog_items c
    where c.kind = work_kind and c.mbid = work_mbid and (c.expires_at is null or c.expires_at > now());

    if found_title is null and work_kind = 'song' then
      select t.title, t.artist, a.cover_url into found_title, found_artist, found_cover
      from public.album_tracks t
      left join public.catalog_items a
        on a.kind = 'album' and a.mbid = t.album_mbid and (a.expires_at is null or a.expires_at > now())
      where t.mbid = work_mbid
      order by (a.mbid is not null) desc, a.listen_count desc nulls last, t.album_mbid, t.disc, t.position
      limit 1;
    end if;

    if found_title is null then
      return null;
    end if;

    insert into public.works (kind, mbid, title, artist, artist_slug, slug, cover_url)
    values (
      work_kind, work_mbid, found_title, found_artist,
      public.slugify(public.main_artist(found_artist)), public.slugify(found_title), found_cover
    )
    on conflict (kind, mbid) do nothing
    returning id into found_id;

    if found_id is null then
      select w.id into found_id from public.works w where w.kind = work_kind and w.mbid = work_mbid;
    end if;
    return found_id;
  end
  $$;

-- The server only, like save_catalog_items.
revoke execute on function public.save_work(text, uuid) from public, anon, authenticated;
grant execute on function public.save_work(text, uuid) to service_role;

-- Search takes its counts and averages from the same view. Same signature, settings and
-- grants as before; only the review numbers' source changes.
create or replace function public.search_catalog(q text, search_kind text, max_results integer default 25)
  returns table (
    kind text, mbid uuid, title text, artist text, album text, cover_url text,
    listen_count bigint, reviewed boolean, review_count integer, average_rating numeric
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
      select m.kind, m.mbid, m.title, m.artist, m.album, m.cover_url, m.listen_count, m.reviewed,
             m.review_count, m.average_rating
      from (
        select distinct on (x.mbid) x.*
        from (
          select w.kind, w.mbid, w.title, w.artist, c.album,
                 coalesce(w.cover_url, c.cover_url) as cover_url,
                 coalesce(c.listen_count, 0) as listen_count, true as reviewed,
                 s.review_count, s.average_rating
          from public.works w
          join public.work_ratings s on s.work_id = w.id
          left join public.catalog_items c
            on c.kind = w.kind and c.mbid = w.mbid and (c.expires_at is null or c.expires_at > now())
          where w.kind = search_kind
            and w.search_text like all (patterns)
          union all
          select c.kind, c.mbid, c.title, c.artist, c.album, c.cover_url, c.listen_count, false,
                 0, null::numeric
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
      select m.kind, m.mbid, m.title, m.artist, m.album, m.cover_url, m.listen_count, m.reviewed,
             m.review_count, m.average_rating
      from (
        select distinct on (x.mbid) x.*
        from (
          select w.kind, w.mbid, w.title, w.artist, c.album,
                 coalesce(w.cover_url, c.cover_url) as cover_url,
                 coalesce(c.listen_count, 0) as listen_count, true as reviewed,
                 s.review_count, s.average_rating
          from public.works w
          join public.work_ratings s on s.work_id = w.id
          left join public.catalog_items c
            on c.kind = w.kind and c.mbid = w.mbid and (c.expires_at is null or c.expires_at > now())
          where w.kind = search_kind
            and not exists (
              select 1 from unnest(words) v
              where not (w.search_text operator(extensions.%>) v)
            )
          union all
          select c.kind, c.mbid, c.title, c.artist, c.album, c.cover_url, c.listen_count, false,
                 0, null::numeric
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
