-- ============================================================
-- supabase/tests/loyalty_engine.test.sql
-- pgTAP : migration 00020 (moteur de cagnotte de la règle du 31/10, E1b),
-- avec la signature d'achat de 00021 et celle de la reprise de 00024.
-- Lancé en CI via .github/workflows/pgtap.yml.
--
-- Couvre : tables et droits, fin de validité (mêmes cas que
-- src/lib/fidelite/expiration.test.ts), carte et bonus bloqué puis débloqué,
-- gain en % arrondi au centime inférieur, idempotence, reprise du solde de
-- l'ancien moteur, parrainage 5 € une seule fois, utilisation (minimum,
-- plafond, ordre des fins de validité), retours (prorata, dette, dette
-- remboursée par le gain suivant, cagnotte utilisée recréditée), expiration,
-- anonymisation à 3 ans.
-- ============================================================

begin;

select plan(86);

-- ─── Tables, colonnes, droits ───
select has_table('public', 'loyalty_lots', 'T1 : table loyalty_lots');
select has_table('public', 'loyalty_order_spends', 'T2 : table loyalty_order_spends');
select has_table('public', 'loyalty_lot_spends', 'T3 : table loyalty_lot_spends');
select has_table('public', 'loyalty_refunds_processed', 'T4 : table loyalty_refunds_processed');
select has_column('public', 'loyalty_customers', 'loyalty_debt_cents', 'T5 : colonne loyalty_debt_cents');
select has_column('public', 'loyalty_customers', 'anonymized_at', 'T6 : colonne anonymized_at');

select is(
  (select bool_and(relrowsecurity) from pg_class
   where oid in ('public.loyalty_lots'::regclass, 'public.loyalty_order_spends'::regclass,
                 'public.loyalty_lot_spends'::regclass, 'public.loyalty_refunds_processed'::regclass)),
  true,
  'D1 : RLS activée sur les quatre tables'
);
select is(
  (select bool_or(has_table_privilege(r, t, p))
   from unnest(array['anon', 'authenticated']) r,
        unnest(array['public.loyalty_lots', 'public.loyalty_order_spends', 'public.loyalty_lot_spends', 'public.loyalty_refunds_processed']) t,
        unnest(array['select', 'insert', 'update', 'delete']) p),
  false,
  'D2 : aucun droit pour anon ni authenticated'
);
select is(
  (select bool_and(has_table_privilege('service_role', t, p))
   from unnest(array['public.loyalty_lots', 'public.loyalty_order_spends', 'public.loyalty_lot_spends', 'public.loyalty_refunds_processed']) t,
        unnest(array['select', 'insert', 'update', 'delete']) p),
  true,
  'D3 : select, insert, update, delete pour service_role'
);
select is(
  (select bool_and(has_function_privilege('service_role', f, 'execute'))
   from unnest(array[
     'public.fidelite_fin_de_validite(timestamptz)',
     'public.fidelite_solde_disponible(uuid)',
     'public.fidelite_creer_carte(uuid, integer, timestamptz)',
     'public.fidelite_crediter_achat(uuid, text, text, integer, integer, timestamptz, text, uuid, integer, text[])',
     'public.fidelite_utiliser(uuid, text, integer, text, integer, uuid, integer, numeric)',
     'public.fidelite_retour(text, text, integer, integer)',
     'public.fidelite_expirer()',
     'public.fidelite_reprise_soldes(integer, text)',
     'public.fidelite_anonymiser(integer, integer)'
   ]) f),
  true,
  'D4 : service_role peut appeler les 9 fonctions du moteur'
);
select is(
  (select bool_or(has_function_privilege(r, p.oid, 'execute'))
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace,
        unnest(array['anon', 'authenticated']) r
   where n.nspname = 'public' and p.proname like 'fidelite\_%'),
  false,
  'D5 : anon et authenticated ne peuvent appeler aucune fonction fidelite_'
);
select is(
  (select bool_or(has_function_privilege('service_role', f, 'execute'))
   from unnest(array[
     'public.fidelite_maj_solde(uuid)',
     'public.fidelite_retirer_des_lots(uuid, integer, text)',
     'public.fidelite_reconcilier(uuid)',
     'public.fidelite_expirer_client(uuid)',
     'public.fidelite_preparer(uuid)',
     'public.fidelite_crediter(uuid, text, integer, timestamptz, timestamptz, boolean, text, uuid, text, text, text, uuid)'
   ]) f),
  false,
  'D6 : les outils internes ne sont appelables par personne'
);

-- ─── Fin de validité (miroir de expiration.test.ts) ───
select is(public.fidelite_fin_de_validite('2027-03-10 12:00:00+01'), '2027-12-31 23:00:00+00'::timestamptz,
  'E1 : gagné en mars 2027, fin le 01/01/2028 à 00 h (Paris)');
select is(public.fidelite_fin_de_validite('2027-12-05 12:00:00+01'), '2028-12-31 23:00:00+00'::timestamptz,
  'E2 : gagné en décembre 2027, passe à l''année suivante');
select is(public.fidelite_fin_de_validite('2027-11-30 23:30:00+00'), '2028-12-31 23:00:00+00'::timestamptz,
  'E3 : le 30/11 à 23 h 30 UTC est déjà décembre à Paris');
select is(public.fidelite_fin_de_validite('2027-11-30 22:30:00+00'), '2027-12-31 23:00:00+00'::timestamptz,
  'E4 : le 30/11 à 22 h 30 UTC est encore novembre à Paris');
select is(public.fidelite_fin_de_validite('2026-06-01 12:00:00+02'), '2027-12-31 23:00:00+00'::timestamptz,
  'E5 : gagné avant le lancement, rien avant le 31/12/2027');
select is(public.fidelite_fin_de_validite('2026-12-15 12:00:00+01'), '2027-12-31 23:00:00+00'::timestamptz,
  'E6 : gagné en décembre 2026, fin le 31/12/2027');

-- ─── Données ───
insert into public.loyalty_customers (id, phone, first_name, referral_code, source, has_first_purchase, first_purchase_at, loyalty_balance_cents)
values
  ('f1de0000-0000-0000-0000-0000000000a1', '+33611000001', 'Alice', 'BS-FIDA1', 'online',   false, null, 0),
  ('f1de0000-0000-0000-0000-0000000000b1', '+33611000002', 'Basile', 'BS-PARR1', 'in_store', true, '2026-06-01', 1000),
  ('f1de0000-0000-0000-0000-0000000000c1', '+33611000003', 'Chloé', 'BS-FIDC1', 'online',   false, null, 0),
  ('f1de0000-0000-0000-0000-0000000000d1', '+33611000004', 'Dina', 'BS-FIDD1', 'online',    false, null, 0),
  ('f1de0000-0000-0000-0000-0000000000e1', '+33611000005', 'Émile', 'BS-FIDE1', 'online',   true, '2026-06-01', 0),
  ('f1de0000-0000-0000-0000-0000000000a2', '+33611000008', 'Hugo', 'BS-FIDH1', 'online',    false, null, 0);

create temp table res (k text primary key, j jsonb);

-- ─── Carte et bonus de bienvenue ───
insert into res values ('K1', public.fidelite_creer_carte('f1de0000-0000-0000-0000-0000000000a1'));
select is((select (j->>'created')::boolean from res where k = 'K1'), true, 'K1 : carte créée');
select matches((select j->>'card_number' from res where k = 'K1'), '^BSC[0-9A-F]{16}$', 'K2 : numéro de carte au bon format');
select is(
  (select count(*)::int from public.loyalty_lots
   where customer_id = 'f1de0000-0000-0000-0000-0000000000a1' and source = 'welcome_bonus' and unlocked_at is null and amount_cents = 300),
  1,
  'K3 : bonus de 3 € créé, bloqué'
);
select is((select loyalty_balance_cents from public.loyalty_customers where id = 'f1de0000-0000-0000-0000-0000000000a1'), 0,
  'K4 : bonus bloqué, solde disponible à 0');
insert into res values ('K5', public.fidelite_creer_carte('f1de0000-0000-0000-0000-0000000000a1'));
select is((select (j->>'created')::boolean from res where k = 'K5'), false, 'K5 : 2e appel, pas de 2e carte');
select is(
  (select count(*)::int from public.loyalty_lots where customer_id = 'f1de0000-0000-0000-0000-0000000000a1' and source = 'welcome_bonus'),
  1,
  'K6 : toujours un seul bonus'
);

-- ─── Achats ───
insert into res values ('A1', public.fidelite_crediter_achat('f1de0000-0000-0000-0000-0000000000a1', 'ORD-A1', 'online', 10000, 300));
select is((select (j->>'earned_cents')::int from res where k = 'A1'), 300, 'A1 : 3 % de 100 € = 3 €');
select is((select (j->>'is_first_purchase')::boolean from res where k = 'A1'), true, 'A2 : 1er achat payé');
select is((select (j->>'welcome_bonus_unlocked_cents')::int from res where k = 'A1'), 300, 'A3 : bonus débloqué par le 1er achat');
select is((select loyalty_balance_cents from public.loyalty_customers where id = 'f1de0000-0000-0000-0000-0000000000a1'), 600,
  'A4 : solde = gain + bonus');
insert into res values ('A5', public.fidelite_crediter_achat('f1de0000-0000-0000-0000-0000000000a1', 'ORD-A1', 'online', 10000, 300));
select is((select (j->>'idempotent_skip')::boolean from res where k = 'A5'), true, 'A5 : même commande rejouée, ignorée');
select is((select loyalty_balance_cents from public.loyalty_customers where id = 'f1de0000-0000-0000-0000-0000000000a1'), 600,
  'A6 : solde inchangé après le rejeu');
insert into res values ('A7', public.fidelite_crediter_achat('f1de0000-0000-0000-0000-0000000000a1', 'ORD-A2', 'in_store', 3333, 300));
select is((select (j->>'earned_cents')::int from res where k = 'A7'), 99, 'A7 : arrondi au centime inférieur (99,99 c → 99 c)');
select is(
  (select array_agg(type order by type) from public.loyalty_transactions where customer_id = 'f1de0000-0000-0000-0000-0000000000a1'),
  array['earn', 'earn', 'welcome_bonus'],
  'A8 : grand livre : deux gains et le bonus, rien pour le rejeu'
);

-- ─── Utilisation ───
select throws_like(
  $$select public.fidelite_utiliser('f1de0000-0000-0000-0000-0000000000a1', 'ORD-A3', 50, 'online')$$,
  '%below_minimum%', 'U1 : moins de 1 € refusé');
select throws_like(
  $$select public.fidelite_utiliser('f1de0000-0000-0000-0000-0000000000a1', 'ORD-A3', 600, 'online', 1000)$$,
  '%above_cap%', 'U2 : plus de 50 % du ticket refusé');
select throws_like(
  $$select public.fidelite_utiliser('f1de0000-0000-0000-0000-0000000000a1', 'ORD-A3', 5000, 'online', 20000)$$,
  '%insufficient_balance%', 'U3 : plus que le solde refusé');
insert into res values ('U4', public.fidelite_utiliser('f1de0000-0000-0000-0000-0000000000a1', 'ORD-A3', 500, 'online', 2000));
select is((select (j->>'balance_cents')::int from res where k = 'U4'), 199, 'U4 : 5 € utilisés, reste 1,99 €');
insert into res values ('U5', public.fidelite_utiliser('f1de0000-0000-0000-0000-0000000000a1', 'ORD-A3', 500, 'online', 2000));
select is((select (j->>'idempotent_skip')::boolean from res where k = 'U5'), true, 'U5 : même commande rejouée, ignorée');
select is((select sum(amount_cents)::int from public.loyalty_lot_spends where order_ref = 'ORD-A3'), 500,
  'U6 : détail par lot = montant utilisé');
-- Un gain de décembre 2027 (fin 2029) passe après ceux qui finissent en 2028.
insert into res values ('U7', public.fidelite_crediter_achat('f1de0000-0000-0000-0000-0000000000a1', 'ORD-A4', 'online', 10000, 300, '2027-12-10 12:00:00+01'));
select is((select (j->>'expires_at')::timestamptz from res where k = 'U7'), '2028-12-31 23:00:00+00'::timestamptz,
  'U7 : fin de validité du gain de décembre 2027');
select lives_ok(
  $$select public.fidelite_utiliser('f1de0000-0000-0000-0000-0000000000a1', 'ORD-A5', 249, 'online', 1000)$$,
  'U8 : utilisation de 2,49 €');
select is(
  (select remaining_cents from public.loyalty_lots where order_ref = 'ORD-A4' and source = 'purchase'),
  250,
  'U9 : les lots qui finissent le plus tôt partent d''abord (1,99 €), puis 0,50 € du lot de 2029'
);

-- ─── Reprise du solde de l'ancien moteur, parrainage ───
insert into res values ('R1', public.fidelite_crediter_achat('f1de0000-0000-0000-0000-0000000000b1', 'ORD-B1', 'online', 5000, 400));
select is(
  (select amount_cents from public.loyalty_lots where customer_id = 'f1de0000-0000-0000-0000-0000000000b1' and source = 'carryover'),
  1000,
  'R1 : le solde de l''ancien moteur devient un lot à la 1re opération'
);
select is(
  (select expires_at from public.loyalty_lots where customer_id = 'f1de0000-0000-0000-0000-0000000000b1' and source = 'carryover'),
  public.fidelite_fin_de_validite(now()),
  'R2 : lot repris valable jusqu''à la fin de validité du moment (31/12/2027 au lancement)'
);
select is((select (j->>'balance_cents')::int from res where k = 'R1'), 1200, 'R3 : 10 € repris + 2 € gagnés');
select is((select (j->>'is_first_purchase')::boolean from res where k = 'R1'), false, 'R4 : membre qui avait déjà acheté : pas un 1er achat');

insert into res values ('P1', public.fidelite_crediter_achat('f1de0000-0000-0000-0000-0000000000c1', 'ORD-C1', 'online', 4000, 300, now(), 'BS-PARR1'));
select is((select (j->>'referral_bonus_cents')::int from res where k = 'P1'), 500, 'P1 : parrainage de 5 €');
select is((select (j->>'referrer_id')::uuid from res where k = 'P1'), 'f1de0000-0000-0000-0000-0000000000b1'::uuid, 'P2 : bon parrain');
select is((select loyalty_balance_cents from public.loyalty_customers where id = 'f1de0000-0000-0000-0000-0000000000c1'), 620,
  'P3 : filleul : 1,20 € gagnés + 5 €');
select is((select loyalty_balance_cents from public.loyalty_customers where id = 'f1de0000-0000-0000-0000-0000000000b1'), 1700,
  'P4 : parrain : + 5 €');
insert into res values ('P5', public.fidelite_crediter_achat('f1de0000-0000-0000-0000-0000000000c1', 'ORD-C2', 'online', 4000, 300, now(), 'BS-PARR1'));
select is((select (j->>'referral_bonus_cents')::int from res where k = 'P5'), 0, 'P5 : une seule fois');
select is(
  (select count(*)::int from public.referrals
   where parrain_customer_id = 'f1de0000-0000-0000-0000-0000000000b1' and filleul_customer_id = 'f1de0000-0000-0000-0000-0000000000c1' and status = 'active'),
  1,
  'P6 : lien de parrainage enregistré'
);
insert into res values ('P7', public.fidelite_crediter_achat('f1de0000-0000-0000-0000-0000000000a2', 'ORD-H0', 'online', 0, 300, now(), 'BS-FIDH1'));
select is((select (j->>'is_first_purchase')::boolean from res where k = 'P7'), false, 'P7 : un achat à base nulle n''est pas un 1er achat payé');
select is((select referred_by_code from public.loyalty_customers where id = 'f1de0000-0000-0000-0000-0000000000a2'), null,
  'P8 : son propre code ne lie rien');

-- Mouvement de l'ancien moteur pendant la bascule : -3 € sur le cache.
update public.loyalty_customers set loyalty_balance_cents = loyalty_balance_cents - 300 where id = 'f1de0000-0000-0000-0000-0000000000b1';
insert into res values ('R5', public.fidelite_utiliser('f1de0000-0000-0000-0000-0000000000b1', 'ORD-B2', 100, 'in_store', 1000));
select is((select (j->>'balance_cents')::int from res where k = 'R5'), 1300, 'R5 : débit de l''ancien moteur répercuté sur les lots, puis 1 € utilisé');
insert into res values ('K7', public.fidelite_creer_carte('f1de0000-0000-0000-0000-0000000000b1', 300, '2026-05-01 00:00:00+02'));
select is((select loyalty_balance_cents from public.loyalty_customers where id = 'f1de0000-0000-0000-0000-0000000000b1'), 1600,
  'K7 : membre qui a déjà acheté : bonus débloqué tout de suite');
select is((select started_at from public.loyalty_cards where customer_id = 'f1de0000-0000-0000-0000-0000000000b1'), '2026-05-01 00:00:00+02'::timestamptz,
  'K8 : début d''ancienneté au choix (date d''inscription ici)');

-- ─── Retours et dette ───
select lives_ok($$select public.fidelite_crediter_achat('f1de0000-0000-0000-0000-0000000000d1', 'ORD-D1', 'online', 10000, 500)$$, 'X0 : achat de 100 € à 5 %');
select lives_ok($$select public.fidelite_utiliser('f1de0000-0000-0000-0000-0000000000d1', 'ORD-D2', 400, 'online', 1000)$$, 'X1 : 4 € utilisés');
insert into res values ('X2', public.fidelite_retour('RF-D1a', 'ORD-D1', 5000));
select is((select (j->>'earn_reversed_cents')::int from res where k = 'X2'), 250, 'X2 : retour de la moitié : 2,50 € retirés');
select is((select (j->>'debt_added_cents')::int from res where k = 'X2'), 150, 'X3 : 1 € pris sur le solde, 1,50 € en dette');
insert into res values ('X4', public.fidelite_retour('RF-D1a', 'ORD-D1', 5000));
select is((select (j->>'idempotent_skip')::boolean from res where k = 'X4'), true, 'X4 : même remboursement rejoué, ignoré');
insert into res values ('X5', public.fidelite_retour('RF-D1b', 'ORD-D1', 5000));
select is(
  (select loyalty_debt_cents from public.loyalty_customers where id = 'f1de0000-0000-0000-0000-0000000000d1'),
  400,
  'X5 : retour du reste : dette de 4 €'
);
select is(
  (select array[refunded_cents, earn_reversed_cents] from public.loyalty_purchases where order_ref = 'ORD-D1'),
  array[10000, 500],
  'X6 : achat entièrement remboursé, gain entièrement retiré'
);
select throws_like(
  $$select public.fidelite_utiliser('f1de0000-0000-0000-0000-0000000000d1', 'ORD-D9', 100, 'online')$$,
  '%insufficient_balance%', 'X7 : rien à utiliser tant que la dette court');
insert into res values ('X8', public.fidelite_crediter_achat('f1de0000-0000-0000-0000-0000000000d1', 'ORD-D3', 'online', 10000, 500));
select is(
  (select array[(j->>'debt_cents')::int, (j->>'balance_cents')::int] from res where k = 'X8'),
  array[0, 100],
  'X8 : le gain suivant (5 €) rembourse d''abord la dette (4 €)'
);
insert into res values ('X9', public.fidelite_retour('RF-D2', 'ORD-D2', 0, 400));
select is((select (j->>'spend_recredited_cents')::int from res where k = 'X9'), 400, 'X9 : cagnotte utilisée recréditée');
select is(
  (select expires_at from public.loyalty_lots where order_ref = 'ORD-D2' and source = 'spend_reversal'),
  (select expires_at from public.loyalty_lots where order_ref = 'ORD-D1' and source = 'purchase'),
  'X10 : la cagnotte recréditée garde sa fin de validité'
);
select lives_ok($$select public.fidelite_utiliser('f1de0000-0000-0000-0000-0000000000d1', 'ORD-D4', 200, 'online', 1000)$$, 'X11 : 2 € utilisés sur une commande');
select lives_ok($$select public.fidelite_crediter_achat('f1de0000-0000-0000-0000-0000000000d1', 'ORD-D4', 'online', 800, 500)$$, 'X12 : même commande : 8 € de base, 0,40 € gagnés');
insert into res values ('X13', public.fidelite_retour('RF-D4', 'ORD-D4', 800));
select is(
  (select array[(j->>'earn_reversed_cents')::int, (j->>'spend_recredited_cents')::int, (j->>'balance_cents')::int] from res where k = 'X13'),
  array[40, 200, 500],
  'X13 : retour total : gain retiré, cagnotte utilisée rendue au prorata'
);
insert into res values ('X14', public.fidelite_retour('RF-X', 'ORD-INCONNUE', 100));
select is((select j->>'reason' from res where k = 'X14'), 'unknown_order', 'X14 : commande inconnue');
select is((select count(*)::int from public.loyalty_refunds_processed where refund_ref = 'RF-X'), 0,
  'X15 : commande inconnue : rien d''enregistré, un nouvel essai reste possible');

-- ─── Expiration ───
insert into public.loyalty_lots (customer_id, source, amount_cents, remaining_cents, earned_at, expires_at, unlocked_at)
values
  ('f1de0000-0000-0000-0000-0000000000e1', 'adjustment', 300, 300, now() - interval '1 year', now() - interval '1 second', now() - interval '1 year'),
  ('f1de0000-0000-0000-0000-0000000000e1', 'adjustment', 200, 200, now() - interval '1 day', now() + interval '1 year', now() - interval '1 day'),
  ('f1de0000-0000-0000-0000-0000000000e1', 'welcome_bonus', 300, 300, now() - interval '2 years', now() - interval '1 year', null);
update public.loyalty_customers set loyalty_balance_cents = 500 where id = 'f1de0000-0000-0000-0000-0000000000e1';
select is(public.fidelite_solde_disponible('f1de0000-0000-0000-0000-0000000000e1'), 200, 'Y1 : un lot échu ne compte plus, même avant le cron');
insert into res values ('Y2', public.fidelite_expirer());
select is((select j from res where k = 'Y2'), '{"customers": 1, "expired_cents": 300}'::jsonb, 'Y2 : cron : 3 € expirés chez un client');
select is((select loyalty_balance_cents from public.loyalty_customers where id = 'f1de0000-0000-0000-0000-0000000000e1'), 200,
  'Y3 : solde à jour');
select is(
  (select count(*)::int from public.loyalty_transactions
   where customer_id = 'f1de0000-0000-0000-0000-0000000000e1' and type = 'expiry' and amount_cents = 300 and balance_after_cents = 200),
  1,
  'Y4 : ligne « expiry » au grand livre'
);
select is(
  (select remaining_cents from public.loyalty_lots where customer_id = 'f1de0000-0000-0000-0000-0000000000e1' and source = 'welcome_bonus'),
  300,
  'Y5 : un bonus encore bloqué n''expire pas'
);
insert into res values ('Y6', public.fidelite_expirer());
select is((select j from res where k = 'Y6'), '{"customers": 0, "expired_cents": 0}'::jsonb, 'Y6 : 2e passage : rien');

-- ─── Anonymisation ───
insert into public.loyalty_customers (id, phone, email, shopify_customer_id, first_name, last_name, referral_code, source, created_at)
values
  ('f1de0000-0000-0000-0000-0000000000f1', '+33611000006', 'f@example.test', 'gid://shopify/Customer/1', 'Fanny', 'Test', 'BS-FIDF1', 'online', now() - interval '4 years'),
  ('f1de0000-0000-0000-0000-0000000000f2', '+33611000007', null, null, 'Gaspard', null, 'BS-FIDG1', 'online', now() - interval '4 years');
insert into public.loyalty_cards (id, customer_id, created_at)
values ('cccccccc-0000-0000-0000-0000000000f1', 'f1de0000-0000-0000-0000-0000000000f1', now() - interval '4 years');
insert into public.loyalty_wallet_registrations (card_id, device_library_id, push_token)
values ('cccccccc-0000-0000-0000-0000000000f1', 'device-f1', 'push-f1');
insert into public.loyalty_purchases (customer_id, order_ref, channel, eligible_cents, purchased_at)
values ('f1de0000-0000-0000-0000-0000000000f2', 'ORD-G1', 'in_store', 2000, now() - interval '1 year');

insert into res values ('Z1', public.fidelite_anonymiser());
select is((select (j->>'customers')::int from res where k = 'Z1'), 1, 'Z1 : un seul client sans achat depuis 3 ans');
select is(
  (select phone = 'anonyme:' || id::text and email is null and shopify_customer_id is null
          and first_name = 'Anonyme' and last_name is null and anonymized_at is not null
   from public.loyalty_customers where id = 'f1de0000-0000-0000-0000-0000000000f1'),
  true,
  'Z2 : téléphone, e-mail, nom et lien Shopify effacés'
);
select is(
  (select status from public.loyalty_cards where customer_id = 'f1de0000-0000-0000-0000-0000000000f1'),
  'blocked',
  'Z3 : carte bloquée'
);
select is(
  (select count(*)::int from public.loyalty_wallet_registrations where card_id = 'cccccccc-0000-0000-0000-0000000000f1'),
  0,
  'Z4 : appareils Wallet supprimés'
);
select is((select anonymized_at from public.loyalty_customers where id = 'f1de0000-0000-0000-0000-0000000000f2'), null,
  'Z5 : un achat il y a 1 an : gardé');
insert into res values ('Z6', public.fidelite_anonymiser());
select is((select (j->>'customers')::int from res where k = 'Z6'), 0, 'Z6 : 2e passage : rien');
select throws_like(
  $$select public.fidelite_creer_carte('f1de0000-0000-0000-0000-0000000000f1')$$,
  '%customer_anonymized%', 'Z7 : pas de carte pour un client anonymisé');

-- ─── Contraintes ───
select throws_ok(
  $$update public.loyalty_customers set loyalty_debt_cents = -1 where id = 'f1de0000-0000-0000-0000-0000000000a1'$$,
  '23514', null, 'C1 : dette négative refusée');

select * from finish();
rollback;
