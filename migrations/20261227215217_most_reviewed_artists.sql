-- most reviewed artists
-- Artists by number of reviews of their songs and albums, for the "most reviewed" part of
-- the artists page (S22b). Name and cover come from what was reviewed, so an artist stays
-- listed after its catalog rows expire.
create function public.reviewed_artists(max_results integer default 12)
  returns table (slug text, name text, cover_url text, review_count integer, average_rating numeric)
  language sql stable security invoker set search_path = ''
  as $$
    select w.artist_slug,
           (array_agg(public.main_artist(w.artist) order by r.created_at desc, r.id desc))[1],
           (array_agg(w.cover_url order by (w.kind = 'album') desc, r.created_at desc, r.id desc)
             filter (where w.cover_url is not null))[1],
           count(*)::integer,
           round(avg(r.rating), 2)
    from public.reviews r
    join public.works w on w.id = r.work_id
    where w.artist_slug not in ('', 'various-artists')
    group by w.artist_slug
    order by 4 desc, 5 desc, max(r.created_at) desc, 1
    limit least(greatest(coalesce(max_results, 12), 1), 50)
  $$;
grant execute on function public.reviewed_artists(integer) to anon, authenticated;
