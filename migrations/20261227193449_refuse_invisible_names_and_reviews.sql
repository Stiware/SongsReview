-- refuse invisible names and reviews
-- [:space:] leaves out no-break, zero-width and filler characters, so a name or review made
-- only of them still looked empty (S19f).
alter table public.profiles drop constraint profiles_display_name_check;
alter table public.profiles add constraint profiles_display_name_check check (
  char_length(display_name) <= 50
  and display_name ~ '[^[:space:]\u00a0\u00ad\u034f\u061c\u115f\u1160\u1680\u17b4\u17b5\u180e\u2000-\u200f\u2028-\u202f\u205f-\u206f\u2800\u3000\u3164\ufeff\uffa0]'
);
alter table public.reviews drop constraint reviews_body_check;
alter table public.reviews add constraint reviews_body_check check (
  char_length(body) <= 2000
  and body ~ '[^[:space:]\u00a0\u00ad\u034f\u061c\u115f\u1160\u1680\u17b4\u17b5\u180e\u2000-\u200f\u2028-\u202f\u205f-\u206f\u2800\u3000\u3164\ufeff\uffa0]'
);
