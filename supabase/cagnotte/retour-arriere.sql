-- ============================================================
-- CAGNOTTE BODYSTART : retour en arrière de supabase/cagnotte/installer.sql.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase, puis « Run ».
-- Résultat attendu, en bas : « OK, retiré ».
--
-- Refuse de s'exécuter si la nouvelle cagnotte a déjà été ouverte : elle
-- contient alors l'argent des clients. Les comptes et les soldes du site
-- d'avant ne sont jamais touchés. On peut le relancer sans risque.
-- ============================================================
begin;
set local lock_timeout = '10s';

do $garde$
declare
  v_f record;
begin
  if to_regclass('public.fidelite_etat') is null then
    raise notice 'Rien à retirer.';
    return;
  end if;
  if exists (select 1 from public.fidelite_etat where cle = 'ouverture')
     or exists (select 1 from public.loyalty_purchases) or exists (select 1 from public.loyalty_order_spends) then
    raise exception 'La nouvelle cagnotte a déjà servi : rien n''a été retiré. Éteindre la cagnotte sur le site suffit, garder les données.';
  end if;

  for v_f in
    select p.oid::regprocedure as f from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname like 'fidelite\_%'
  loop
    execute format('drop function %s', v_f.f);
  end loop;

  drop table public.loyalty_lot_spends, public.loyalty_order_spends, public.loyalty_refunds_processed, public.loyalty_lots,
    public.loyalty_order_outcomes, public.loyalty_wallet_registrations, public.loyalty_purchases, public.loyalty_cards,
    public.fidelite_releves, public.fidelite_etat;

  alter table public.loyalty_customers
    drop constraint if exists loyalty_customers_debt_check,
    drop column if exists loyalty_debt_cents,
    drop column if exists anonymized_at,
    drop column if exists parrain_a_vie,
    drop column if exists accord_le,
    drop column if exists accord_canal,
    drop column if exists accord_ref,
    drop column if exists shopify_caisse_id,
    drop column if exists bon_max_cents;

  -- Types de mouvements d'avant (migration 00017).
  alter table public.loyalty_transactions drop constraint if exists loyalty_transactions_type_check;
  alter table public.loyalty_transactions add constraint loyalty_transactions_type_check
    check (type in ('referral_commission', 'referral_revoke', 'spend', 'spend_reversal', 'adjustment', 'import_credit'));
end
$garde$;

commit;

select case when to_regclass('public.fidelite_etat') is null and to_regclass('public.loyalty_lots') is null
  and not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'loyalty_customers' and column_name = 'bon_max_cents')
  then 'OK, retiré' else 'PROBLÈME' end as controle;
