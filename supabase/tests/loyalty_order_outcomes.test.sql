-- ============================================================
-- supabase/tests/loyalty_order_outcomes.test.sql
-- pgTAP : migration 00022 (suivi des commandes payées du moteur de
-- cagnotte) et idempotence en base d'un même order id.
-- Lancé en CI via .github/workflows/pgtap.yml.
-- ============================================================

begin;

select plan(10);

select has_table('public', 'loyalty_order_outcomes', 'O1 : table loyalty_order_outcomes');
select col_is_pk('public', 'loyalty_order_outcomes', 'order_ref', 'O2 : une ligne par commande');
select is((select relrowsecurity from pg_class where oid = 'public.loyalty_order_outcomes'::regclass), true, 'O3 : RLS activée');
select is(
  (select bool_or(has_table_privilege(r, 'public.loyalty_order_outcomes', p))
   from unnest(array['anon', 'authenticated']) r, unnest(array['select', 'insert', 'update', 'delete']) p),
  false,
  'O4 : aucun droit pour anon ni authenticated'
);
select is(
  (select bool_and(has_table_privilege('service_role', 'public.loyalty_order_outcomes', p))
   from unnest(array['select', 'insert', 'update', 'delete']) p),
  true,
  'O5 : select, insert, update, delete pour service_role'
);

insert into public.loyalty_order_outcomes (order_ref, channel, outcome) values ('ORD-O1', 'in_store', 'pos_no_customer');
insert into public.loyalty_order_outcomes (order_ref, channel, outcome) values ('ORD-O1', 'in_store', 'credited')
  on conflict (order_ref) do nothing;
select is((select outcome from public.loyalty_order_outcomes where order_ref = 'ORD-O1'), 'pos_no_customer',
  'O6 : webhook rejoué : la 1re issue est gardée');
select throws_ok(
  $$insert into public.loyalty_order_outcomes (order_ref, channel, outcome) values ('ORD-O2', 'online', 'autre')$$,
  '23514', null, 'O7 : issue inconnue refusée');

-- Idempotence du crédit : contrainte unique en base, pas seulement dans le code.
select col_is_unique('public', 'loyalty_purchases', 'order_ref', 'O8 : loyalty_purchases.order_ref unique');
insert into public.loyalty_customers (id, phone, first_name, referral_code, source, has_first_purchase, loyalty_balance_cents)
values ('0d000000-0000-0000-0000-0000000000a1', '+33613000001', 'Nina', 'BS-ORDO1', 'online', true, 0);
select public.fidelite_crediter_achat('0d000000-0000-0000-0000-0000000000a1', 'ORD-O3', 'online', 10000, 300, p_welcome_cents => 0);
select public.fidelite_crediter_achat('0d000000-0000-0000-0000-0000000000a1', 'ORD-O3', 'online', 10000, 300, p_welcome_cents => 0);
select is((select loyalty_balance_cents from public.loyalty_customers where id = '0d000000-0000-0000-0000-0000000000a1'), 300,
  'O9 : même order id envoyé deux fois : crédité une fois');
select throws_ok(
  $$insert into public.loyalty_purchases (customer_id, order_ref, channel, eligible_cents, purchased_at)
    values ('0d000000-0000-0000-0000-0000000000a1', 'ORD-O3', 'online', 10000, now())$$,
  '23505', null, 'O10 : un 2e achat avec le même order id est refusé par la base');

select * from finish();
rollback;
