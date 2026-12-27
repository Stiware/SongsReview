-- tighten profile names and review text
-- btrim removes only plain spaces: a name or review made of tabs or line breaks passed, and
-- a name could carry any number of trailing spaces (S19f).
alter table public.profiles drop constraint profiles_display_name_check;
alter table public.profiles add constraint profiles_display_name_check
  check (char_length(display_name) <= 50 and display_name ~ '[^[:space:]]');
alter table public.reviews drop constraint reviews_body_check;
alter table public.reviews add constraint reviews_body_check
  check (char_length(body) <= 2000 and body ~ '[^[:space:]]');
