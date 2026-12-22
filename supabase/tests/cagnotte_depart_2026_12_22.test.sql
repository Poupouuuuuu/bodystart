-- pgTAP : migration 00027 (départ du programme). Lancé en CI via pgtap.yml.
begin;
select plan(8);
insert into public.loyalty_customers (id, phone, email, first_name, referral_code, source, loyalty_balance_cents, shopify_customer_id, shopify_caisse_id) values
  ('d0000000-0000-0000-0000-000000000001', '+33644000001', 'part@exemple.invalid', 'Part', 'BS-PART1', 'in_store', 1200, 'gid://shopify/Customer/11', 'gid://shopify/Customer/12');
select public.fidelite_creer_carte('d0000000-0000-0000-0000-000000000001', 0);
select is((public.fidelite_quitter('d0000000-0000-0000-0000-000000000001')->>'perdu_cents')::int, 1200, 'Q1 : 12 € perdus, comme annoncé');
select is((select array[email, last_name, shopify_customer_id, shopify_caisse_id] from public.loyalty_customers where referral_code = 'BS-PART1'), array[null, null, null, null]::text[], 'Q2 : plus aucun lien');
select is((select first_name || phone from public.loyalty_customers where referral_code = 'BS-PART1'), 'Anonymeanonyme:d0000000-0000-0000-0000-000000000001', 'Q3 : ni nom ni numéro');
select is((select array[loyalty_balance_cents, loyalty_debt_cents, public.fidelite_solde_disponible(id)] from public.loyalty_customers where referral_code = 'BS-PART1'), array[0, 0, 0], 'Q4 : solde et dette à zéro');
select is((public.fidelite_quitter('d0000000-0000-0000-0000-000000000001')->>'deja_parti')::boolean, true, 'Q5 : demandé deux fois, sans effet');
select throws_like($$select public.fidelite_crediter_achat('d0000000-0000-0000-0000-000000000001', 'Q', 'online', 1000, 300)$$, '%customer_anonymized%', 'Q6 : plus rien ne se crédite');
select lives_ok($$insert into public.loyalty_customers (phone, first_name, referral_code) values ('+33644000001', 'Revenu', 'BS-PART2')$$, 'Q7 : le numéro est libre, il peut revenir');
select is(has_function_privilege('anon', 'public.fidelite_quitter(uuid)', 'execute') or has_function_privilege('authenticated', 'public.fidelite_quitter(uuid)', 'execute'), false, 'Q8 : jamais un visiteur');
select * from finish();
rollback;
