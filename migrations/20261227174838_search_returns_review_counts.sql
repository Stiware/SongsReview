-- search returns review counts
-- search_catalog also returns each item's review count and average rating (1 to 5, two
-- decimals): 0 and null for items without reviews. The return type changes, so the
-- function is dropped and created again with its settings and grants.

drop function public.search_catalog(text, text, integer);

create function public.search_catalog(q text, search_kind text, max_results integer default 25)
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
          cross join lateral (
            select count(*)::integer as review_count, round(avg(r.rating), 2) as average_rating
            from public.reviews r where r.work_id = w.id
          ) s
          left join public.catalog_items c
            on c.kind = w.kind and c.mbid = w.mbid and (c.expires_at is null or c.expires_at > now())
          where w.kind = search_kind
            and w.search_text like all (patterns)
            and s.review_count > 0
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
          cross join lateral (
            select count(*)::integer as review_count, round(avg(r.rating), 2) as average_rating
            from public.reviews r where r.work_id = w.id
          ) s
          left join public.catalog_items c
            on c.kind = w.kind and c.mbid = w.mbid and (c.expires_at is null or c.expires_at > now())
          where w.kind = search_kind
            and not exists (
              select 1 from unnest(words) v
              where not (w.search_text operator(extensions.%>) v)
            )
            and s.review_count > 0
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

grant execute on function public.search_catalog(text, text, integer) to anon, authenticated;
