-- ============================================================
-- 00022 : suivi des commandes payées vues par le moteur de cagnotte
-- (carte de fidélité, 14/12/2026).
--
-- Une ligne par commande Shopify payée (orders/paid) traitée par le moteur
-- du 31/10 : ce qui en est sorti (cagnotte créditée, commande en caisse sans
-- client rattaché, client sans carte…). Sert de compteur, notamment pour la
-- part des tickets de caisse avec un client, et de journal pour le support.
-- Aucune donnée personnelle : la référence de commande et, si le client est
-- identifié, son id.
--
-- L'idempotence du crédit ne repose pas sur cette table : elle est assurée
-- par la contrainte unique de loyalty_purchases.order_ref (00019) et le
-- « on conflict do nothing » de fidelite_crediter_achat (00021). Ici aussi,
-- une commande n'a qu'une ligne (clé primaire), la 1re issue est gardée.
--
-- Additive : une table nouvelle, rien de modifié. N'écrit que si le moteur
-- est actif (FIDELITE_MOTEUR=actif en production).
-- ============================================================

create table public.loyalty_order_outcomes (
  order_ref text primary key,
  channel text not null check (channel in ('online', 'in_store')),
  outcome text not null check (outcome in (
    'credited',          -- cagnotte créditée (éventuellement 0 € si base nulle)
    'pos_no_customer',   -- vente en caisse sans client rattaché : rien
    'unknown_customer',  -- client rattaché mais introuvable dans le registre
    'no_card',           -- client sans carte de fidélité
    'card_blocked',      -- carte bloquée
    'anonymized'         -- client anonymisé
  )),
  customer_id uuid references public.loyalty_customers(id) on delete set null,
  base_cents integer check (base_cents >= 0),
  earned_cents integer check (earned_cents >= 0),
  created_at timestamptz not null default now()
);

create index idx_loyalty_order_outcomes_channel_outcome
  on public.loyalty_order_outcomes(channel, outcome, created_at desc);

comment on table public.loyalty_order_outcomes is
  'Issue de chaque commande payée traitée par le moteur de cagnotte (une ligne par commande). Compteur et journal, sans donnée personnelle.';

alter table public.loyalty_order_outcomes enable row level security;
revoke all on table public.loyalty_order_outcomes from anon, authenticated;
grant select, insert, update, delete on table public.loyalty_order_outcomes to service_role;
