-- Harden Row Level Security on auxiliary catalog and cache tables.
-- Edge Functions write to product_cache using the service role key (which bypasses RLS).
-- Direct client (anon/authenticated) access cannot mutate cache or demo catalog rows.

alter table if exists product_cache enable row level security;

-- No anon/authenticated policies on product_cache: only service_role (Edge Functions) may read/write.

alter table if exists demo_products enable row level security;

drop policy if exists "Anyone can read enabled demo products" on demo_products;
create policy "Anyone can read enabled demo products"
  on demo_products for select
  using (enabled = true);
