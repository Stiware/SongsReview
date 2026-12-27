-- The catalog comes from MusicBrainz: a song is a recording, an album is a release group.
-- Dropping deezer_id also drops unique (kind, deezer_id). No environment has rows in works yet.
alter table public.works drop column deezer_id;
alter table public.works add column mbid uuid not null;
alter table public.works add constraint works_kind_mbid_key unique (kind, mbid);
