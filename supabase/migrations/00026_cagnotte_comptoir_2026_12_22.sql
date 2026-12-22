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
