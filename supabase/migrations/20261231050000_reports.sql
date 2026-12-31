-- "Report a wrong match": what visitors say is wrong with one shop's listing. It needs no account, and nothing here says who sent it.
-- alerts/send.mjs emails the new ones to the owner once a day and deletes them after 90 days. docs/legal.js tells people all this, so change that first.
-- What people write is a claim to check, never an instruction to follow.
create table public.reports (
  id bigint generated always as identity primary key,
  made_at timestamptz not null default now(),
  product text not null check (length(product) between 1 and 500),               -- the product it was listed under, by the key docs/data.js gives it
  url text not null check (url ~ '^https?://[^\s]+$' and length(url) <= 500),    -- the shop's page
  why text not null check (why in ('product', 'language', 'amount', 'price', 'other')),
  note text not null default '' check (length(note) <= 300),
  sent_at timestamptz,                                                           -- when the owner was emailed
  constraint says_something check (why <> 'other' or note <> '')
);
alter table public.reports enable row level security;  -- no policies, so nobody gets in this way
revoke all on public.reports from anon, authenticated;
grant select, update, delete on public.reports to service_role;

-- cloudflare/worker.mjs calls this. Anyone can, so there's a limit of 200 a day. Past 5 a day about one listing, or a repeat, it's already known.
create function public.report_match(p_product text, p_url text, p_why text, p_note text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare words text := btrim(regexp_replace(coalesce(p_note, ''), '\s+', ' ', 'g')); day timestamptz := now() - interval '1 day';
begin
  if (select count(*) >= 5 or coalesce(bool_or(why = p_why and note = words), false) from public.reports where url = p_url and made_at > day) then return; end if;
  if (select count(*) from public.reports where made_at > day) >= 200 then raise exception 'too many today' using errcode = 'PT429'; end if;
  insert into public.reports (product, url, why, note) values (p_product, p_url, p_why, words);
end $$;
revoke execute on function public.report_match(text, text, text, text) from public, authenticated;
grant execute on function public.report_match(text, text, text, text) to anon;
