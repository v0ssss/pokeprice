-- Visitor counts: how often each page was opened, how many visits there were, and clicks to each shop. Only a total for each day, never who.
-- docs/legal.js tells people what's counted. If this changes, change that first.
-- The site can add to a total and nothing else. To read them: Table Editor in Supabase, then choose the schema "stats".
create schema stats;
revoke all on schema stats from public;

create table stats.counts (
  day date not null,  -- in Sydney
  what text not null check (what in ('visit', 'page', 'shop')),
  name text not null check (length(name) <= 140),  -- a page's address or a shop's website. Visits have none
  total int not null default 0,
  primary key (day, what, name)
);
alter table stats.counts enable row level security;  -- no policies, so nobody gets in this way either

-- Adds one. Anyone can call count_visit() below, so past 20,000 different names in a day the rest share one row, and nobody can fill the database.
create function stats.add(p_what text, p_name text default '') returns void language plpgsql set search_path = '' as $$
declare today date := (now() at time zone 'Australia/Sydney')::date;
begin
  update stats.counts set total = total + 1 where day = today and what = p_what and name = p_name;
  if found then return; end if;
  insert into stats.counts as c (day, what, name, total)
    values (today, p_what, case when (select count(*) from stats.counts where day = today) < 20000 then p_name else 'other' end, 1)
    on conflict (day, what, name) do update set total = c.total + 1;
end $$;

-- cloudflare/worker.mjs calls this once for each page opened or link to a shop followed. It takes the address of one of the site's own kinds of
-- page, or a shop's website, and nothing else, so nothing about a person can be saved by mistake. The worker has the same two patterns.
create function public.count_visit(p_page text default null, p_shop text default null, p_visit boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_page ~ '^/([a-z-]{1,20}|(product|set|type|shop)/[a-z0-9-]{1,120})?$' and p_shop is null then
    perform stats.add('page', p_page);
    if p_visit then perform stats.add('visit'); end if;
  elsif p_shop ~ '^[a-z0-9-]{1,63}(\.[a-z0-9-]{1,63}){1,4}$' and length(p_shop) <= 100 and p_page is null then
    perform stats.add('shop', p_shop);
  else
    raise exception 'not something we count' using errcode = '22023';
  end if;
end $$;
revoke execute on function public.count_visit(text, text, boolean) from public, authenticated;
grant execute on function public.count_visit(text, text, boolean) to anon;

-- ---------- for the owner ----------

-- Accounts by the day they were made. Ones that were never confirmed or have since been deleted aren't in it.
create function stats.accounts() returns table (day date, total bigint) language sql stable set search_path = '' as $$
  select (created_at at time zone 'Australia/Sydney')::date, count(*) from auth.users where email_confirmed_at is not null and deleted_at is null group by 1
$$;

create view stats.by_day with (security_invoker = on) as
  select day, coalesce(sum(total) filter (where what = 'visit'), 0) as visits, coalesce(sum(total) filter (where what = 'page'), 0) as pages_opened,
    coalesce(sum(total) filter (where what = 'shop'), 0) as clicks_to_shops, coalesce(sum(total) filter (where what = 'account'), 0) as accounts_made
  from (select day, what, total from stats.counts union all select day, 'account', total from stats.accounts()) c group by day order by day desc;

create view stats.by_month with (security_invoker = on) as
  select to_char(day, 'YYYY-MM') as month, sum(visits) as visits, sum(pages_opened) as pages_opened, sum(clicks_to_shops) as clicks_to_shops, sum(accounts_made) as accounts_made
  from stats.by_day group by 1 order by 1 desc;

create function stats.top(p_what text) returns table (name text, last_7_days bigint, last_30_days bigint, all_time bigint) language sql stable set search_path = '' as $$
  select name, coalesce(sum(total) filter (where day > now() at time zone 'Australia/Sydney' - interval '7 days'), 0),
    coalesce(sum(total) filter (where day > now() at time zone 'Australia/Sydney' - interval '30 days'), 0), sum(total)
  from stats.counts where what = p_what group by name order by 3 desc, 4 desc, 1
$$;
create view stats.shops with (security_invoker = on) as select name as shop, last_7_days, last_30_days, all_time from stats.top('shop');
create view stats.pages with (security_invoker = on) as select name as page, last_7_days, last_30_days, all_time from stats.top('page');

revoke execute on function stats.add(text, text), stats.accounts(), stats.top(text) from public;
