-- shared limit of lookups
-- Amplify runs several copies of the server, so the limit of MusicBrainz lookups per visitor
-- (S24) is counted here, by minute. `visitor` is a hash, never an address or an account, and
-- rows are deleted once their minute has passed. Only the server uses it.
create table public.lookup_counts (
  visitor text not null check (char_length(visitor) = 64),
  minute  timestamptz not null,
  lookups integer not null check (lookups > 0),
  primary key (visitor, minute)
);
create index lookup_counts_minute_idx on public.lookup_counts (minute);
alter table public.lookup_counts enable row level security;

-- Counts one lookup and says whether it is allowed; a refused one is not counted.
create function public.start_lookup(visitor_hash text, max_lookups integer) returns boolean
  language plpgsql volatile security invoker set search_path = ''
  as $$
  declare
    this_minute timestamptz := date_trunc('minute', now());
    counted integer;
  begin
    delete from public.lookup_counts c where c.minute < this_minute;
    insert into public.lookup_counts as c (visitor, minute, lookups)
      values (visitor_hash, this_minute, 1)
      on conflict (visitor, minute) do update set lookups = c.lookups + 1
        where c.lookups < max_lookups
      returning c.lookups into counted;
    return counted is not null;
  end
  $$;
revoke execute on function public.start_lookup(text, integer) from public, anon, authenticated;
grant execute on function public.start_lookup(text, integer) to service_role;
