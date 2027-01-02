-- Visitor counts and reports of wrong matches come from the site and nowhere else. cloudflare/worker.mjs sends a key with each one, and only it and
-- Cloudflare have that key. This table has each key's fingerprint, which can't be turned back into the key.
create table stats.keys (
  fingerprint text primary key check (fingerprint ~ '^[0-9a-f]{64}$'),
  made_at timestamptz not null default now(),
  used boolean not null default false  -- the site has sent it
);
alter table stats.keys enable row level security;  -- no policies, so nobody gets in this way

-- For the owner: makes a key and shows it once. Put it in Cloudflare as the secret WORKER_KEY. The one before it works until the site sends the new one.
create function stats.new_key() returns text language plpgsql set search_path = '' as $$
declare key text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  delete from stats.keys where not used;
  insert into stats.keys (fingerprint) values (encode(sha256(convert_to(key, 'UTF8')), 'hex'));
  return key;
end $$;

-- Stops anything that doesn't come from the site. Until the site has sent a key for the first time it lets everything in, as it did before there were
-- any, so nothing is lost while the first one is being set up.
create function stats.from_site() returns void language plpgsql set search_path = '' as $$
declare print text := encode(sha256(convert_to(nullif(current_setting('request.headers', true), '')::json ->> 'x-worker-key', 'UTF8')), 'hex'); known boolean;
begin
  select used into known from stats.keys where fingerprint = print;
  if known then return; end if;
  if known = false then  -- the first time it's sent
    update stats.keys set used = true where fingerprint = print;
    delete from stats.keys where fingerprint <> print;
    return;
  end if;
  if exists (select from stats.keys where used) then raise exception 'only the site can do this' using errcode = '42501'; end if;
end $$;
revoke execute on function stats.new_key(), stats.from_site() from public;

-- The same two functions as before, which now ask that first.
create or replace function public.count_visit(p_page text default null, p_shop text default null, p_visit boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform stats.from_site();
  if p_page ~ '^/([a-z-]{1,20}|(product|set|type|shop)/[a-z0-9-]{1,120})?$' and p_shop is null then
    perform stats.add('page', p_page);
    if p_visit then perform stats.add('visit'); end if;
  elsif p_shop ~ '^[a-z0-9-]{1,63}(\.[a-z0-9-]{1,63}){1,4}$' and length(p_shop) <= 100 and p_page is null then
    perform stats.add('shop', p_shop);
  else
    raise exception 'not something we count' using errcode = '22023';
  end if;
end $$;

create or replace function public.report_match(p_product text, p_url text, p_why text, p_note text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare words text := btrim(regexp_replace(coalesce(p_note, ''), '\s+', ' ', 'g')); day timestamptz := now() - interval '1 day';
begin
  perform stats.from_site();
  if (select count(*) >= 5 or coalesce(bool_or(why = p_why and note = words), false) from public.reports where url = p_url and made_at > day) then return; end if;
  if (select count(*) from public.reports where made_at > day) >= 200 then raise exception 'too many today' using errcode = 'PT429'; end if;
  insert into public.reports (product, url, why, note) values (p_product, p_url, p_why, words);
end $$;
