-- One row for each product or search someone watches.
create table public.watches (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('product', 'search')),
  term text not null check (char_length(term) between 1 and 500),  -- product key, listing address, or the search's filters
  label text not null check (char_length(label) between 1 and 200),
  -- A few of the product's shop pages. If better title matching changes its key, these find it again.
  links text[] not null default '{}' check (cardinality(links) <= 5 and octet_length(array_to_string(links, '')) <= 3000),
  target numeric(10,2) check (target > 0),
  created_at timestamptz not null default now(),
  unique (user_id, kind, term)
);

-- Access rules: people only ever reach their own rows, and visitors who aren't logged in reach none.
alter table public.watches enable row level security;
create policy own_watches on public.watches for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.watches from anon, authenticated;
grant select, delete on public.watches to authenticated;
grant insert (kind, term, label, links, target, created_at) on public.watches to authenticated;
grant update (term, label, links, target) on public.watches to authenticated;

-- At most 300 each. The lock stops two requests at once from both squeezing in.
create function public.limit_watches() returns trigger language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  if (select count(*) from public.watches where user_id = new.user_id) >= 300 then
    raise exception 'watchlist full' using errcode = 'PT409';
  end if;
  return new;
end $$;
create trigger limit_watches before insert on public.watches for each row execute function public.limit_watches();
revoke execute on function public.limit_watches() from public, anon, authenticated;

-- Deletes the login and, with it, every row above. It only works within 5 minutes of typing the password,
-- so a phone left unlocked isn't enough.
create function public.delete_my_account() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (
    select 1 from jsonb_array_elements(auth.jwt() -> 'amr') a
    where a ->> 'method' = 'password' and (a ->> 'timestamp')::bigint > extract(epoch from now()) - 300
  ) then
    raise exception 'password needed' using errcode = 'PT403';
  end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
