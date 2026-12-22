-- ============================================================
-- supabase/tests/loyalty_cards.test.sql
-- pgTAP : migration 00019 (carte de fidélité, E1 du 14/12/2026).
-- Lancé en CI via .github/workflows/pgtap.yml.
--
-- Couvre : tables et droits (RLS, rien pour anon/authenticated, tout pour
-- service_role), numéro de carte aléatoire au bon format, une carte par
-- client, taux minimum borné, achats comptés une seule fois, remboursement
-- jamais supérieur à l'achat, appareils Wallet uniques et supprimés avec la carte.
-- ============================================================

begin;

select plan(24);

-- ─── Tables ───
select has_table('public', 'loyalty_cards', 'T1 : table loyalty_cards');
select has_table('public', 'loyalty_purchases', 'T2 : table loyalty_purchases');
select has_table('public', 'loyalty_wallet_registrations', 'T3 : table loyalty_wallet_registrations');

-- ─── Droits ───
select is(
  (select bool_and(relrowsecurity) from pg_class
   where oid in ('public.loyalty_cards'::regclass, 'public.loyalty_purchases'::regclass, 'public.loyalty_wallet_registrations'::regclass)),
  true,
  'D1 : RLS activée sur les trois tables'
);
select is(
  (select bool_or(has_table_privilege(r, t, p))
   from unnest(array['anon', 'authenticated']) r,
        unnest(array['public.loyalty_cards', 'public.loyalty_purchases', 'public.loyalty_wallet_registrations']) t,
        unnest(array['select', 'insert', 'update', 'delete']) p),
  false,
  'D2 : aucun droit pour anon ni authenticated'
);
select is(
  (select bool_and(has_table_privilege('service_role', t, p))
   from unnest(array['public.loyalty_cards', 'public.loyalty_purchases', 'public.loyalty_wallet_registrations']) t,
        unnest(array['select', 'insert', 'update', 'delete']) p),
  true,
  'D3 : select, insert, update, delete pour service_role'
);

-- ─── Données ───
insert into public.loyalty_customers (id, phone, first_name, referral_code, source)
values
  ('aaaaaaaa-0000-0000-0000-000000000001', '+33600000001', 'Carte1', 'BS-CART1', 'online'),
  ('aaaaaaaa-0000-0000-0000-000000000002', '+33600000002', 'Carte2', 'BS-CART2', 'in_store');

insert into public.loyalty_cards (id, customer_id)
values ('cccccccc-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001');
insert into public.loyalty_cards (id, customer_id, min_rate_bp, min_rate_note)
values ('cccccccc-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000002', 400, 'Proche de l''équipe');

-- ─── Cartes ───
select matches(
  (select card_number from public.loyalty_cards where id = 'cccccccc-0000-0000-0000-000000000001'),
  '^BSC[0-9A-F]{16}$',
  'C1 : numéro de carte généré au format BSC + 16 caractères hexadécimaux'
);
select isnt(
  (select card_number from public.loyalty_cards where id = 'cccccccc-0000-0000-0000-000000000001'),
  (select card_number from public.loyalty_cards where id = 'cccccccc-0000-0000-0000-000000000002'),
  'C2 : deux cartes, deux numéros'
);
select is(
  (select status from public.loyalty_cards where id = 'cccccccc-0000-0000-0000-000000000001'),
  'active',
  'C3 : carte active par défaut'
);
select ok(
  (select length(apple_auth_token) >= 32 from public.loyalty_cards where id = 'cccccccc-0000-0000-0000-000000000001'),
  'C4 : jeton PassKit d''au moins 32 caractères'
);
select ok(
  (select started_at is not null and min_rate_bp is null from public.loyalty_cards where id = 'cccccccc-0000-0000-0000-000000000001'),
  'C5 : ancienneté datée, pas de taux minimum par défaut'
);
select throws_ok(
  $$ insert into public.loyalty_cards (customer_id) values ('aaaaaaaa-0000-0000-0000-000000000001') $$,
  '23505', null,
  'C6 : une seule carte par client'
);
select throws_ok(
  $$ update public.loyalty_cards set min_rate_bp = 10001 where id = 'cccccccc-0000-0000-0000-000000000002' $$,
  '23514', null,
  'C7 : taux minimum borné à 100 %'
);
select throws_ok(
  $$ insert into public.loyalty_cards (customer_id, card_number) values ('aaaaaaaa-0000-0000-0000-000000000002', '+33600000002') $$,
  '23514', null,
  'C8 : un numéro de carte hors format (ex. téléphone) est refusé'
);
select throws_ok(
  $$ update public.loyalty_cards set status = 'supprimee' where id = 'cccccccc-0000-0000-0000-000000000001' $$,
  '23514', null,
  'C9 : statut limité à active ou blocked'
);

-- ─── Achats identifiés ───
insert into public.loyalty_purchases (customer_id, order_ref, channel, eligible_cents, purchased_at)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'gid://shopify/Order/1', 'online', 12000, '2027-02-01 12:00+01');

select is(
  (select eligible_cents - refunded_cents from public.loyalty_purchases where order_ref = 'gid://shopify/Order/1'),
  12000,
  'P1 : montant net = éligible tant que rien n''est remboursé'
);
select throws_ok(
  $$ insert into public.loyalty_purchases (customer_id, order_ref, channel, eligible_cents, purchased_at)
     values ('aaaaaaaa-0000-0000-0000-000000000002', 'gid://shopify/Order/1', 'in_store', 5000, now()) $$,
  '23505', null,
  'P2 : une commande n''est comptée qu''une fois'
);
select lives_ok(
  $$ update public.loyalty_purchases set refunded_cents = 4000 where order_ref = 'gid://shopify/Order/1' $$,
  'P3 : retour partiel enregistré'
);
select throws_ok(
  $$ update public.loyalty_purchases set refunded_cents = 12001 where order_ref = 'gid://shopify/Order/1' $$,
  '23514', null,
  'P4 : remboursement jamais supérieur à l''achat'
);
select throws_ok(
  $$ insert into public.loyalty_purchases (customer_id, order_ref, channel, eligible_cents, purchased_at)
     values ('aaaaaaaa-0000-0000-0000-000000000002', 'caisse-x', 'boutique', 5000, now()) $$,
  '23514', null,
  'P5 : canal limité à online ou in_store'
);

-- ─── Appareils Apple Wallet ───
insert into public.loyalty_wallet_registrations (card_id, device_library_id, push_token)
values ('cccccccc-0000-0000-0000-000000000001', 'device-1', 'token-1');

select throws_ok(
  $$ insert into public.loyalty_wallet_registrations (card_id, device_library_id, push_token)
     values ('cccccccc-0000-0000-0000-000000000001', 'device-1', 'token-2') $$,
  '23505', null,
  'W1 : un appareil ne s''abonne qu''une fois à une carte'
);
select lives_ok(
  $$ insert into public.loyalty_wallet_registrations (card_id, device_library_id, push_token)
     values ('cccccccc-0000-0000-0000-000000000002', 'device-1', 'token-1') $$,
  'W2 : le même appareil peut porter deux cartes'
);

delete from public.loyalty_cards where id = 'cccccccc-0000-0000-0000-000000000002';
select is(
  (select count(*)::int from public.loyalty_wallet_registrations where card_id = 'cccccccc-0000-0000-0000-000000000002'),
  0,
  'W3 : les abonnements d''une carte supprimée partent avec elle'
);
select throws_ok(
  $$ delete from public.loyalty_customers where id = 'aaaaaaaa-0000-0000-0000-000000000001' $$,
  '23503', null,
  'W4 : un client qui a une carte ou des achats ne peut pas être supprimé'
);

select * from finish();

rollback;
