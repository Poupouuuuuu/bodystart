-- ============================================================
-- 00019_loyalty_cards.sql
-- BodyStart : carte de fidélité (E1, 14/12/2026).
--
-- Migration ADDITIVE : trois tables nouvelles, rien de modifié dans
-- l'existant (finalize_order_loyalty, soldes et parrainage restent tels quels
-- jusqu'au moteur de cagnotte du 31/10, étape E1b).
--
--   * loyalty_cards                 : une carte par client (numéro du code-barres,
--                                     début de l'ancienneté, taux minimum manuel,
--                                     jeton PassKit, objet Google Wallet).
--   * loyalty_purchases             : achats identifiés (en ligne et en boutique),
--                                     base des niveaux : montant sur 12 mois ou
--                                     année civile (src/lib/fidelite/regles.ts).
--   * loyalty_wallet_registrations  : appareils Apple Wallet abonnés aux mises à
--                                     jour d'une carte (service web PassKit).
--
-- Droits (règle Supabase du 30/10/2026) : RLS activée, aucun droit pour anon et
-- authenticated, droits explicites pour service_role (accès côté serveur).
-- ============================================================

create extension if not exists "pgcrypto";

-- ------------------------------------------------------------
-- 1. loyalty_cards
-- ------------------------------------------------------------
create table public.loyalty_cards (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null unique references public.loyalty_customers(id) on delete restrict,

  -- Contenu du code-barres (Wallet, scan en caisse). Aléatoire : jamais le
  -- téléphone ni un identifiant devinable.
  card_number text not null unique
    default ('BSC' || upper(encode(gen_random_bytes(8), 'hex')))
    check (card_number ~ '^BSC[0-9A-F]{16}$'),

  status text not null default 'active' check (status in ('active', 'blocked')),

  -- Début de l'ancienneté (règle du 31/10 : 3 % la 1re année, 4 % dès 12 mois,
  -- 5 % dès 24 mois). Distinct de created_at pour pouvoir reprendre une date
  -- antérieure si la décision est de compter l'ancienneté des membres actuels.
  started_at timestamptz not null default now(),

  -- Taux minimum posé à la main par l'utilisateur (400 = 4 %), remplace PROCHE5.
  min_rate_bp integer check (min_rate_bp between 0 and 10000),
  min_rate_note text,

  -- Jeton d'authentification du pass Apple (au moins 16 caractères exigés par PassKit).
  apple_auth_token text not null default encode(gen_random_bytes(24), 'hex'),

  -- Identifiant de l'objet fidélité Google Wallet, posé à la première émission.
  google_object_id text unique,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.loyalty_cards is
  'Carte de fidélité : une par client. card_number = contenu du code-barres (aléatoire). started_at = début de l''ancienneté. min_rate_bp = taux minimum manuel en points de base.';

create trigger loyalty_cards_set_updated_at
  before update on public.loyalty_cards
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- 2. loyalty_purchases
-- ------------------------------------------------------------
create table public.loyalty_purchases (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.loyalty_customers(id) on delete restrict,

  -- Commande Shopify (en ligne ou POS) : un achat n'est compté qu'une fois.
  order_ref text not null unique,
  channel text not null check (channel in ('online', 'in_store')),

  -- Base éligible (projet de CGV 12.2) : payé produits après remises, hors
  -- livraison, hors part payée en cagnotte, hors cartes cadeaux.
  eligible_cents integer not null check (eligible_cents >= 0),
  -- Part remboursée (retours, CGV 12.7). Le montant net compté = eligible - refunded.
  refunded_cents integer not null default 0 check (refunded_cents >= 0),
  constraint loyalty_purchases_refund_le_eligible check (refunded_cents <= eligible_cents),

  purchased_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_loyalty_purchases_customer_date
  on public.loyalty_purchases(customer_id, purchased_at desc);

comment on table public.loyalty_purchases is
  'Achats identifiés d''un client (en ligne et en boutique), base des niveaux de la carte. Montant net = eligible_cents - refunded_cents.';

create trigger loyalty_purchases_set_updated_at
  before update on public.loyalty_purchases
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- 3. loyalty_wallet_registrations (Apple Wallet)
-- ------------------------------------------------------------
create table public.loyalty_wallet_registrations (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.loyalty_cards(id) on delete cascade,
  device_library_id text not null,
  push_token text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint loyalty_wallet_registrations_unique unique (card_id, device_library_id)
);

create index idx_loyalty_wallet_registrations_device
  on public.loyalty_wallet_registrations(device_library_id);

comment on table public.loyalty_wallet_registrations is
  'Appareils Apple Wallet abonnés aux mises à jour d''une carte (service web PassKit : enregistrement, notification APNs, récupération du pass à jour).';

create trigger loyalty_wallet_registrations_set_updated_at
  before update on public.loyalty_wallet_registrations
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- 4. Droits : RLS deny par défaut + droits explicites service_role
-- ------------------------------------------------------------
alter table public.loyalty_cards                enable row level security;
alter table public.loyalty_purchases            enable row level security;
alter table public.loyalty_wallet_registrations enable row level security;

revoke all on public.loyalty_cards                from anon, authenticated;
revoke all on public.loyalty_purchases            from anon, authenticated;
revoke all on public.loyalty_wallet_registrations from anon, authenticated;

grant select, insert, update, delete on public.loyalty_cards                to service_role;
grant select, insert, update, delete on public.loyalty_purchases            to service_role;
grant select, insert, update, delete on public.loyalty_wallet_registrations to service_role;
