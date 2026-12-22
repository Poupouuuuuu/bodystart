-- pgTAP : migration 00026 (cagnotte au comptoir). Lancé en CI via pgtap.yml.
begin;
select plan(5);
insert into public.loyalty_customers (phone, first_name, referral_code, source, loyalty_balance_cents, shopify_customer_id, shopify_caisse_id, bon_max_cents, created_at) values
  ('+33633000001', '', 'BS-COMP1', 'in_store', 600, null, 'gid://shopify/Customer/1', 0, now()),
  ('+33633000002', 'Vu', 'BS-COMP2', 'in_store', 600, 'gid://shopify/Customer/2', null, 500, now()),
  ('+33633000003', 'Relié', 'BS-COMP3', 'online', 0, 'gid://shopify/Customer/3', 'gid://shopify/Customer/4', -1, now()),
  ('+33633000004', 'Ancien', 'BS-COMP4', 'in_store', 0, 'gid://shopify/Customer/5', 'gid://shopify/Customer/6', 0, now() - interval '4 years');
select results_eq($$select c.first_name from public.fidelite_bons_en_retard() b join public.loyalty_customers c using (id) order by 1$$, array['', 'Relié'],
  'E1 : à étiqueter : fiche de caisse seule, et fiche qu''on vient de relier');
select throws_ok($$insert into public.loyalty_customers (phone, first_name, referral_code, shopify_caisse_id) values ('+33633000009', 'X', 'BS-COMP9', 'gid://shopify/Customer/1')$$, '23505', null,
  'E2 : une fiche de caisse ne sert qu''à une cagnotte');
select is((public.fidelite_anonymiser()->>'customers')::int, 1, 'A1 : 4 ans sans achat : anonymisé');
select is((select array[shopify_customer_id, shopify_caisse_id, email] from public.loyalty_customers where referral_code = 'BS-COMP4'), array[null, null, null]::text[],
  'A2 : aucun lien avec Shopify ne reste');
select is(has_function_privilege('service_role', 'public.fidelite_anonymiser(integer, integer)', 'execute') and not has_function_privilege('anon', 'public.fidelite_anonymiser(integer, integer)', 'execute')
  and not has_function_privilege('anon', 'public.fidelite_bons_en_retard()', 'execute'), true, 'D1 : droits inchangés');
select * from finish();
rollback;
