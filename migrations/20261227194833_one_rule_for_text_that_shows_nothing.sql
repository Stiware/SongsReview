-- one rule for text that shows nothing
-- Names and reviews need at least one character that can be seen (S19f). The list is
-- Unicode's Default_Ignorable_Code_Point, plus white space, control characters, the
-- annotation marks and the blank braille pattern. The app has the same rule in
-- src/lib/auth.ts.
create function public.has_visible_text(value text) returns boolean
  language sql immutable parallel safe set search_path = ''
  as $$
    select value ~ (
      '[^[:space:]\u0001-\u0020\u007f-\u00a0\u00ad\u034f\u061c\u115f\u1160\u1680\u17b4\u17b5'
      '\u180b-\u180f\u2000-\u200f\u2028-\u202f\u205f-\u206f\u2800\u3000\u3164\ufe00-\ufe0f\ufeff'
      '\uffa0\ufff0-\ufffb\U0001bca0-\U0001bca3\U0001d173-\U0001d17a\U000e0000-\U000e0fff]'
    )
  $$;
-- The checks run as the user who writes.
grant execute on function public.has_visible_text(text) to authenticated, service_role;

alter table public.profiles drop constraint profiles_display_name_check;
alter table public.profiles add constraint profiles_display_name_check
  check (char_length(display_name) <= 50 and public.has_visible_text(display_name));
alter table public.reviews drop constraint reviews_body_check;
alter table public.reviews add constraint reviews_body_check
  check (char_length(body) <= 2000 and public.has_visible_text(body));
