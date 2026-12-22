-- ============================================================
-- CAGNOTTE BODYSTART : installation dans la base du site.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase, puis « Run ».
-- Résultat attendu, en bas : « OK, 6 sur 6 ».
--
-- Ce fichier ajoute seulement : aucune table, colonne ni donnée n'est effacée
-- ou renommée. Il ne change rien au site tant que la cagnotte n'est pas
-- ouverte. On peut le relancer sans risque : la 2e fois, il ne fait rien.
-- Retour en arrière : supabase/cagnotte/retour-arriere.sql.
-- Fabriqué par scripts/cagnotte-sql.mjs : ne pas modifier à la main.
-- ============================================================
begin;
set local lock_timeout = '10s';

do $garde$
begin
  if to_regclass('public.loyalty_customers') is null or to_regclass('public.loyalty_redemptions') is null then
    raise exception 'Mauvaise base : les tables de la cagnotte du site n''existent pas ici. Rien n''a été changé.';
  end if;
  if to_regclass('public.fidelite_etat') is not null then
    raise notice 'Déjà installé : rien à refaire.';
    return;
  end if;
  execute $installation$
-- >>> 00019_loyalty_cards.sql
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

-- >>> 00020_loyalty_engine_2026_10_31.sql
-- ============================================================
-- 00020_loyalty_engine_2026_10_31.sql
-- BodyStart : moteur de cagnotte de la règle du 31/10/2026 (E1b, 14/12/2026).
--
-- ADDITIF. Les fonctions actuelles (finalize_order_loyalty, parrainage 5 % à
-- vie, reverse_loyalty_spend…) ne sont pas modifiées et restent celles du site
-- jusqu'au lancement de la carte. Le nouveau moteur vit à côté, préfixé
-- fidelite_, et ne sert qu'une fois branché (webhook, caisse) au lancement.
-- Au lancement, la bascule est franche : plus aucun appel à
-- finalize_order_loyalty une fois le webhook et la caisse passés sur fidelite_*.
-- (Filet de sécurité : fidelite_reconcilier absorbe un écart laissé par
-- l'ancien moteur, voir plus bas.)
--
-- Règle du 31/10 (décisions de l'utilisateur des 30 et 31/10) :
--   * cagnotte en % de chaque achat payé, créditée tout de suite. Le taux
--     (3, 4 ou 5 %) est calculé côté serveur (src/lib/fidelite/regles.ts) et
--     passé à fidelite_crediter_achat ;
--   * bonus de 3 € à la création de la carte, utilisable après le 1er achat payé ;
--   * parrainage : 5 € une seule fois au parrain et au filleul, au 1er achat
--     payé du filleul ;
--   * utilisation dès 1 €, jusqu'à 50 % du ticket ;
--   * expiration par lots : gagné de janvier à novembre, fin le 31/12 de
--     l'année ; gagné en décembre, fin le 31/12 de l'année suivante ; rien
--     avant le 31/12/2027 ;
--   * retour (projet de CGV 12.7) : on retire la cagnotte gagnée et on
--     recrédite la cagnotte utilisée ; le solde peut devenir négatif (dette)
--     et se déduit des gains suivants ;
--   * données conservées 3 ans après le dernier achat (projet de texte de
--     confidentialité) : fidelite_anonymiser, appelée par un cron quotidien.
--
-- Modèle :
--   * loyalty_lots : chaque crédit est un lot daté, avec son reste et sa fin
--     de validité. Solde disponible = somme des restes des lots débloqués et
--     non expirés ;
--   * loyalty_customers.loyalty_balance_cents reste le solde disponible (cache,
--     toujours >= 0), loyalty_debt_cents la dette (>= 0). Solde affiché =
--     disponible - dette ; l'un des deux est toujours nul (un crédit rembourse
--     d'abord la dette, un retrait vide d'abord le disponible) ;
--   * loyalty_order_spends / loyalty_lot_spends : ce qu'une commande a utilisé,
--     lot par lot (utilisation dans l'ordre des fins de validité) ;
--   * loyalty_refunds_processed : un remboursement n'est traité qu'une fois.
--
-- Chaque opération commence par fidelite_preparer (client verrouillé) :
--   1. fidelite_reconcilier : si le cache ne correspond plus aux lots (solde
--      de l'ancien moteur, ou mouvement de l'ancien moteur pendant la
--      bascule), l'écart positif devient un lot « carryover » (fin de validité
--      du moment : 31/12/2027 pour la reprise au lancement), l'écart négatif
--      est retiré des lots ;
--   2. fidelite_expirer_client : les lots arrivés à échéance sont mis à zéro,
--      avec une ligne « expiry » au grand livre.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Colonnes et types ajoutés à l'existant
-- ------------------------------------------------------------
alter table public.loyalty_customers
  add column if not exists loyalty_debt_cents integer not null default 0,
  add column if not exists anonymized_at timestamptz;
alter table public.loyalty_customers
  add constraint loyalty_customers_debt_check check (loyalty_debt_cents >= 0);

comment on column public.loyalty_customers.loyalty_debt_cents is
  'Dette de cagnotte (retour d''un achat dont la cagnotte gagnée était déjà utilisée). Se déduit des gains suivants. Solde affiché = loyalty_balance_cents - loyalty_debt_cents.';
comment on column public.loyalty_customers.anonymized_at is
  'Date d''anonymisation (3 ans sans achat, fidelite_anonymiser). Téléphone, e-mail, nom et lien Shopify effacés ; montants gardés.';

alter table public.loyalty_transactions drop constraint if exists loyalty_transactions_type_check;
alter table public.loyalty_transactions add constraint loyalty_transactions_type_check
  check (type in (
    'referral_commission', -- ancien moteur : crédit parrain 5 % (+)
    'referral_revoke',     -- ancien moteur : débit parrain au remboursement (-)
    'spend',               -- utilisation de la cagnotte (-)
    'spend_reversal',      -- cagnotte utilisée recréditée après un retour (+)
    'adjustment',          -- ajustement manuel
    'import_credit',       -- crédit d'accueil import legacy (+)
    'earn',                -- règle du 31/10 : % d'un achat payé (+)
    'earn_reversal',       -- retour : cagnotte gagnée retirée (-)
    'welcome_bonus',       -- bonus de 3 €, inscrit à son déblocage (+)
    'referral_bonus',      -- parrainage 5 € (+)
    'expiry'               -- lots expirés (-)
  ));

alter table public.loyalty_purchases
  add column if not exists rate_bp integer check (rate_bp between 0 and 10000),
  add column if not exists earned_cents integer not null default 0 check (earned_cents >= 0),
  add column if not exists earn_reversed_cents integer not null default 0 check (earn_reversed_cents >= 0);
alter table public.loyalty_purchases
  add constraint loyalty_purchases_earn_reversed_le check (earn_reversed_cents <= earned_cents);

-- ------------------------------------------------------------
-- 2. Tables
-- ------------------------------------------------------------
create table public.loyalty_lots (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.loyalty_customers(id) on delete restrict,
  source text not null check (source in (
    'purchase', 'welcome_bonus', 'referral_bonus', 'carryover', 'spend_reversal', 'adjustment'
  )),
  amount_cents integer not null check (amount_cents > 0),
  remaining_cents integer not null check (remaining_cents >= 0),
  constraint loyalty_lots_remaining_le_amount check (remaining_cents <= amount_cents),
  earned_at timestamptz not null,
  expires_at timestamptz not null,          -- instant où le lot n'est plus utilisable
  unlocked_at timestamptz,                  -- null : bloqué (bonus avant le 1er achat payé), n'expire pas
  order_ref text,                           -- commande d'origine
  related_customer_id uuid references public.loyalty_customers(id), -- parrain ou filleul
  created_at timestamptz not null default now()
);

create index idx_loyalty_lots_customer_open
  on public.loyalty_lots(customer_id, expires_at) where remaining_cents > 0;
create index idx_loyalty_lots_expiry_open
  on public.loyalty_lots(expires_at) where remaining_cents > 0 and unlocked_at is not null;
create unique index idx_loyalty_lots_one_welcome
  on public.loyalty_lots(customer_id) where source = 'welcome_bonus';

comment on table public.loyalty_lots is
  'Lots de cagnotte (règle du 31/10) : un par crédit, avec reste et fin de validité. Utilisation dans l''ordre des fins de validité.';

create table public.loyalty_order_spends (
  order_ref text primary key,
  customer_id uuid not null references public.loyalty_customers(id) on delete restrict,
  channel text not null check (channel in ('online', 'in_store')),
  amount_cents integer not null check (amount_cents > 0),
  reversed_cents integer not null default 0 check (reversed_cents >= 0),
  constraint loyalty_order_spends_reversed_le check (reversed_cents <= amount_cents),
  created_at timestamptz not null default now()
);
create index idx_loyalty_order_spends_customer on public.loyalty_order_spends(customer_id);

create table public.loyalty_lot_spends (
  id uuid primary key default gen_random_uuid(),
  lot_id uuid not null references public.loyalty_lots(id) on delete restrict,
  order_ref text not null references public.loyalty_order_spends(order_ref) on delete restrict,
  amount_cents integer not null check (amount_cents > 0),
  created_at timestamptz not null default now()
);
create index idx_loyalty_lot_spends_order on public.loyalty_lot_spends(order_ref);
create index idx_loyalty_lot_spends_lot on public.loyalty_lot_spends(lot_id);

create table public.loyalty_refunds_processed (
  refund_ref text primary key,
  order_ref text not null,
  processed_at timestamptz not null default now()
);

alter table public.loyalty_lots              enable row level security;
alter table public.loyalty_order_spends      enable row level security;
alter table public.loyalty_lot_spends        enable row level security;
alter table public.loyalty_refunds_processed enable row level security;

revoke all on public.loyalty_lots              from anon, authenticated;
revoke all on public.loyalty_order_spends      from anon, authenticated;
revoke all on public.loyalty_lot_spends        from anon, authenticated;
revoke all on public.loyalty_refunds_processed from anon, authenticated;

grant select, insert, update, delete on public.loyalty_lots              to service_role;
grant select, insert, update, delete on public.loyalty_order_spends      to service_role;
grant select, insert, update, delete on public.loyalty_lot_spends        to service_role;
grant select, insert, update, delete on public.loyalty_refunds_processed to service_role;

-- ------------------------------------------------------------
-- 3. Outils
-- ------------------------------------------------------------

-- Fin de validité d'un gain : le 1er janvier qui suit son dernier jour, 00 h
-- heure de Paris. Miroir de src/lib/fidelite/expiration.ts (mêmes cas testés).
create or replace function public.fidelite_fin_de_validite(p_le timestamptz)
returns timestamptz
language plpgsql
stable
set search_path = public
as $$
declare
  v_jour  date := (p_le at time zone 'Europe/Paris')::date;
  v_annee integer := extract(year from v_jour)::integer;
begin
  if extract(month from v_jour) = 12 then v_annee := v_annee + 1; end if;
  if v_annee < 2027 then v_annee := 2027; end if;  -- première remise à zéro le 31/12/2027
  return make_timestamptz(v_annee + 1, 1, 1, 0, 0, 0, 'Europe/Paris');
end;
$$;

-- Solde disponible : lots débloqués, non expirés.
create or replace function public.fidelite_solde_disponible(p_customer_id uuid)
returns integer
language sql
stable
set search_path = public
as $$
  select coalesce(sum(remaining_cents), 0)::integer
  from public.loyalty_lots
  where customer_id = p_customer_id
    and unlocked_at is not null
    and remaining_cents > 0
    and expires_at > now()
$$;

-- Recalcule le cache loyalty_balance_cents à partir des lots.
create or replace function public.fidelite_maj_solde(p_customer_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_solde integer := public.fidelite_solde_disponible(p_customer_id);
begin
  update public.loyalty_customers set loyalty_balance_cents = v_solde where id = p_customer_id;
  return v_solde;
end;
$$;

-- Retire un montant des lots disponibles (le lot d'achat de
-- `p_order_ref_d_abord` d'abord, puis par fin de validité). Renvoie ce qui n'a
-- pas pu être retiré. Ne touche ni au cache ni au grand livre.
create or replace function public.fidelite_retirer_des_lots(
  p_customer_id        uuid,
  p_amount_cents       integer,
  p_order_ref_d_abord  text default null
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reste integer := greatest(coalesce(p_amount_cents, 0), 0);
  v_lot   record;
  v_pris  integer;
begin
  for v_lot in
    select id, remaining_cents from public.loyalty_lots
    where customer_id = p_customer_id and unlocked_at is not null and remaining_cents > 0 and expires_at > now()
    order by (source = 'purchase' and order_ref is not distinct from p_order_ref_d_abord) desc, expires_at, earned_at, id
    for update
  loop
    exit when v_reste = 0;
    v_pris := least(v_reste, v_lot.remaining_cents);
    update public.loyalty_lots set remaining_cents = remaining_cents - v_pris where id = v_lot.id;
    v_reste := v_reste - v_pris;
  end loop;
  return v_reste;
end;
$$;

-- Aligne les lots sur le cache quand un mouvement a eu lieu hors du moteur
-- (solde de l'ancien moteur à la première opération, ou mouvement de l'ancien
-- moteur pendant la bascule). Après chaque opération du moteur, le cache vaut
-- la somme des restes des lots débloqués (les lots échus sont mis à zéro
-- juste après, par fidelite_expirer_client) : tout écart vient de l'extérieur.
-- Écart positif : lot « carryover » (après remboursement de la dette).
-- Écart négatif : retiré des lots. Pas de ligne au grand livre : l'ancien
-- moteur a écrit la sienne. Client verrouillé par l'appelant.
create or replace function public.fidelite_reconcilier(p_customer_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cache     integer;
  v_dette     integer;
  v_lots      integer;
  v_ecart     integer;
  v_rembourse integer;
begin
  select loyalty_balance_cents, loyalty_debt_cents into v_cache, v_dette
  from public.loyalty_customers where id = p_customer_id;
  select coalesce(sum(remaining_cents), 0)::integer into v_lots
  from public.loyalty_lots where customer_id = p_customer_id and unlocked_at is not null and remaining_cents > 0;
  v_ecart := coalesce(v_cache, 0) - v_lots;

  if v_ecart > 0 then
    v_rembourse := least(v_ecart, coalesce(v_dette, 0));
    if v_rembourse > 0 then
      update public.loyalty_customers set loyalty_debt_cents = loyalty_debt_cents - v_rembourse where id = p_customer_id;
    end if;
    if v_ecart - v_rembourse > 0 then
      insert into public.loyalty_lots(customer_id, source, amount_cents, remaining_cents, earned_at, expires_at, unlocked_at)
      values (p_customer_id, 'carryover', v_ecart - v_rembourse, v_ecart - v_rembourse, now(),
              public.fidelite_fin_de_validite(now()), now());
    end if;
  elsif v_ecart < 0 then
    perform public.fidelite_retirer_des_lots(p_customer_id, -v_ecart, null);
  end if;
  return v_ecart;
end;
$$;

-- Met à zéro les lots débloqués arrivés à échéance et l'inscrit au grand livre.
-- Les lots bloqués (bonus avant le 1er achat) n'expirent pas : leur fin de
-- validité est recalculée à leur déblocage. Client verrouillé par l'appelant.
create or replace function public.fidelite_expirer_client(p_customer_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lot    record;
  v_expire integer := 0;
  v_solde  integer;
begin
  for v_lot in
    select id, remaining_cents from public.loyalty_lots
    where customer_id = p_customer_id and unlocked_at is not null
      and remaining_cents > 0 and expires_at <= now()
    for update
  loop
    update public.loyalty_lots set remaining_cents = 0 where id = v_lot.id;
    v_expire := v_expire + v_lot.remaining_cents;
  end loop;

  if v_expire > 0 then
    v_solde := public.fidelite_maj_solde(p_customer_id);
    insert into public.loyalty_transactions(customer_id, type, amount_cents, balance_after_cents, channel, notes)
    values (p_customer_id, 'expiry', v_expire, v_solde, 'online', 'Cagnotte expirée');
  end if;
  return v_expire;
end;
$$;

-- Début de toute opération : verrou, réconciliation, expiration. Renvoie le
-- montant expiré.
create or replace function public.fidelite_preparer(p_customer_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
begin
  perform 1 from public.loyalty_customers where id = p_customer_id for update;
  if not found then raise exception 'loyalty_customer not found: %', p_customer_id; end if;
  perform public.fidelite_reconcilier(p_customer_id);
  return public.fidelite_expirer_client(p_customer_id);
end;
$$;

-- Crédit d'un lot. Un crédit débloqué rembourse d'abord la dette. Écrit le
-- grand livre si le crédit est débloqué (un bonus bloqué est inscrit à son
-- déblocage).
create or replace function public.fidelite_crediter(
  p_customer_id         uuid,
  p_source              text,
  p_amount_cents        integer,
  p_earned_at           timestamptz,
  p_expires_at          timestamptz,
  p_unlocked            boolean,
  p_order_ref           text,
  p_related_customer_id uuid,
  p_channel             text,
  p_tx_type             text,
  p_notes               text,
  p_staff_user_id       uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dette     integer;
  v_rembourse integer := 0;
  v_lot       integer;
  v_lot_id    uuid;
  v_solde     integer;
begin
  if p_amount_cents is null or p_amount_cents <= 0 then
    return jsonb_build_object('credited_cents', 0, 'debt_repaid_cents', 0, 'lot_id', null);
  end if;

  perform public.fidelite_preparer(p_customer_id);
  select loyalty_debt_cents into v_dette from public.loyalty_customers where id = p_customer_id;

  if p_unlocked then v_rembourse := least(p_amount_cents, v_dette); end if;
  v_lot := p_amount_cents - v_rembourse;

  if v_rembourse > 0 then
    update public.loyalty_customers set loyalty_debt_cents = loyalty_debt_cents - v_rembourse where id = p_customer_id;
  end if;

  if v_lot > 0 then
    insert into public.loyalty_lots(
      customer_id, source, amount_cents, remaining_cents, earned_at, expires_at, unlocked_at, order_ref, related_customer_id
    ) values (
      p_customer_id, p_source, v_lot, v_lot, p_earned_at, p_expires_at,
      case when p_unlocked then now() else null end, p_order_ref, p_related_customer_id
    ) returning id into v_lot_id;
  end if;

  v_solde := public.fidelite_maj_solde(p_customer_id);

  if p_unlocked then
    insert into public.loyalty_transactions(
      customer_id, type, amount_cents, balance_after_cents, channel, shopify_order_id, related_customer_id, staff_user_id, notes
    ) values (
      p_customer_id, p_tx_type, p_amount_cents, v_solde, p_channel, p_order_ref, p_related_customer_id, p_staff_user_id,
      p_notes || case when v_rembourse > 0 then format(' (dont %s c de dette remboursée)', v_rembourse) else '' end
    );
  end if;

  return jsonb_build_object('credited_cents', p_amount_cents, 'debt_repaid_cents', v_rembourse, 'lot_id', v_lot_id, 'balance_cents', v_solde);
end;
$$;

-- ------------------------------------------------------------
-- 4. Carte : création + bonus de bienvenue
--    p_started_at : début de l'ancienneté (par défaut maintenant ; pour la
--    reprise des membres actuels, la date du lancement ou leur date
--    d'inscription, selon la décision de l'utilisateur).
--    p_bonus_cents : 300 par défaut, 0 pour ne pas en donner (reprise).
-- ------------------------------------------------------------
create or replace function public.fidelite_creer_carte(
  p_customer_id  uuid,
  p_bonus_cents  integer     default 300,
  p_started_at   timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_client public.loyalty_customers%rowtype;
  v_carte  public.loyalty_cards%rowtype;
  v_creee  boolean := false;
begin
  if p_bonus_cents is null or p_bonus_cents < 0 then raise exception 'p_bonus_cents must be >= 0'; end if;
  select * into v_client from public.loyalty_customers where id = p_customer_id for update;
  if not found then raise exception 'loyalty_customer not found: %', p_customer_id; end if;
  if v_client.anonymized_at is not null then raise exception 'customer_anonymized: %', p_customer_id; end if;
  perform public.fidelite_preparer(p_customer_id);

  insert into public.loyalty_cards(customer_id, started_at) values (p_customer_id, coalesce(p_started_at, now()))
  on conflict (customer_id) do nothing
  returning * into v_carte;

  if v_carte.id is not null then
    v_creee := true;
    -- Un seul bonus par client, même si la carte est un jour recréée.
    -- Débloqué tout de suite si le client a déjà fait un achat payé.
    if not exists (select 1 from public.loyalty_lots where customer_id = p_customer_id and source = 'welcome_bonus') then
      perform public.fidelite_crediter(
        p_customer_id, 'welcome_bonus', p_bonus_cents, now(), public.fidelite_fin_de_validite(now()),
        v_client.has_first_purchase, null, null, 'online', 'welcome_bonus', 'Bonus de bienvenue', null
      );
    end if;
  else
    select * into v_carte from public.loyalty_cards where customer_id = p_customer_id;
  end if;

  return jsonb_build_object('created', v_creee, 'card_id', v_carte.id, 'card_number', v_carte.card_number);
end;
$$;

-- ------------------------------------------------------------
-- 5. Achat payé : cagnotte en %, 1er achat (bonus, parrainage)
--    p_eligible_cents : base de la cagnotte (projet de CGV 12.2), calculée
--    par l'appelant. p_rate_bp : taux du client au moment de l'achat.
--    Un achat à base nulle (payé en cagnotte et carte cadeau) n'est pas un
--    « 1er achat payé ».
-- ------------------------------------------------------------
create or replace function public.fidelite_crediter_achat(
  p_customer_id            uuid,
  p_order_ref              text,
  p_channel                text,
  p_eligible_cents         integer,
  p_rate_bp                integer,
  p_purchased_at           timestamptz default now(),
  p_referred_by_code_used  text        default null,
  p_staff_user_id          uuid        default null,
  p_referral_bonus_cents   integer     default 500
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_client     public.loyalty_customers%rowtype;
  v_parrain    public.loyalty_customers%rowtype;
  v_lien       public.referrals%rowtype;
  v_achat_id   uuid;
  v_gain       integer;
  v_fin        timestamptz;
  v_premier    boolean := false;
  v_bonus      integer := 0;
  v_parrainage integer := 0;
  v_parrain_id uuid := null;
  v_solde      integer;
begin
  if p_customer_id is null then raise exception 'p_customer_id is required'; end if;
  if p_order_ref is null or length(trim(p_order_ref)) = 0 then raise exception 'p_order_ref is required'; end if;
  if p_channel is null or p_channel not in ('online', 'in_store') then raise exception 'p_channel must be online or in_store'; end if;
  if p_eligible_cents is null or p_eligible_cents < 0 then raise exception 'p_eligible_cents must be >= 0'; end if;
  if p_rate_bp is null or p_rate_bp < 0 or p_rate_bp > 10000 then raise exception 'p_rate_bp must be between 0 and 10000'; end if;
  if p_purchased_at is null then raise exception 'p_purchased_at is required'; end if;
  if p_referral_bonus_cents is null or p_referral_bonus_cents < 0 then raise exception 'p_referral_bonus_cents must be >= 0'; end if;

  select * into v_client from public.loyalty_customers where id = p_customer_id for update;
  if not found then raise exception 'loyalty_customer not found: %', p_customer_id; end if;
  if v_client.anonymized_at is not null then raise exception 'customer_anonymized: %', p_customer_id; end if;
  perform public.fidelite_preparer(p_customer_id);

  v_gain := floor(p_eligible_cents::numeric * p_rate_bp / 10000)::integer;
  insert into public.loyalty_purchases(customer_id, order_ref, channel, eligible_cents, purchased_at, rate_bp, earned_cents)
  values (p_customer_id, p_order_ref, p_channel, p_eligible_cents, p_purchased_at, p_rate_bp, v_gain)
  on conflict (order_ref) do nothing
  returning id into v_achat_id;
  if v_achat_id is null then
    return jsonb_build_object('idempotent_skip', true, 'order_ref', p_order_ref, 'customer_id', p_customer_id);
  end if;

  -- Code parrain : lié avant le 1er achat payé seulement, jamais à soi-même.
  if v_client.referred_by_code is null and p_referred_by_code_used is not null and not v_client.has_first_purchase then
    if exists (select 1 from public.loyalty_customers where referral_code = p_referred_by_code_used and id <> p_customer_id) then
      update public.loyalty_customers set referred_by_code = p_referred_by_code_used where id = p_customer_id;
      v_client.referred_by_code := p_referred_by_code_used;
    end if;
  end if;

  v_fin := public.fidelite_fin_de_validite(p_purchased_at);
  perform public.fidelite_crediter(
    p_customer_id, 'purchase', v_gain, p_purchased_at, v_fin, true, p_order_ref, null, p_channel,
    'earn', 'Cagnotte sur achat', p_staff_user_id
  );

  if not v_client.has_first_purchase and p_eligible_cents > 0 then
    v_premier := true;
    update public.loyalty_customers
    set has_first_purchase = true, first_purchase_at = p_purchased_at, referral_commission_until = null
    where id = p_customer_id;

    -- Bonus de bienvenue débloqué par le 1er achat payé, valable comme un gain
    -- du jour de l'achat.
    select coalesce(sum(remaining_cents), 0)::integer into v_bonus
    from public.loyalty_lots where customer_id = p_customer_id and source = 'welcome_bonus' and unlocked_at is null;
    if v_bonus > 0 then
      update public.loyalty_lots
      set unlocked_at = now(), expires_at = greatest(expires_at, v_fin)
      where customer_id = p_customer_id and source = 'welcome_bonus' and unlocked_at is null;
      v_solde := public.fidelite_maj_solde(p_customer_id);
      insert into public.loyalty_transactions(customer_id, type, amount_cents, balance_after_cents, channel, shopify_order_id, staff_user_id, notes)
      values (p_customer_id, 'welcome_bonus', v_bonus, v_solde, p_channel, p_order_ref, p_staff_user_id, 'Bonus de bienvenue débloqué (1er achat)');
    end if;

    -- Parrainage : 5 € au parrain et au filleul, une seule fois.
    if v_client.referred_by_code is not null and p_referral_bonus_cents > 0 then
      select * into v_parrain from public.loyalty_customers where referral_code = v_client.referred_by_code;
      if found and v_parrain.id <> p_customer_id and v_parrain.anonymized_at is null then
        insert into public.referrals (parrain_customer_id, filleul_customer_id, code_used, status)
        values (v_parrain.id, p_customer_id, v_client.referred_by_code, 'active')
        on conflict (filleul_customer_id) do nothing;
        select * into v_lien from public.referrals where filleul_customer_id = p_customer_id;
        if found and v_lien.status = 'active' and v_lien.parrain_customer_id = v_parrain.id then
          perform public.fidelite_crediter(
            v_parrain.id, 'referral_bonus', p_referral_bonus_cents, p_purchased_at, v_fin, true,
            p_order_ref, p_customer_id, p_channel, 'referral_bonus', 'Parrainage : 1er achat de ton filleul', p_staff_user_id
          );
          perform public.fidelite_crediter(
            p_customer_id, 'referral_bonus', p_referral_bonus_cents, p_purchased_at, v_fin, true,
            p_order_ref, v_parrain.id, p_channel, 'referral_bonus', 'Parrainage : ton 1er achat', p_staff_user_id
          );
          v_parrainage := p_referral_bonus_cents;
          v_parrain_id := v_parrain.id;
        end if;
      end if;
    end if;
  end if;

  v_solde := public.fidelite_maj_solde(p_customer_id);
  return jsonb_build_object(
    'idempotent_skip', false,
    'order_ref', p_order_ref,
    'customer_id', p_customer_id,
    'earned_cents', v_gain,
    'rate_bp', p_rate_bp,
    'expires_at', v_fin,
    'is_first_purchase', v_premier,
    'welcome_bonus_unlocked_cents', v_bonus,
    'referral_bonus_cents', v_parrainage,
    'referrer_id', v_parrain_id,
    'balance_cents', v_solde,
    'debt_cents', (select loyalty_debt_cents from public.loyalty_customers where id = p_customer_id)
  );
end;
$$;

-- ------------------------------------------------------------
-- 6. Utilisation de la cagnotte sur une commande
--    Minimum 1 € et plafond de 50 % du ticket (si p_ticket_cents est donné).
--    Le non-cumul avec un code en % se contrôle avant l'appel (selon le choix
--    remise ou carte cadeau, point 3.3).
-- ------------------------------------------------------------
create or replace function public.fidelite_utiliser(
  p_customer_id   uuid,
  p_order_ref     text,
  p_amount_cents  integer,
  p_channel       text,
  p_ticket_cents  integer default null,
  p_staff_user_id uuid    default null,
  p_min_cents     integer default 100,
  p_cap_ratio     numeric default 0.5
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dispo integer;
  v_reste integer;
  v_lot   record;
  v_pris  integer;
  v_solde integer;
begin
  if p_customer_id is null then raise exception 'p_customer_id is required'; end if;
  if p_order_ref is null or length(trim(p_order_ref)) = 0 then raise exception 'p_order_ref is required'; end if;
  if p_channel is null or p_channel not in ('online', 'in_store') then raise exception 'p_channel must be online or in_store'; end if;
  if p_amount_cents is null or p_amount_cents <= 0 then raise exception 'p_amount_cents must be > 0'; end if;
  if p_ticket_cents is not null and p_ticket_cents < 0 then raise exception 'p_ticket_cents must be >= 0'; end if;

  perform public.fidelite_preparer(p_customer_id);

  if exists (select 1 from public.loyalty_order_spends where order_ref = p_order_ref) then
    return jsonb_build_object('idempotent_skip', true, 'order_ref', p_order_ref, 'customer_id', p_customer_id);
  end if;
  if p_amount_cents < p_min_cents then
    raise exception 'below_minimum: amount=% minimum=%', p_amount_cents, p_min_cents;
  end if;
  if p_ticket_cents is not null and p_amount_cents > floor(p_ticket_cents * p_cap_ratio) then
    raise exception 'above_cap: amount=% ticket=%', p_amount_cents, p_ticket_cents;
  end if;
  v_dispo := public.fidelite_solde_disponible(p_customer_id);
  if v_dispo < p_amount_cents then
    raise exception 'insufficient_balance: balance=% requested=%', v_dispo, p_amount_cents;
  end if;

  insert into public.loyalty_order_spends(order_ref, customer_id, channel, amount_cents)
  values (p_order_ref, p_customer_id, p_channel, p_amount_cents);

  v_reste := p_amount_cents;
  for v_lot in
    select id, remaining_cents from public.loyalty_lots
    where customer_id = p_customer_id and unlocked_at is not null and remaining_cents > 0 and expires_at > now()
    order by expires_at, earned_at, id
    for update
  loop
    exit when v_reste = 0;
    v_pris := least(v_reste, v_lot.remaining_cents);
    update public.loyalty_lots set remaining_cents = remaining_cents - v_pris where id = v_lot.id;
    insert into public.loyalty_lot_spends(lot_id, order_ref, amount_cents) values (v_lot.id, p_order_ref, v_pris);
    v_reste := v_reste - v_pris;
  end loop;

  v_solde := public.fidelite_maj_solde(p_customer_id);
  insert into public.loyalty_transactions(customer_id, type, amount_cents, balance_after_cents, channel, shopify_order_id, staff_user_id, notes)
  values (p_customer_id, 'spend', p_amount_cents, v_solde, p_channel, p_order_ref, p_staff_user_id, 'Utilisation de la cagnotte');

  return jsonb_build_object('idempotent_skip', false, 'order_ref', p_order_ref, 'spent_cents', p_amount_cents, 'balance_cents', v_solde);
end;
$$;

-- ------------------------------------------------------------
-- 7. Retour (remboursement, total ou partiel)
--    p_refunded_eligible_cents : part de la base remboursée par CE
--    remboursement. La cagnotte gagnée est retirée au prorata du cumul
--    remboursé (sans dérive d'arrondi ; un retour total retire tout).
--    p_spend_recredit_cents : cagnotte utilisée à recréditer, si l'appelant la
--    connaît (dépend du choix remise ou carte cadeau) ; sinon même prorata.
--    Commande inconnue : rien n'est enregistré, un nouvel essai reste possible.
-- ------------------------------------------------------------
create or replace function public.fidelite_retour(
  p_refund_ref              text,
  p_order_ref               text,
  p_refunded_eligible_cents integer,
  p_spend_recredit_cents    integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_client_id  uuid;
  v_achat      public.loyalty_purchases%rowtype;
  v_depense    public.loyalty_order_spends%rowtype;
  v_a_achat    boolean;
  v_a_depense  boolean;
  v_n          integer;
  v_rembourse  integer := 0;
  v_cible      integer;
  v_retire     integer := 0;
  v_dette      integer := 0;
  v_recredit   integer := 0;
  v_fin        timestamptz;
  v_solde      integer;
begin
  if p_refund_ref is null or length(trim(p_refund_ref)) = 0 then raise exception 'p_refund_ref is required'; end if;
  if p_order_ref is null or length(trim(p_order_ref)) = 0 then raise exception 'p_order_ref is required'; end if;
  if p_refunded_eligible_cents is null or p_refunded_eligible_cents < 0 then raise exception 'p_refunded_eligible_cents must be >= 0'; end if;
  if p_spend_recredit_cents is not null and p_spend_recredit_cents < 0 then raise exception 'p_spend_recredit_cents must be >= 0'; end if;

  select customer_id into v_client_id from public.loyalty_purchases where order_ref = p_order_ref;
  if v_client_id is null then
    select customer_id into v_client_id from public.loyalty_order_spends where order_ref = p_order_ref;
  end if;
  if v_client_id is null then
    return jsonb_build_object('idempotent_skip', false, 'refund_ref', p_refund_ref, 'reason', 'unknown_order');
  end if;

  -- Toujours le client d'abord, comme les autres fonctions (pas d'interblocage).
  perform public.fidelite_preparer(v_client_id);

  insert into public.loyalty_refunds_processed(refund_ref, order_ref) values (p_refund_ref, p_order_ref)
  on conflict (refund_ref) do nothing;
  get diagnostics v_n = row_count;
  if v_n = 0 then
    return jsonb_build_object('idempotent_skip', true, 'refund_ref', p_refund_ref);
  end if;

  select * into v_achat from public.loyalty_purchases where order_ref = p_order_ref for update;
  v_a_achat := found;
  select * into v_depense from public.loyalty_order_spends where order_ref = p_order_ref for update;
  v_a_depense := found;

  -- a. Cagnotte gagnée retirée : d'abord le lot de la commande, puis les
  --    autres, le reste en dette.
  if v_a_achat then
    v_rembourse := least(v_achat.eligible_cents, v_achat.refunded_cents + p_refunded_eligible_cents);
    if v_achat.eligible_cents > 0 then
      v_cible := floor(v_achat.earned_cents::numeric * v_rembourse / v_achat.eligible_cents)::integer;
      v_retire := greatest(0, v_cible - v_achat.earn_reversed_cents);
    end if;
    update public.loyalty_purchases
    set refunded_cents = v_rembourse, earn_reversed_cents = earn_reversed_cents + v_retire
    where id = v_achat.id;
    if v_retire > 0 then
      v_dette := public.fidelite_retirer_des_lots(v_client_id, v_retire, p_order_ref);
      if v_dette > 0 then
        update public.loyalty_customers set loyalty_debt_cents = loyalty_debt_cents + v_dette where id = v_client_id;
      end if;
      v_solde := public.fidelite_maj_solde(v_client_id);
      insert into public.loyalty_transactions(customer_id, type, amount_cents, balance_after_cents, channel, shopify_order_id, notes)
      values (v_client_id, 'earn_reversal', v_retire, v_solde, v_achat.channel, p_order_ref,
              'Retour : cagnotte gagnée retirée' || case when v_dette > 0 then format(' (dont %s c en dette)', v_dette) else '' end);
    end if;
  end if;

  -- b. Cagnotte utilisée recréditée. Elle garde la fin de validité du plus
  --    ancien lot utilisé, sauf si elle est passée : alors celle du jour.
  if v_a_depense then
    if p_spend_recredit_cents is not null then
      v_recredit := least(p_spend_recredit_cents, v_depense.amount_cents - v_depense.reversed_cents);
    elsif v_a_achat and v_achat.eligible_cents > 0 then
      v_cible := floor(v_depense.amount_cents::numeric * v_rembourse / v_achat.eligible_cents)::integer;
      v_recredit := greatest(0, v_cible - v_depense.reversed_cents);
    end if;
    if v_recredit > 0 then
      update public.loyalty_order_spends set reversed_cents = reversed_cents + v_recredit where order_ref = p_order_ref;
      select min(l.expires_at) into v_fin
      from public.loyalty_lot_spends s join public.loyalty_lots l on l.id = s.lot_id
      where s.order_ref = p_order_ref;
      if v_fin is null or v_fin <= now() then v_fin := public.fidelite_fin_de_validite(now()); end if;
      perform public.fidelite_crediter(
        v_client_id, 'spend_reversal', v_recredit, now(), v_fin, true, p_order_ref, null,
        v_depense.channel, 'spend_reversal', 'Retour : cagnotte utilisée recréditée', null
      );
    end if;
  end if;

  v_solde := public.fidelite_maj_solde(v_client_id);
  return jsonb_build_object(
    'idempotent_skip', false,
    'refund_ref', p_refund_ref,
    'order_ref', p_order_ref,
    'earn_reversed_cents', v_retire,
    'debt_added_cents', v_dette,
    'spend_recredited_cents', v_recredit,
    'balance_cents', v_solde,
    'debt_cents', (select loyalty_debt_cents from public.loyalty_customers where id = v_client_id)
  );
end;
$$;

-- ------------------------------------------------------------
-- 8. Expiration des lots (cron quotidien ; chaque opération le fait aussi
--    pour son client, le cron tient les soldes affichés à jour)
-- ------------------------------------------------------------
create or replace function public.fidelite_expirer()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id      uuid;
  v_expire  integer;
  v_clients integer := 0;
  v_total   integer := 0;
begin
  for v_id in
    select distinct customer_id from public.loyalty_lots
    where unlocked_at is not null and remaining_cents > 0 and expires_at <= now()
    order by customer_id
  loop
    v_expire := public.fidelite_preparer(v_id);
    if v_expire > 0 then
      v_clients := v_clients + 1;
      v_total := v_total + v_expire;
    end if;
  end loop;
  return jsonb_build_object('customers', v_clients, 'expired_cents', v_total);
end;
$$;

-- ------------------------------------------------------------
-- 9. Reprise de tous les soldes existants (une fois, au lancement)
-- ------------------------------------------------------------
create or replace function public.fidelite_reprise_soldes()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id      uuid;
  v_ecart   integer;
  v_n       integer := 0;
  v_total   integer := 0;
begin
  for v_id in
    select id from public.loyalty_customers where loyalty_balance_cents > 0 order by id
  loop
    perform 1 from public.loyalty_customers where id = v_id for update;
    v_ecart := public.fidelite_reconcilier(v_id);
    if v_ecart > 0 then
      v_n := v_n + 1;
      v_total := v_total + v_ecart;
    end if;
  end loop;
  return jsonb_build_object('customers', v_n, 'carried_over_cents', v_total);
end;
$$;

-- ------------------------------------------------------------
-- 10. Anonymisation : 3 ans sans achat (cron quotidien)
--     Dernière activité = la plus récente de : inscription, création de la
--     carte, 1er achat, dernier achat identifié, dernière utilisation ou
--     dernier gain de cagnotte. Un membre qui n'a jamais acheté est donc
--     anonymisé 3 ans après son inscription.
--     Effacés : téléphone (remplacé par un repère unique), e-mail, nom,
--     prénom, lien Shopify, consentement e-mail, appareils Wallet. Carte
--     bloquée, jetons Wallet changés. Les montants et le grand livre restent
--     (sans donnée personnelle). Par lots de p_limit clients.
-- ------------------------------------------------------------
create or replace function public.fidelite_anonymiser(
  p_years integer default 3,
  p_limit integer default 500
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id    uuid;
  v_n     integer := 0;
  v_seuil timestamptz;
begin
  if p_years is null or p_years < 1 then raise exception 'p_years must be >= 1'; end if;
  if p_limit is null or p_limit < 1 then raise exception 'p_limit must be >= 1'; end if;
  v_seuil := now() - make_interval(years => p_years);

  for v_id in
    select c.id
    from public.loyalty_customers c
    left join public.loyalty_cards k on k.customer_id = c.id
    where c.anonymized_at is null
      and greatest(
            c.created_at,
            c.first_purchase_at,
            k.created_at,
            (select max(p.purchased_at) from public.loyalty_purchases p where p.customer_id = c.id),
            (select max(t.created_at) from public.loyalty_transactions t
              where t.customer_id = c.id and t.type in ('spend', 'earn'))
          ) < v_seuil
    order by c.id
    limit p_limit
  loop
    perform 1 from public.loyalty_customers where id = v_id and anonymized_at is null for update;
    continue when not found;

    update public.loyalty_customers set
      phone = 'anonyme:' || id::text,
      email = null,
      shopify_customer_id = null,
      first_name = 'Anonyme',
      last_name = null,
      email_opt_in = false,
      anonymized_at = now()
    where id = v_id;

    delete from public.loyalty_wallet_registrations
    where card_id in (select id from public.loyalty_cards where customer_id = v_id);

    update public.loyalty_cards set
      status = 'blocked',
      apple_auth_token = replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
      google_object_id = null
    where customer_id = v_id;

    v_n := v_n + 1;
  end loop;
  return jsonb_build_object('customers', v_n);
end;
$$;

-- ------------------------------------------------------------
-- 11. Droits d'exécution
--     API (service_role) : fin_de_validite, solde_disponible, creer_carte,
--     crediter_achat, utiliser, retour, expirer, reprise_soldes, anonymiser.
--     Outils internes : appelés seulement par les fonctions ci-dessus
--     (security definer), personne d'autre ne peut les exécuter.
-- ------------------------------------------------------------
revoke execute on function public.fidelite_maj_solde(uuid) from public, anon, authenticated, service_role;
revoke execute on function public.fidelite_retirer_des_lots(uuid, integer, text) from public, anon, authenticated, service_role;
revoke execute on function public.fidelite_reconcilier(uuid) from public, anon, authenticated, service_role;
revoke execute on function public.fidelite_expirer_client(uuid) from public, anon, authenticated, service_role;
revoke execute on function public.fidelite_preparer(uuid) from public, anon, authenticated, service_role;
revoke execute on function public.fidelite_crediter(uuid, text, integer, timestamptz, timestamptz, boolean, text, uuid, text, text, text, uuid) from public, anon, authenticated, service_role;

revoke execute on function public.fidelite_fin_de_validite(timestamptz) from public, anon, authenticated;
revoke execute on function public.fidelite_solde_disponible(uuid) from public, anon, authenticated;
revoke execute on function public.fidelite_creer_carte(uuid, integer, timestamptz) from public, anon, authenticated;
revoke execute on function public.fidelite_crediter_achat(uuid, text, text, integer, integer, timestamptz, text, uuid, integer) from public, anon, authenticated;
revoke execute on function public.fidelite_utiliser(uuid, text, integer, text, integer, uuid, integer, numeric) from public, anon, authenticated;
revoke execute on function public.fidelite_retour(text, text, integer, integer) from public, anon, authenticated;
revoke execute on function public.fidelite_expirer() from public, anon, authenticated;
revoke execute on function public.fidelite_reprise_soldes() from public, anon, authenticated;
revoke execute on function public.fidelite_anonymiser(integer, integer) from public, anon, authenticated;

grant execute on function public.fidelite_fin_de_validite(timestamptz) to service_role;
grant execute on function public.fidelite_solde_disponible(uuid) to service_role;
grant execute on function public.fidelite_creer_carte(uuid, integer, timestamptz) to service_role;
grant execute on function public.fidelite_crediter_achat(uuid, text, text, integer, integer, timestamptz, text, uuid, integer) to service_role;
grant execute on function public.fidelite_utiliser(uuid, text, integer, text, integer, uuid, integer, numeric) to service_role;
grant execute on function public.fidelite_retour(text, text, integer, integer) to service_role;
grant execute on function public.fidelite_expirer() to service_role;
grant execute on function public.fidelite_reprise_soldes() to service_role;
grant execute on function public.fidelite_anonymiser(integer, integer) to service_role;

-- >>> 00021_loyalty_referral_bs_2026_12_14.sql
-- ============================================================
-- 00021 : parrainage, ancien code BS- (décision du 14/12/2026)
--
-- Jusqu'au 31/03/2027, un filleul qui utilise l'ancien code BS- de son
-- parrain a la remise Shopify de l'époque (10 € dès 60 €). Il ne touche donc
-- pas en plus les 5 € de parrainage du nouveau moteur ; le parrain touche ses
-- 5 €. Après le 31/03/2027, les codes BS- n'existent plus comme remise
-- (date de fin posée au lancement) et le filleul touche ses 5 €.
--
-- fidelite_crediter_achat reçoit les codes de réduction appliqués à la
-- commande (p_discount_codes) : si le code du parrain y figure, le filleul a
-- eu la remise. Rien d'autre ne change par rapport à 00020.
--
-- Additive : 00020 n'est appliquée nulle part (fonction remplacée, même nom,
-- un paramètre de plus à la fin, avec une valeur par défaut).
-- ============================================================

drop function if exists public.fidelite_crediter_achat(uuid, text, text, integer, integer, timestamptz, text, uuid, integer);

-- ------------------------------------------------------------
-- Achat payé : cagnotte en %, 1er achat (bonus, parrainage)
--    p_eligible_cents : base de la cagnotte (projet de CGV 12.2), calculée
--    par l'appelant (src/lib/fidelite/base-commande.ts). p_rate_bp : taux du
--    client au moment de l'achat. Un achat à base nulle (payé en cagnotte et
--    carte cadeau) n'est pas un « 1er achat payé ».
--    p_discount_codes : codes de réduction appliqués à la commande.
-- ------------------------------------------------------------
create function public.fidelite_crediter_achat(
  p_customer_id            uuid,
  p_order_ref              text,
  p_channel                text,
  p_eligible_cents         integer,
  p_rate_bp                integer,
  p_purchased_at           timestamptz default now(),
  p_referred_by_code_used  text        default null,
  p_staff_user_id          uuid        default null,
  p_referral_bonus_cents   integer     default 500,
  p_discount_codes         text[]      default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_client     public.loyalty_customers%rowtype;
  v_parrain    public.loyalty_customers%rowtype;
  v_lien       public.referrals%rowtype;
  v_achat_id   uuid;
  v_gain       integer;
  v_fin        timestamptz;
  v_premier    boolean := false;
  v_bonus      integer := 0;
  v_parrainage integer := 0;
  v_filleul    integer := 0;
  v_remise_bs  boolean := false;
  v_parrain_id uuid := null;
  v_solde      integer;
begin
  if p_customer_id is null then raise exception 'p_customer_id is required'; end if;
  if p_order_ref is null or length(trim(p_order_ref)) = 0 then raise exception 'p_order_ref is required'; end if;
  if p_channel is null or p_channel not in ('online', 'in_store') then raise exception 'p_channel must be online or in_store'; end if;
  if p_eligible_cents is null or p_eligible_cents < 0 then raise exception 'p_eligible_cents must be >= 0'; end if;
  if p_rate_bp is null or p_rate_bp < 0 or p_rate_bp > 10000 then raise exception 'p_rate_bp must be between 0 and 10000'; end if;
  if p_purchased_at is null then raise exception 'p_purchased_at is required'; end if;
  if p_referral_bonus_cents is null or p_referral_bonus_cents < 0 then raise exception 'p_referral_bonus_cents must be >= 0'; end if;

  select * into v_client from public.loyalty_customers where id = p_customer_id for update;
  if not found then raise exception 'loyalty_customer not found: %', p_customer_id; end if;
  if v_client.anonymized_at is not null then raise exception 'customer_anonymized: %', p_customer_id; end if;
  perform public.fidelite_preparer(p_customer_id);

  v_gain := floor(p_eligible_cents::numeric * p_rate_bp / 10000)::integer;
  insert into public.loyalty_purchases(customer_id, order_ref, channel, eligible_cents, purchased_at, rate_bp, earned_cents)
  values (p_customer_id, p_order_ref, p_channel, p_eligible_cents, p_purchased_at, p_rate_bp, v_gain)
  on conflict (order_ref) do nothing
  returning id into v_achat_id;
  if v_achat_id is null then
    return jsonb_build_object('idempotent_skip', true, 'order_ref', p_order_ref, 'customer_id', p_customer_id);
  end if;

  -- Code parrain : lié avant le 1er achat payé seulement, jamais à soi-même.
  if v_client.referred_by_code is null and p_referred_by_code_used is not null and not v_client.has_first_purchase then
    if exists (select 1 from public.loyalty_customers where referral_code = p_referred_by_code_used and id <> p_customer_id) then
      update public.loyalty_customers set referred_by_code = p_referred_by_code_used where id = p_customer_id;
      v_client.referred_by_code := p_referred_by_code_used;
    end if;
  end if;

  v_fin := public.fidelite_fin_de_validite(p_purchased_at);
  perform public.fidelite_crediter(
    p_customer_id, 'purchase', v_gain, p_purchased_at, v_fin, true, p_order_ref, null, p_channel,
    'earn', 'Cagnotte sur achat', p_staff_user_id
  );

  if not v_client.has_first_purchase and p_eligible_cents > 0 then
    v_premier := true;
    update public.loyalty_customers
    set has_first_purchase = true, first_purchase_at = p_purchased_at, referral_commission_until = null
    where id = p_customer_id;

    -- Bonus de bienvenue débloqué par le 1er achat payé, valable comme un gain
    -- du jour de l'achat.
    select coalesce(sum(remaining_cents), 0)::integer into v_bonus
    from public.loyalty_lots where customer_id = p_customer_id and source = 'welcome_bonus' and unlocked_at is null;
    if v_bonus > 0 then
      update public.loyalty_lots
      set unlocked_at = now(), expires_at = greatest(expires_at, v_fin)
      where customer_id = p_customer_id and source = 'welcome_bonus' and unlocked_at is null;
      v_solde := public.fidelite_maj_solde(p_customer_id);
      insert into public.loyalty_transactions(customer_id, type, amount_cents, balance_after_cents, channel, shopify_order_id, staff_user_id, notes)
      values (p_customer_id, 'welcome_bonus', v_bonus, v_solde, p_channel, p_order_ref, p_staff_user_id, 'Bonus de bienvenue débloqué (1er achat)');
    end if;

    -- Parrainage : 5 € au parrain et au filleul, une seule fois. Le filleul
    -- qui a eu la remise de l'ancien code BS- sur cette commande (code du
    -- parrain parmi les codes appliqués) ne touche pas ses 5 € ; le parrain,
    -- si (décision du 14/12).
    v_remise_bs := v_client.referred_by_code is not null and p_discount_codes is not null and exists (
      select 1 from unnest(p_discount_codes) c where upper(trim(c)) = upper(trim(v_client.referred_by_code))
    );
    if v_client.referred_by_code is not null and p_referral_bonus_cents > 0 then
      select * into v_parrain from public.loyalty_customers where referral_code = v_client.referred_by_code;
      if found and v_parrain.id <> p_customer_id and v_parrain.anonymized_at is null then
        insert into public.referrals (parrain_customer_id, filleul_customer_id, code_used, status)
        values (v_parrain.id, p_customer_id, v_client.referred_by_code, 'active')
        on conflict (filleul_customer_id) do nothing;
        select * into v_lien from public.referrals where filleul_customer_id = p_customer_id;
        if found and v_lien.status = 'active' and v_lien.parrain_customer_id = v_parrain.id then
          perform public.fidelite_crediter(
            v_parrain.id, 'referral_bonus', p_referral_bonus_cents, p_purchased_at, v_fin, true,
            p_order_ref, p_customer_id, p_channel, 'referral_bonus', 'Parrainage : 1er achat de ton filleul', p_staff_user_id
          );
          if not v_remise_bs then
            perform public.fidelite_crediter(
              p_customer_id, 'referral_bonus', p_referral_bonus_cents, p_purchased_at, v_fin, true,
              p_order_ref, v_parrain.id, p_channel, 'referral_bonus', 'Parrainage : ton 1er achat', p_staff_user_id
            );
            v_filleul := p_referral_bonus_cents;
          end if;
          v_parrainage := p_referral_bonus_cents;
          v_parrain_id := v_parrain.id;
        end if;
      end if;
    end if;
  end if;

  v_solde := public.fidelite_maj_solde(p_customer_id);
  return jsonb_build_object(
    'idempotent_skip', false,
    'order_ref', p_order_ref,
    'customer_id', p_customer_id,
    'earned_cents', v_gain,
    'rate_bp', p_rate_bp,
    'expires_at', v_fin,
    'is_first_purchase', v_premier,
    'welcome_bonus_unlocked_cents', v_bonus,
    'referral_bonus_cents', v_parrainage,
    'referee_bonus_cents', v_filleul,
    'referee_had_bs_discount', v_remise_bs,
    'referrer_id', v_parrain_id,
    'balance_cents', v_solde,
    'debt_cents', (select loyalty_debt_cents from public.loyalty_customers where id = p_customer_id)
  );
end;
$$;

revoke execute on function public.fidelite_crediter_achat(uuid, text, text, integer, integer, timestamptz, text, uuid, integer, text[]) from public, anon, authenticated;
grant execute on function public.fidelite_crediter_achat(uuid, text, text, integer, integer, timestamptz, text, uuid, integer, text[]) to service_role;

-- >>> 00022_loyalty_order_outcomes_2026_12_14.sql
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

-- >>> 00023_loyalty_refund_cumul_2026_12_14.sql
-- ============================================================
-- 00023 : retours du moteur de cagnotte par part cumulée
-- (carte de fidélité, 14/12/2026).
--
-- Ajoute fidelite_retour_cumul, appelée par le webhook des commandes mises à
-- jour ou annulées une fois le moteur actif (src/lib/fidelite/retours-commande.ts).
--
-- Règle (Digital, 14/12) :
--   * remboursement partiel : au prorata de la base des lignes remboursées,
--     avec la dette si la cagnotte gagnée a déjà été utilisée ;
--   * annulation d'une commande payée : tout est retiré (part = 1) ;
--   * commande annulée avant paiement : rien n'a été crédité, donc rien
--     n'est débité (commande inconnue du moteur, rien n'est écrit) ;
--   * un webhook rejoué ne débite pas deux fois : idempotence par l'id du
--     remboursement (loyalty_refunds_processed, 00020).
--
-- Pourquoi une part cumulée plutôt qu'un montant : Shopify peut livrer deux
-- webhooks de la même commande en même temps. Un montant calculé par le site
-- à partir d'un état lu avant le verrou pourrait compter deux fois le même
-- remboursement si deux remboursements sont traités en parallèle. Ici, le
-- site donne la part des produits remboursée depuis le début de la commande
-- (tous les remboursements jusqu'à celui-ci compris) ; la fonction calcule,
-- sous le verrou du client, ce qui reste à retirer (cible moins déjà retiré).
-- Rejoué, livré en double ou dans le désordre, un remboursement ne retire
-- jamais plus que la part cumulée.
--
-- Part remboursée = p_refunded_products_cents / p_order_products_cents,
-- bornée à 1. Les deux montants sont des produits après remises, hors cartes
-- cadeaux, lus comme la base (src/lib/fidelite/base-commande.ts).
--   * base retirée : arrondi(base de la cagnotte × part) moins ce qui a déjà
--     été retiré ; fidelite_retour en déduit la cagnotte gagnée à retirer ;
--   * cagnotte utilisée recréditée : arrondi(montant utilisé × part) moins ce
--     qui a déjà été rendu, quelle que soit la base (une commande à base
--     nulle, payée en carte cadeau, rend quand même la cagnotte utilisée).
--
-- Additive : une fonction nouvelle, rien de modifié. Le travail reste fait
-- par fidelite_retour (00020), appelée avec les montants calculés ici.
-- ============================================================

create or replace function public.fidelite_retour_cumul(
  p_refund_ref              text,
  p_order_ref               text,
  p_refunded_products_cents integer,
  p_order_products_cents    integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_client_id uuid;
  v_achat     public.loyalty_purchases%rowtype;
  v_depense   public.loyalty_order_spends%rowtype;
  v_rembourse integer;
  v_base      integer := 0;
  v_recredit  integer := 0;
begin
  if p_refund_ref is null or length(trim(p_refund_ref)) = 0 then raise exception 'p_refund_ref is required'; end if;
  if p_order_ref is null or length(trim(p_order_ref)) = 0 then raise exception 'p_order_ref is required'; end if;
  if p_refunded_products_cents is null or p_refunded_products_cents < 0 then
    raise exception 'p_refunded_products_cents must be >= 0';
  end if;
  if p_order_products_cents is null or p_order_products_cents < 0 then
    raise exception 'p_order_products_cents must be >= 0';
  end if;

  select customer_id into v_client_id from public.loyalty_purchases where order_ref = p_order_ref;
  if v_client_id is null then
    select customer_id into v_client_id from public.loyalty_order_spends where order_ref = p_order_ref;
  end if;
  if v_client_id is null then
    return jsonb_build_object('idempotent_skip', false, 'refund_ref', p_refund_ref, 'reason', 'unknown_order');
  end if;

  -- Client d'abord (même ordre de verrous que les autres fonctions), puis
  -- l'achat et l'utilisation, relus une fois le verrou pris.
  perform public.fidelite_preparer(v_client_id);

  if exists (select 1 from public.loyalty_refunds_processed where refund_ref = p_refund_ref) then
    return jsonb_build_object('idempotent_skip', true, 'refund_ref', p_refund_ref);
  end if;

  v_rembourse := least(p_refunded_products_cents, p_order_products_cents);

  select * into v_achat from public.loyalty_purchases where order_ref = p_order_ref for update;
  if found and p_order_products_cents > 0 then
    v_base := greatest(0,
      round(v_achat.eligible_cents::numeric * v_rembourse / p_order_products_cents)::integer
      - v_achat.refunded_cents);
  end if;

  select * into v_depense from public.loyalty_order_spends where order_ref = p_order_ref for update;
  if found and p_order_products_cents > 0 then
    v_recredit := greatest(0,
      round(v_depense.amount_cents::numeric * v_rembourse / p_order_products_cents)::integer
      - v_depense.reversed_cents);
  end if;

  return public.fidelite_retour(p_refund_ref, p_order_ref, v_base, v_recredit)
    || jsonb_build_object('refunded_eligible_cents', v_base);
end;
$$;

revoke execute on function public.fidelite_retour_cumul(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.fidelite_retour_cumul(text, text, integer, integer) to service_role;

-- >>> 00024_loyalty_reprise_cartes_2026_12_14.sql
-- ============================================================
-- 00024 : reprise des membres actuels au lancement de la carte
-- (14/12/2026).
--
-- Remplace fidelite_reprise_soldes() de 00020 (jamais appliquée en
-- production, appelée par personne) par une version qui donne une carte à
-- chaque membre actuel.
--
-- Pourquoi (Digital, 14/12) : le nouveau moteur ne crédite que les clients
-- qui ont une carte, et il n'y a pas d'inscription automatique à la nouvelle
-- carte. Si la reprise ne faisait que reporter les soldes, un habitué déjà
-- inscrit tomberait en « no_card » après la bascule et ne gagnerait plus rien.
--
-- Pour chaque membre non anonymisé, dans l'ordre des id :
--   1. son solde de l'ancien moteur devient un lot « carryover » (fin de
--      validité du moment : 31/12/2027 au lancement), dette déduite ;
--   2. sa carte est créée (fidelite_creer_carte, sans effet si elle existe) ;
--   3. bonus de bienvenue de p_bonus_cents : débloqué tout de suite si le
--      membre a déjà fait un achat payé, bloqué jusqu'à son 1er achat sinon.
--      Un seul bonus par membre (index unique de 00020).
--
-- Paramètres obligatoires, sans valeur par défaut : ce sont des décisions de
-- l'utilisateur (point 7 de la fiche), à donner au moment du lancement.
--   * p_bonus_cents : 300 si le bonus de 3 € est validé pour les membres
--     actuels, 0 sinon ;
--   * p_anciennete : 'inscription' (l'ancienneté, qui fixe le taux de 3, 4
--     ou 5 %, part de la date d'inscription du membre) ou 'lancement' (elle
--     part du jour de la reprise).
--
-- Rejouable : une 2e exécution ne crée ni carte, ni bonus, ni lot.
-- Une seule transaction pour tous les membres.
-- ============================================================

drop function if exists public.fidelite_reprise_soldes();

create function public.fidelite_reprise_soldes(
  p_bonus_cents integer,
  p_anciennete  text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_client     public.loyalty_customers%rowtype;
  v_carte      jsonb;
  v_ecart      integer;
  v_avait_bonus boolean;
  v_membres    integer := 0;
  v_cartes     integer := 0;
  v_repris_n   integer := 0;
  v_repris     integer := 0;
  v_bonus_n    integer := 0;
begin
  if p_bonus_cents is null or p_bonus_cents < 0 then raise exception 'p_bonus_cents must be >= 0'; end if;
  if p_anciennete is null or p_anciennete not in ('inscription', 'lancement') then
    raise exception 'p_anciennete must be inscription or lancement';
  end if;

  for v_client in
    select * from public.loyalty_customers where anonymized_at is null order by id
  loop
    perform 1 from public.loyalty_customers where id = v_client.id for update;

    v_ecart := public.fidelite_reconcilier(v_client.id);
    if v_ecart > 0 then
      v_repris_n := v_repris_n + 1;
      v_repris := v_repris + v_ecart;
    end if;

    v_avait_bonus := exists (
      select 1 from public.loyalty_lots where customer_id = v_client.id and source = 'welcome_bonus'
    );
    v_carte := public.fidelite_creer_carte(
      v_client.id,
      p_bonus_cents,
      case p_anciennete when 'inscription' then v_client.created_at else now() end
    );

    v_membres := v_membres + 1;
    if (v_carte->>'created')::boolean then
      v_cartes := v_cartes + 1;
    end if;
    if not v_avait_bonus and exists (
      select 1 from public.loyalty_lots where customer_id = v_client.id and source = 'welcome_bonus'
    ) then
      v_bonus_n := v_bonus_n + 1;
    end if;
  end loop;

  return jsonb_build_object(
    'members', v_membres,
    'cards_created', v_cartes,
    'carried_over_customers', v_repris_n,
    'carried_over_cents', v_repris,
    'welcome_bonus_given', v_bonus_n
  );
end;
$$;

revoke execute on function public.fidelite_reprise_soldes(integer, text) from public, anon, authenticated;
grant execute on function public.fidelite_reprise_soldes(integer, text) to service_role;

-- >>> 00025_cagnotte_regle_2026_12_22.sql
-- ============================================================
-- 00025 : cagnotte, règle du 22/12/2026 (décisions de l'utilisateur et de Gestion)
--
-- Ajoutée aux migrations 00019 à 00024, dont aucune n'est encore appliquée.
-- L'ancien moteur du site n'est pas touché.
--   * bons communs de 5, 10 et 20 € : Shopify a déjà fait la remise quand la
--     commande arrive, le débit n'est donc jamais refusé (le manque devient
--     une dette) : fidelite_utiliser_bon ;
--   * ancien solde : sans fin de validité, dépensé en dernier ;
--   * bonus de 3 € au 1er achat payé avec le numéro (plus à la création) ;
--   * parrainage : 5 € chacun au 1er achat du filleul dès 60 €, à la place des 3 € ;
--   * filleuls rattachés avant l'ouverture : leur parrain garde ses 5 % ;
--   * remboursement : le bon revient dans les lots d'où il venait ; les bonus
--     d'un achat remboursé en entier sont repris ;
--   * accord du client daté ; relevé sans donnée personnelle pour l'équipe.
-- ============================================================

create table if not exists public.fidelite_etat (
  cle text primary key,
  le timestamptz not null default now()
);
create table if not exists public.fidelite_releves (
  jour date primary key,
  contenu jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.fidelite_etat enable row level security;
alter table public.fidelite_releves enable row level security;
revoke all on public.fidelite_etat, public.fidelite_releves from anon, authenticated;
grant select, insert, update, delete on public.fidelite_etat to service_role;
grant select, insert, update, delete on public.fidelite_releves to service_role;

alter table public.loyalty_customers
  add column if not exists parrain_a_vie boolean not null default false,
  add column if not exists accord_le timestamptz,
  add column if not exists accord_canal text check (accord_canal in ('site', 'boutique')),
  add column if not exists bon_max_cents integer not null default 0;
comment on column public.loyalty_customers.parrain_a_vie is 'Filleul rattaché avant l''ouverture du 22/12/2026 : son parrain garde 5 % de ses achats.';
comment on column public.loyalty_customers.accord_le is 'Accord du client pour l''enregistrement de ses achats (case cochée, ou numéro donné en caisse).';
comment on column public.loyalty_customers.bon_max_cents is 'Plus grand bon annoncé à Shopify par les étiquettes cagnotte-5, -10, -20.';

alter table public.loyalty_lots add column if not exists reversed_cents integer not null default 0 check (reversed_cents >= 0);
alter table public.loyalty_lot_spends add column if not exists reversed_cents integer not null default 0 check (reversed_cents >= 0);
alter table public.loyalty_lots drop constraint if exists loyalty_lots_source_check;
alter table public.loyalty_lots add constraint loyalty_lots_source_check check (source in (
  'purchase', 'welcome_bonus', 'referral_bonus', 'commission', 'carryover', 'spend_reversal', 'adjustment'
));

-- Ancien solde : sans fin de validité ('infinity' passe après tous les autres
-- lots dans l'ordre d'utilisation).
create or replace function public.fidelite_reconcilier(p_customer_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cache     integer;
  v_dette     integer;
  v_lots      integer;
  v_ecart     integer;
  v_rembourse integer;
begin
  select loyalty_balance_cents, loyalty_debt_cents into v_cache, v_dette
  from public.loyalty_customers where id = p_customer_id;
  select coalesce(sum(remaining_cents), 0)::integer into v_lots
  from public.loyalty_lots where customer_id = p_customer_id and unlocked_at is not null and remaining_cents > 0;
  v_ecart := coalesce(v_cache, 0) - v_lots;

  if v_ecart > 0 then
    v_rembourse := least(v_ecart, coalesce(v_dette, 0));
    if v_rembourse > 0 then
      update public.loyalty_customers set loyalty_debt_cents = loyalty_debt_cents - v_rembourse where id = p_customer_id;
    end if;
    if v_ecart - v_rembourse > 0 then
      insert into public.loyalty_lots(customer_id, source, amount_cents, remaining_cents, earned_at, expires_at, unlocked_at)
      values (p_customer_id, 'carryover', v_ecart - v_rembourse, v_ecart - v_rembourse, now(), 'infinity', now());
    end if;
  elsif v_ecart < 0 then
    perform public.fidelite_retirer_des_lots(p_customer_id, -v_ecart, null);
  end if;
  return v_ecart;
end;
$$;

-- Bon utilisé sur une commande déjà payée. Ne refuse jamais : ce que le solde
-- ne couvre pas devient une dette, déduite des gains suivants.
create or replace function public.fidelite_utiliser_bon(
  p_customer_id  uuid,
  p_order_ref    text,
  p_amount_cents integer,
  p_channel      text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reste integer;
  v_lot   record;
  v_pris  integer;
  v_solde integer;
begin
  if p_customer_id is null then raise exception 'p_customer_id is required'; end if;
  if p_order_ref is null or length(trim(p_order_ref)) = 0 then raise exception 'p_order_ref is required'; end if;
  if p_channel is null or p_channel not in ('online', 'in_store') then raise exception 'p_channel must be online or in_store'; end if;
  if p_amount_cents is null or p_amount_cents <= 0 then raise exception 'p_amount_cents must be > 0'; end if;

  perform public.fidelite_preparer(p_customer_id);
  if exists (select 1 from public.loyalty_order_spends where order_ref = p_order_ref) then
    return jsonb_build_object('idempotent_skip', true, 'order_ref', p_order_ref);
  end if;
  insert into public.loyalty_order_spends(order_ref, customer_id, channel, amount_cents)
  values (p_order_ref, p_customer_id, p_channel, p_amount_cents);

  v_reste := p_amount_cents;
  for v_lot in
    select id, remaining_cents from public.loyalty_lots
    where customer_id = p_customer_id and unlocked_at is not null and remaining_cents > 0 and expires_at > now()
    order by expires_at, earned_at, id
    for update
  loop
    exit when v_reste = 0;
    v_pris := least(v_reste, v_lot.remaining_cents);
    update public.loyalty_lots set remaining_cents = remaining_cents - v_pris where id = v_lot.id;
    insert into public.loyalty_lot_spends(lot_id, order_ref, amount_cents) values (v_lot.id, p_order_ref, v_pris);
    v_reste := v_reste - v_pris;
  end loop;
  if v_reste > 0 then
    update public.loyalty_customers set loyalty_debt_cents = loyalty_debt_cents + v_reste where id = p_customer_id;
  end if;

  v_solde := public.fidelite_maj_solde(p_customer_id);
  insert into public.loyalty_transactions(customer_id, type, amount_cents, balance_after_cents, channel, shopify_order_id, notes)
  values (p_customer_id, 'spend', p_amount_cents, v_solde, p_channel, p_order_ref,
          'Bon de cagnotte' || case when v_reste > 0 then format(' (dont %s c en dette)', v_reste) else '' end);
  return jsonb_build_object('idempotent_skip', false, 'order_ref', p_order_ref, 'spent_cents', p_amount_cents,
                            'debt_added_cents', v_reste, 'balance_cents', v_solde);
end;
$$;

-- Reprend une partie d'un lot à son propriétaire : ce lot, puis les autres, le reste en dette.
create or replace function public.fidelite_reprendre_lot(p_lot_id uuid, p_amount_cents integer, p_tx_type text, p_notes text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lot   public.loyalty_lots%rowtype;
  v_pris  integer;
  v_dette integer;
  v_solde integer;
begin
  if coalesce(p_amount_cents, 0) <= 0 then return 0; end if;
  select customer_id into v_lot.customer_id from public.loyalty_lots where id = p_lot_id;
  perform public.fidelite_preparer(v_lot.customer_id);
  select * into v_lot from public.loyalty_lots where id = p_lot_id for update;
  v_pris := least(p_amount_cents, v_lot.remaining_cents);
  update public.loyalty_lots
  set remaining_cents = remaining_cents - v_pris, reversed_cents = reversed_cents + p_amount_cents where id = p_lot_id;
  v_dette := public.fidelite_retirer_des_lots(v_lot.customer_id, p_amount_cents - v_pris, null);
  if v_dette > 0 then
    update public.loyalty_customers set loyalty_debt_cents = loyalty_debt_cents + v_dette where id = v_lot.customer_id;
  end if;
  v_solde := public.fidelite_maj_solde(v_lot.customer_id);
  insert into public.loyalty_transactions(customer_id, type, amount_cents, balance_after_cents, channel, shopify_order_id, related_customer_id, notes)
  values (v_lot.customer_id, p_tx_type, p_amount_cents, v_solde, 'online', v_lot.order_ref, v_lot.related_customer_id, p_notes);
  return p_amount_cents;
end;
$$;

-- ------------------------------------------------------------
-- Achat payé
-- ------------------------------------------------------------
drop function if exists public.fidelite_crediter_achat(uuid, text, text, integer, integer, timestamptz, text, uuid, integer, text[]);

create or replace function public.fidelite_crediter_achat(
  p_customer_id            uuid,
  p_order_ref              text,
  p_channel                text,
  p_eligible_cents         integer,
  p_rate_bp                integer,
  p_purchased_at           timestamptz default now(),
  p_referred_by_code_used  text        default null,
  p_staff_user_id          uuid        default null,
  p_referral_bonus_cents   integer     default 500,
  p_discount_codes         text[]      default null,
  p_welcome_cents          integer     default 300,
  p_referral_min_cents     integer     default 6000,
  p_commission_bp          integer     default 500
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_client     public.loyalty_customers%rowtype;
  v_parrain    public.loyalty_customers%rowtype;
  v_lien       public.referrals%rowtype;
  v_achat_id   uuid;
  v_gain       integer;
  v_fin        timestamptz;
  v_premier    boolean := false;
  v_bonus      integer := 0;
  v_parrainage integer := 0;
  v_filleul    integer := 0;
  v_commission integer := 0;
  v_remise_bs  boolean := false;
  v_solde      integer;
begin
  if p_customer_id is null then raise exception 'p_customer_id is required'; end if;
  if p_order_ref is null or length(trim(p_order_ref)) = 0 then raise exception 'p_order_ref is required'; end if;
  if p_channel is null or p_channel not in ('online', 'in_store') then raise exception 'p_channel must be online or in_store'; end if;
  if p_eligible_cents is null or p_eligible_cents < 0 then raise exception 'p_eligible_cents must be >= 0'; end if;
  if p_rate_bp is null or p_rate_bp < 0 or p_rate_bp > 10000 then raise exception 'p_rate_bp must be between 0 and 10000'; end if;
  if p_purchased_at is null then raise exception 'p_purchased_at is required'; end if;
  if least(p_referral_bonus_cents, p_welcome_cents, p_referral_min_cents, p_commission_bp) is null
     or least(p_referral_bonus_cents, p_welcome_cents, p_referral_min_cents, p_commission_bp) < 0 then
    raise exception 'p_referral_bonus_cents, p_welcome_cents, p_referral_min_cents and p_commission_bp must be >= 0';
  end if;

  select * into v_client from public.loyalty_customers where id = p_customer_id for update;
  if not found then raise exception 'loyalty_customer not found: %', p_customer_id; end if;
  if v_client.anonymized_at is not null then raise exception 'customer_anonymized: %', p_customer_id; end if;
  perform public.fidelite_preparer(p_customer_id);

  -- 1er achat compté par ce programme (un ancien membre y a droit aussi).
  v_premier := p_eligible_cents > 0
    and not exists (select 1 from public.loyalty_purchases where customer_id = p_customer_id and eligible_cents > 0);

  v_gain := floor(p_eligible_cents::numeric * p_rate_bp / 10000)::integer;
  insert into public.loyalty_purchases(customer_id, order_ref, channel, eligible_cents, purchased_at, rate_bp, earned_cents)
  values (p_customer_id, p_order_ref, p_channel, p_eligible_cents, p_purchased_at, p_rate_bp, v_gain)
  on conflict (order_ref) do nothing
  returning id into v_achat_id;
  if v_achat_id is null then
    return jsonb_build_object('idempotent_skip', true, 'order_ref', p_order_ref, 'customer_id', p_customer_id);
  end if;

  v_fin := public.fidelite_fin_de_validite(p_purchased_at);
  perform public.fidelite_crediter(
    p_customer_id, 'purchase', v_gain, p_purchased_at, v_fin, true, p_order_ref, null, p_channel,
    'earn', 'Cagnotte sur achat', p_staff_user_id
  );

  -- Code parrain : seulement un nouvel adhérent, au 1er achat, jamais soi-même.
  if v_premier and v_client.referred_by_code is null and not v_client.has_first_purchase and p_referred_by_code_used is not null
     and exists (select 1 from public.loyalty_customers where referral_code = p_referred_by_code_used and id <> p_customer_id) then
    update public.loyalty_customers set referred_by_code = p_referred_by_code_used where id = p_customer_id;
    v_client.referred_by_code := p_referred_by_code_used;
  end if;
  if v_client.referred_by_code is not null then
    select * into v_parrain from public.loyalty_customers
    where referral_code = v_client.referred_by_code and id <> p_customer_id and anonymized_at is null;
  end if;

  if v_premier then
    v_remise_bs := v_client.referred_by_code is not null and p_discount_codes is not null and exists (
      select 1 from unnest(p_discount_codes) c where upper(trim(c)) = upper(trim(v_client.referred_by_code))
    );

    -- Parrainage : 5 € chacun dès 60 €. Le filleul qui a eu la remise de
    -- l'ancien code BS- sur cette commande ne touche pas ses 5 € (14/12).
    if v_parrain.id is not null and not v_client.parrain_a_vie and not v_client.has_first_purchase
       and p_referral_bonus_cents > 0 and p_eligible_cents >= p_referral_min_cents then
      insert into public.referrals (parrain_customer_id, filleul_customer_id, code_used, status)
      values (v_parrain.id, p_customer_id, v_client.referred_by_code, 'active')
      on conflict (filleul_customer_id) do nothing;
      select * into v_lien from public.referrals where filleul_customer_id = p_customer_id;
      if found and v_lien.status = 'active' and v_lien.parrain_customer_id = v_parrain.id then
        perform public.fidelite_crediter(
          v_parrain.id, 'referral_bonus', p_referral_bonus_cents, p_purchased_at, v_fin, true,
          p_order_ref, p_customer_id, p_channel, 'referral_bonus', 'Parrainage : 1er achat du filleul', p_staff_user_id
        );
        v_parrainage := p_referral_bonus_cents;
        if not v_remise_bs then
          perform public.fidelite_crediter(
            p_customer_id, 'referral_bonus', p_referral_bonus_cents, p_purchased_at, v_fin, true,
            p_order_ref, v_parrain.id, p_channel, 'referral_bonus', 'Parrainage : 1er achat', p_staff_user_id
          );
          v_filleul := p_referral_bonus_cents;
        end if;
      end if;
    end if;

    -- 3 € de bienvenue, une seule fois, sauf si le filleul a déjà eu mieux.
    if v_filleul = 0 and not v_remise_bs and p_welcome_cents > 0
       and not exists (select 1 from public.loyalty_lots where customer_id = p_customer_id and source = 'welcome_bonus') then
      perform public.fidelite_crediter(
        p_customer_id, 'welcome_bonus', p_welcome_cents, p_purchased_at, v_fin, true,
        p_order_ref, null, p_channel, 'welcome_bonus', 'Bonus de 1er achat', p_staff_user_id
      );
      v_bonus := p_welcome_cents;
    end if;

    update public.loyalty_customers
    set has_first_purchase = true, first_purchase_at = coalesce(first_purchase_at, p_purchased_at)
    where id = p_customer_id;
  end if;

  -- Parole tenue : 5 % à vie sur les filleuls rattachés avant l'ouverture.
  if v_client.parrain_a_vie and v_parrain.id is not null then
    v_commission := floor(p_eligible_cents::numeric * p_commission_bp / 10000)::integer;
    perform public.fidelite_crediter(
      v_parrain.id, 'commission', v_commission, p_purchased_at, v_fin, true,
      p_order_ref, p_customer_id, p_channel, 'referral_commission', 'Achat d''un filleul (5 %)', p_staff_user_id
    );
  end if;

  v_solde := public.fidelite_maj_solde(p_customer_id);
  return jsonb_build_object(
    'idempotent_skip', false,
    'order_ref', p_order_ref,
    'customer_id', p_customer_id,
    'earned_cents', v_gain,
    'rate_bp', p_rate_bp,
    'expires_at', v_fin,
    'is_first_purchase', v_premier,
    'welcome_bonus_unlocked_cents', v_bonus,
    'referral_bonus_cents', v_parrainage,
    'referee_bonus_cents', v_filleul,
    'referee_had_bs_discount', v_remise_bs,
    'commission_cents', v_commission,
    'referrer_id', case when v_parrainage + v_commission > 0 then v_parrain.id end,
    'balance_cents', v_solde,
    'debt_cents', (select loyalty_debt_cents from public.loyalty_customers where id = p_customer_id)
  );
end;
$$;

-- ------------------------------------------------------------
-- Retour (appelée par fidelite_retour_cumul, 00023)
-- ------------------------------------------------------------
create or replace function public.fidelite_retour(
  p_refund_ref              text,
  p_order_ref               text,
  p_refunded_eligible_cents integer,
  p_spend_recredit_cents    integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_client_id  uuid;
  v_achat      public.loyalty_purchases%rowtype;
  v_depense    public.loyalty_order_spends%rowtype;
  v_a_achat    boolean;
  v_a_depense  boolean;
  v_n          integer;
  v_rembourse  integer := 0;
  v_cible      integer;
  v_retire     integer := 0;
  v_dette      integer := 0;
  v_recredit   integer := 0;
  v_reste      integer;
  v_part       integer;
  v_echu       integer := 0;
  v_bonus      integer := 0;
  v_l          record;
  v_solde      integer;
begin
  if p_refund_ref is null or length(trim(p_refund_ref)) = 0 then raise exception 'p_refund_ref is required'; end if;
  if p_order_ref is null or length(trim(p_order_ref)) = 0 then raise exception 'p_order_ref is required'; end if;
  if p_refunded_eligible_cents is null or p_refunded_eligible_cents < 0 then raise exception 'p_refunded_eligible_cents must be >= 0'; end if;
  if p_spend_recredit_cents is not null and p_spend_recredit_cents < 0 then raise exception 'p_spend_recredit_cents must be >= 0'; end if;

  select customer_id into v_client_id from public.loyalty_purchases where order_ref = p_order_ref;
  if v_client_id is null then
    select customer_id into v_client_id from public.loyalty_order_spends where order_ref = p_order_ref;
  end if;
  if v_client_id is null then
    return jsonb_build_object('idempotent_skip', false, 'refund_ref', p_refund_ref, 'reason', 'unknown_order');
  end if;

  perform public.fidelite_preparer(v_client_id);
  insert into public.loyalty_refunds_processed(refund_ref, order_ref) values (p_refund_ref, p_order_ref)
  on conflict (refund_ref) do nothing;
  get diagnostics v_n = row_count;
  if v_n = 0 then
    return jsonb_build_object('idempotent_skip', true, 'refund_ref', p_refund_ref);
  end if;

  select * into v_achat from public.loyalty_purchases where order_ref = p_order_ref for update;
  v_a_achat := found;
  select * into v_depense from public.loyalty_order_spends where order_ref = p_order_ref for update;
  v_a_depense := found;

  -- a. Bon rendu d'abord : il peut couvrir la reprise qui suit. Il revient dans
  --    les lots d'où il venait (chacun garde sa fin de validité) ; un lot échu
  --    entre-temps est remplacé par un lot valable comme un gain du jour.
  if v_a_achat then
    v_rembourse := least(v_achat.eligible_cents, v_achat.refunded_cents + p_refunded_eligible_cents);
  end if;
  if v_a_depense then
    if p_spend_recredit_cents is not null then
      v_recredit := least(p_spend_recredit_cents, v_depense.amount_cents - v_depense.reversed_cents);
    elsif v_a_achat and v_achat.eligible_cents > 0 then
      v_cible := floor(v_depense.amount_cents::numeric * v_rembourse / v_achat.eligible_cents)::integer;
      v_recredit := greatest(0, v_cible - v_depense.reversed_cents);
    end if;
    if v_recredit > 0 then
      update public.loyalty_order_spends set reversed_cents = reversed_cents + v_recredit where order_ref = p_order_ref;
      select least(v_recredit, loyalty_debt_cents) into v_part from public.loyalty_customers where id = v_client_id;
      if v_part > 0 then
        update public.loyalty_customers set loyalty_debt_cents = loyalty_debt_cents - v_part where id = v_client_id;
      end if;
      v_reste := v_recredit - v_part;
      for v_l in
        select s.id, s.lot_id, s.amount_cents - s.reversed_cents as reste, l.expires_at
        from public.loyalty_lot_spends s join public.loyalty_lots l on l.id = s.lot_id
        where s.order_ref = p_order_ref and s.amount_cents > s.reversed_cents
        order by l.expires_at desc, l.earned_at desc, s.id
        for update
      loop
        exit when v_reste = 0;
        v_part := least(v_reste, v_l.reste);
        update public.loyalty_lot_spends set reversed_cents = reversed_cents + v_part where id = v_l.id;
        if v_l.expires_at > now() then
          update public.loyalty_lots set remaining_cents = remaining_cents + v_part where id = v_l.lot_id;
        else
          v_echu := v_echu + v_part;
        end if;
        v_reste := v_reste - v_part;
      end loop;
      v_echu := v_echu + v_reste;
      if v_echu > 0 then
        insert into public.loyalty_lots(customer_id, source, amount_cents, remaining_cents, earned_at, expires_at, unlocked_at, order_ref)
        values (v_client_id, 'spend_reversal', v_echu, v_echu, now(), public.fidelite_fin_de_validite(now()), now(), p_order_ref);
      end if;
      v_solde := public.fidelite_maj_solde(v_client_id);
      insert into public.loyalty_transactions(customer_id, type, amount_cents, balance_after_cents, channel, shopify_order_id, notes)
      values (v_client_id, 'spend_reversal', v_recredit, v_solde, v_depense.channel, p_order_ref, 'Remboursement : bon rendu');
    end if;
  end if;

  -- b. Cagnotte gagnée retirée : le lot de la commande, puis les autres, le
  --    reste en dette.
  if v_a_achat then
    if v_achat.eligible_cents > 0 then
      v_cible := floor(v_achat.earned_cents::numeric * v_rembourse / v_achat.eligible_cents)::integer;
      v_retire := greatest(0, v_cible - v_achat.earn_reversed_cents);
    end if;
    update public.loyalty_purchases
    set refunded_cents = v_rembourse, earn_reversed_cents = earn_reversed_cents + v_retire
    where id = v_achat.id;
    if v_retire > 0 then
      v_dette := public.fidelite_retirer_des_lots(v_client_id, v_retire, p_order_ref);
      if v_dette > 0 then
        update public.loyalty_customers set loyalty_debt_cents = loyalty_debt_cents + v_dette where id = v_client_id;
      end if;
      v_solde := public.fidelite_maj_solde(v_client_id);
      insert into public.loyalty_transactions(customer_id, type, amount_cents, balance_after_cents, channel, shopify_order_id, notes)
      values (v_client_id, 'earn_reversal', v_retire, v_solde, v_achat.channel, p_order_ref,
              'Remboursement : cagnotte gagnée retirée' || case when v_dette > 0 then format(' (dont %s c en dette)', v_dette) else '' end);
    end if;

    -- c. 5 % du parrain : au prorata. Bonus de 1er achat et de parrainage :
    --    repris si l'achat est remboursé en entier.
    for v_l in
      select id, source, amount_cents, reversed_cents from public.loyalty_lots
      where order_ref = p_order_ref and source in ('commission', 'welcome_bonus', 'referral_bonus')
      order by customer_id, id
    loop
      v_part := case
        when v_l.source = 'commission' and v_achat.eligible_cents > 0
          then floor(v_l.amount_cents::numeric * v_rembourse / v_achat.eligible_cents)::integer - v_l.reversed_cents
        when v_achat.eligible_cents > 0 and v_rembourse >= v_achat.eligible_cents then v_l.amount_cents - v_l.reversed_cents
        else 0 end;
      v_bonus := v_bonus + public.fidelite_reprendre_lot(
        v_l.id, v_part,
        case when v_l.source = 'commission' then 'referral_revoke' else 'earn_reversal' end,
        case when v_l.source = 'commission' then 'Achat du filleul remboursé' else 'Achat remboursé : bonus repris' end);
    end loop;
  end if;

  v_solde := public.fidelite_maj_solde(v_client_id);
  return jsonb_build_object(
    'idempotent_skip', false,
    'refund_ref', p_refund_ref,
    'order_ref', p_order_ref,
    'earn_reversed_cents', v_retire,
    'debt_added_cents', v_dette,
    'spend_recredited_cents', v_recredit,
    'bonus_reversed_cents', v_bonus,
    'balance_cents', v_solde,
    'debt_cents', (select loyalty_debt_cents from public.loyalty_customers where id = v_client_id)
  );
end;
$$;

-- ------------------------------------------------------------
-- Ouverture : une seule fois, appelée par le site au premier passage.
-- Membres actuels repris tels quels, sans bonus ; filleuls déjà rattachés
-- marqués pour les 5 % de leur parrain.
-- ------------------------------------------------------------
create or replace function public.fidelite_ouvrir()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_n        integer;
  v_filleuls integer;
  v_reprise  jsonb;
begin
  if exists (select 1 from public.fidelite_etat where cle = 'ouverture') then return jsonb_build_object('deja_ouverte', true); end if;
  insert into public.fidelite_etat(cle) values ('ouverture') on conflict (cle) do nothing;
  get diagnostics v_n = row_count;
  if v_n = 0 then return jsonb_build_object('deja_ouverte', true); end if;
  update public.loyalty_customers set parrain_a_vie = true where referred_by_code is not null and anonymized_at is null;
  get diagnostics v_filleuls = row_count;
  v_reprise := public.fidelite_reprise_soldes(0, 'lancement');
  return jsonb_build_object('deja_ouverte', false, 'filleuls', v_filleuls, 'reprise', v_reprise);
end;
$$;

-- ------------------------------------------------------------
-- Relevé pour l'équipe et pour Finances : aucun client, seulement des totaux.
-- ------------------------------------------------------------
create or replace function public.fidelite_releve()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'le', now(),
    'comptes', (select count(*) from public.loyalty_customers where anonymized_at is null),
    'comptes_avec_solde', (select count(*) from public.loyalty_customers where loyalty_balance_cents > 0),
    'solde_cents', (select coalesce(sum(loyalty_balance_cents), 0) from public.loyalty_customers),
    'dette_cents', (select coalesce(sum(loyalty_debt_cents), 0) from public.loyalty_customers),
    'gains', coalesce((select jsonb_agg(to_jsonb(g) order by g.mois, g.origine) from (
      select to_char(earned_at at time zone 'Europe/Paris', 'YYYY-MM') as mois,
             case source when 'purchase' then 'fidelite' when 'welcome_bonus' then 'bonus' when 'referral_bonus' then 'parrainage'
                         when 'commission' then 'parrainage' when 'carryover' then 'ancien_solde' when 'spend_reversal' then 'bon_rendu'
                         else 'correction' end as origine,
             sum(amount_cents - least(amount_cents, reversed_cents))::bigint as gagne_cents,
             sum(remaining_cents)::bigint as restant_cents
      from public.loyalty_lots group by 1, 2) g), '[]'::jsonb),
    'bons', coalesce((select jsonb_agg(to_jsonb(b) order by b.mois, b.bon_cents, b.canal) from (
      select to_char(created_at at time zone 'Europe/Paris', 'YYYY-MM') as mois, amount_cents as bon_cents, channel as canal,
             count(*) as nombre, sum(amount_cents - reversed_cents)::bigint as montant_cents
      from public.loyalty_order_spends group by 1, 2, 3) b), '[]'::jsonb),
    'expire_cents', (select coalesce(sum(amount_cents), 0) from public.loyalty_transactions where type = 'expiry')
  )
$$;

create or replace function public.fidelite_enregistrer_releve()
returns jsonb
language sql
security definer
set search_path = public
as $$
  insert into public.fidelite_releves(jour, contenu)
  -- Passage de nuit (0 h 15 ou 1 h 15 à Paris) : le relevé porte le jour qui finit.
  values (((now() at time zone 'Europe/Paris') - interval '3 hours')::date, public.fidelite_releve())
  on conflict (jour) do update set contenu = excluded.contenu, created_at = now()
  returning contenu
$$;

-- Étiquettes de bons à refaire : mêmes seuils que BONS (src/lib/fidelite/regles.ts).
create or replace function public.fidelite_bons_en_retard()
returns table (id uuid)
language sql
stable
security definer
set search_path = public
as $$
  select c.id from public.loyalty_customers c
  where c.shopify_customer_id is not null and c.anonymized_at is null
    and c.bon_max_cents <> case
      when c.loyalty_balance_cents - c.loyalty_debt_cents >= 2000 then 2000
      when c.loyalty_balance_cents - c.loyalty_debt_cents >= 1000 then 1000
      when c.loyalty_balance_cents - c.loyalty_debt_cents >= 500 then 500
      else 0 end
  order by c.id
  limit 200
$$;

-- Le site appelle seulement ces fonctions ; les autres sont internes.
do $$
declare f text;
begin
  foreach f in array array[
    'fidelite_reconcilier(uuid)', 'fidelite_reprendre_lot(uuid, integer, text, text)',
    'fidelite_utiliser_bon(uuid, text, integer, text)',
    'fidelite_crediter_achat(uuid, text, text, integer, integer, timestamptz, text, uuid, integer, text[], integer, integer, integer)',
    'fidelite_retour(text, text, integer, integer)', 'fidelite_ouvrir()', 'fidelite_releve()',
    'fidelite_enregistrer_releve()', 'fidelite_bons_en_retard()'
  ] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated, service_role', f);
    if f !~ '^fidelite_(reconcilier|reprendre_lot)' then
      execute format('grant execute on function public.%s to service_role', f);
    end if;
  end loop;
end $$;

-- >>> 00026_cagnotte_comptoir_2026_12_22.sql
-- ============================================================
-- 00026 : cagnotte au comptoir (Gestion, 22/12/2026). Ajoutée aux migrations
-- 00019 à 00025, dont aucune n'est encore appliquée.
--
-- Le numéro donné en caisse suffit, même si le client n'ouvre jamais le site.
--   * shopify_caisse_id : la fiche client choisie en caisse, quand ce n'est pas
--     celle du compte en ligne. Les bons s'ouvrent sur les deux ;
--   * accord_ref : la vente où le numéro a été donné (preuve de l'adhésion,
--     avec accord_le et accord_canal).
-- ============================================================
alter table public.loyalty_customers
  add column if not exists shopify_caisse_id text unique,
  add column if not exists accord_ref text;
comment on column public.loyalty_customers.shopify_caisse_id is 'Fiche client Shopify utilisée en caisse, si différente de shopify_customer_id.';
comment on column public.loyalty_customers.accord_ref is 'Commande Shopify où le numéro a été donné en caisse ; null si accord coché sur le site.';

create or replace function public.fidelite_anonymiser(
  p_years integer default 3,
  p_limit integer default 500
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id    uuid;
  v_n     integer := 0;
  v_seuil timestamptz;
begin
  if p_years is null or p_years < 1 then raise exception 'p_years must be >= 1'; end if;
  if p_limit is null or p_limit < 1 then raise exception 'p_limit must be >= 1'; end if;
  v_seuil := now() - make_interval(years => p_years);

  for v_id in
    select c.id
    from public.loyalty_customers c
    left join public.loyalty_cards k on k.customer_id = c.id
    where c.anonymized_at is null
      and greatest(
            c.created_at,
            c.first_purchase_at,
            k.created_at,
            (select max(p.purchased_at) from public.loyalty_purchases p where p.customer_id = c.id),
            (select max(t.created_at) from public.loyalty_transactions t
              where t.customer_id = c.id and t.type in ('spend', 'earn'))
          ) < v_seuil
    order by c.id
    limit p_limit
  loop
    perform 1 from public.loyalty_customers where id = v_id and anonymized_at is null for update;
    continue when not found;

    update public.loyalty_customers set
      phone = 'anonyme:' || id::text,
      email = null,
      shopify_customer_id = null,
      shopify_caisse_id = null,
      first_name = 'Anonyme',
      last_name = null,
      email_opt_in = false,
      anonymized_at = now()
    where id = v_id;

    delete from public.loyalty_wallet_registrations
    where card_id in (select id from public.loyalty_cards where customer_id = v_id);

    update public.loyalty_cards set
      status = 'blocked',
      apple_auth_token = replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
      google_object_id = null
    where customer_id = v_id;

    v_n := v_n + 1;
  end loop;
  return jsonb_build_object('customers', v_n);
end;
$$;

create or replace function public.fidelite_bons_en_retard()
returns table (id uuid)
language sql
stable
security definer
set search_path = public
as $$
  select c.id from public.loyalty_customers c
  where coalesce(c.shopify_customer_id, c.shopify_caisse_id) is not null and c.anonymized_at is null
    and c.bon_max_cents <> case
      when c.loyalty_balance_cents - c.loyalty_debt_cents >= 2000 then 2000
      when c.loyalty_balance_cents - c.loyalty_debt_cents >= 1000 then 1000
      when c.loyalty_balance_cents - c.loyalty_debt_cents >= 500 then 500
      else 0 end
  order by c.id
  limit 200
$$;

-- >>> 00027_cagnotte_depart_2026_12_22.sql
-- ============================================================
-- 00027 : départ du programme à la demande du client (CGV 13.10, affichette du
-- comptoir). Ajoutée aux migrations 00019 à 00026, pas encore appliquées.
--
-- Même effacement que l'anonymisation à 3 ans, tout de suite : numéro, nom,
-- e-mail et liens avec Shopify effacés, solde et dette remis à zéro. Les
-- montants passés restent, sans personne derrière, pour la comptabilité.
-- ============================================================
create or replace function public.fidelite_quitter(p_customer_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_client public.loyalty_customers%rowtype;
  v_perdu  integer;
begin
  select * into v_client from public.loyalty_customers where id = p_customer_id for update;
  if not found then raise exception 'loyalty_customer not found: %', p_customer_id; end if;
  if v_client.anonymized_at is not null then return jsonb_build_object('deja_parti', true, 'perdu_cents', 0); end if;

  perform public.fidelite_preparer(p_customer_id);
  v_perdu := public.fidelite_solde_disponible(p_customer_id);
  update public.loyalty_lots set remaining_cents = 0 where customer_id = p_customer_id and remaining_cents > 0;
  update public.loyalty_customers set loyalty_debt_cents = 0 where id = p_customer_id;
  perform public.fidelite_maj_solde(p_customer_id);
  if v_perdu > 0 then
    insert into public.loyalty_transactions(customer_id, type, amount_cents, balance_after_cents, channel, notes)
    values (p_customer_id, 'expiry', v_perdu, 0, 'in_store', 'Départ du programme');
  end if;

  update public.loyalty_customers set
    phone = 'anonyme:' || id::text,
    email = null,
    shopify_customer_id = null,
    shopify_caisse_id = null,
    first_name = 'Anonyme',
    last_name = null,
    email_opt_in = false,
    bon_max_cents = 0,
    anonymized_at = now()
  where id = p_customer_id;
  delete from public.loyalty_wallet_registrations
  where card_id in (select id from public.loyalty_cards where customer_id = p_customer_id);
  update public.loyalty_cards set
    status = 'blocked',
    apple_auth_token = replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
    google_object_id = null
  where customer_id = p_customer_id;
  return jsonb_build_object('deja_parti', false, 'perdu_cents', v_perdu);
end;
$$;

revoke execute on function public.fidelite_quitter(uuid) from public, anon, authenticated;
grant execute on function public.fidelite_quitter(uuid) to service_role;

$installation$;
  insert into public.fidelite_etat(cle) values ('installation');
end
$garde$;

commit;

-- Contrôle : une seule ligne.
with controles(ok) as (values
  ((select count(*) = 10 from pg_tables where schemaname = 'public' and rowsecurity and tablename in (
    'loyalty_cards', 'loyalty_purchases', 'loyalty_wallet_registrations', 'loyalty_lots', 'loyalty_order_spends', 'loyalty_lot_spends',
    'loyalty_refunds_processed', 'loyalty_order_outcomes', 'fidelite_etat', 'fidelite_releves'))),
  ((select count(*) = 8 from information_schema.columns where table_schema = 'public' and table_name = 'loyalty_customers'
    and column_name in ('loyalty_debt_cents', 'anonymized_at', 'parrain_a_vie', 'accord_le', 'accord_canal', 'accord_ref', 'bon_max_cents', 'shopify_caisse_id'))),
  ((select count(distinct proname) = 8 from pg_proc where pronamespace = 'public'::regnamespace and proname in (
    'fidelite_crediter_achat', 'fidelite_utiliser_bon', 'fidelite_retour_cumul', 'fidelite_ouvrir', 'fidelite_releve', 'fidelite_expirer', 'fidelite_anonymiser', 'fidelite_quitter'))),
  ((select coalesce(bool_and(has_table_privilege('service_role', 'public.' || t, d)), false)
    from unnest(array['loyalty_lots', 'loyalty_purchases', 'loyalty_order_spends', 'fidelite_etat', 'fidelite_releves']) t, unnest(array['select', 'insert', 'update']) d)),
  ((select not coalesce(bool_or(has_table_privilege(r, 'public.' || t, 'select')), true)
    from unnest(array['anon', 'authenticated']) r, unnest(array['loyalty_lots', 'loyalty_purchases', 'fidelite_releves']) t)),
  ((select count(*) = 1 from public.fidelite_etat where cle = 'installation'))
)
select case when bool_and(ok) then 'OK, ' else 'PROBLÈME, ' end || count(*) filter (where ok) || ' sur ' || count(*) as controle from controles;
