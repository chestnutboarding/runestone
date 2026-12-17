export const SUPABASE_SCHEMA_SQL = `
-- RuneStone 24/7 Cloud Persistence & Authoritative Idle Simulation Schema (Supabase Postgres)
create table if not exists public.rs_accounts (
  username_key text primary key, display_name text not null,
  password_hash text not null, recovery_email text,
  created_at timestamptz not null default now(),
  last_login_at timestamptz not null default now()
);
alter table if exists public.rs_accounts add column if not exists recovery_email text;

create table if not exists public.rs_profiles (
  username_key text primary key references public.rs_accounts(username_key) on delete cascade, display_name text not null,
  room_key text not null default 'calderon', stage_mode text not null default 'calderon',
  gx double precision not null default 66.0, gy double precision not null default 66.0,
  combat_level integer not null default 3, total_level integer not null default 21,
  total_xp bigint not null default 0, auto_action_mode integer not null default 0,
  party_id text, clan_name text,
  race text not null default 'nord', vocation text not null default 'vanguard',
  is_online boolean not null default false, save_json jsonb not null default '{}'::jsonb,
  sim_delta_json jsonb not null default '{"kills":0,"gold":0,"xp":{},"dust":0,"ticks":0}'::jsonb,
  last_seen_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.rs_room_actors (
  username_key text primary key, display_name text not null,
  room_key text not null, stage_mode text not null default 'calderon',
  gx double precision not null default 66.0, gy double precision not null default 66.0,
  race text not null default 'nord', gender text not null default 'male',
  style text not null default 'melee', vocation text not null default 'fighter',
  weapon_tier integer not null default 1, armor_tier integer not null default 1,
  hp integer not null default 100, max_hp integer not null default 100,
  max_hit integer not null default 12, atk_interval_ms integer not null default 2400,
  active_skill text not null default 'melee', party_id text,
  is_online boolean not null default false, sim_active boolean not null default true,
  updated_at timestamptz not null default now()
);
create index if not exists idx_rs_room_actors_room on public.rs_room_actors(room_key);

create table if not exists public.rs_market_offers (
  offer_id text primary key, poster_name text not null,
  side text not null check (side in ('buy', 'sell')), item_name text not null,
  match_key text not null, unit_price bigint not null check (unit_price > 0),
  qty_remaining integer not null check (qty_remaining >= 0), fair_price bigint not null default 100,
  is_void_cosmetic boolean not null default false, item_snapshot jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists idx_rs_market_match on public.rs_market_offers(match_key, side);

create table if not exists public.rs_clans (
  clan_key text primary key, clan_name text not null,
  fort_json jsonb not null default '{}'::jsonb, boss_hp bigint not null default 0,
  roster_json jsonb not null default '[]'::jsonb, updated_at timestamptz not null default now()
);

create table if not exists public.rs_hiscores (
  username_key text primary key, display_name text not null,
  combat_level integer not null default 3, total_level integer not null default 21,
  total_xp bigint not null default 0, boss_kills integer not null default 0,
  bounty_kills integer not null default 0, pvp_kills integer not null default 0,
  -- Extended categories (power_rating, pvp_pickpockets, pvpPickpocketGold, outer_kills, duels_won, pet_battles_won, boss_floors, rebirths, abyssal_gates, collections, shipwright, race) sync via skills_json._rs_metrics
  skills_json jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now()
);
create index if not exists idx_rs_hiscores_total_xp on public.rs_hiscores(total_xp desc);
create index if not exists idx_rs_profiles_online on public.rs_profiles(is_online, updated_at desc);

alter table public.rs_accounts enable row level security;
alter table public.rs_profiles enable row level security;
alter table public.rs_room_actors enable row level security;
alter table public.rs_market_offers enable row level security;
alter table public.rs_clans enable row level security;
alter table public.rs_hiscores enable row level security;

create policy "Public read hiscores" on public.rs_hiscores for select using (true);
create policy "Public read market" on public.rs_market_offers for select using (true);
create policy "Public read room actors" on public.rs_room_actors for select using (true);
`;
