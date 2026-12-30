-- The old rule allowed one watch for each product, whatever the shop. one_of_each has replaced it.
-- Only run this once the site that watches single shops is live: the site before it can't save anything without the old rule.
alter table public.watches drop constraint watches_user_id_kind_term_key;
