-- People can log in with an emailed link and never choose a password, so a link opened in the last 5 minutes now counts as much as a
-- password typed in the last 5 minutes. An older login still isn't enough, so neither is a phone left unlocked.
create or replace function public.delete_my_account() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (
    select 1 from jsonb_array_elements(auth.jwt() -> 'amr') a
    where a ->> 'method' in ('password', 'otp') and (a ->> 'timestamp')::bigint > extract(epoch from now()) - 300
  ) then
    raise exception 'log in again first' using errcode = 'PT403';
  end if;
  delete from auth.users where id = auth.uid();
end $$;
