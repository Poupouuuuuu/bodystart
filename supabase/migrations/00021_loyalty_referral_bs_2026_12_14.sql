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
