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
