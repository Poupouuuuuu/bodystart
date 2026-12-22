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
