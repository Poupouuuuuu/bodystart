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
