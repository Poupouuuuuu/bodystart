-- ============================================================
-- supabase/tests/loyalty_refund_cumul.test.sql
-- pgTAP : migration 00023 (retours par part cumulée).
-- Lancé en CI via .github/workflows/pgtap.yml.
--
-- Couvre : droits, remboursement partiel au prorata (base payée en partie en
-- carte cadeau), rejeu ignoré, remboursements livrés dans le désordre, dette
-- quand la cagnotte gagnée est déjà utilisée, annulation (tout retiré),
-- cagnotte utilisée rendue au prorata même à base nulle, commande inconnue
-- (annulée avant paiement) sans écriture.
-- ============================================================

begin;

select plan(20);

select has_function('public', 'fidelite_retour_cumul', array['text', 'text', 'integer', 'integer'],
  'C1 : fonction fidelite_retour_cumul');
select is(has_function_privilege('service_role', 'public.fidelite_retour_cumul(text, text, integer, integer)', 'execute'), true,
  'C2 : service_role peut l''appeler');
select is(
  (select bool_or(has_function_privilege(r, 'public.fidelite_retour_cumul(text, text, integer, integer)', 'execute'))
   from unnest(array['anon', 'authenticated']) r),
  false,
  'C3 : anon et authenticated ne peuvent pas l''appeler'
);

-- Rémi : a déjà acheté (pas de bonus en jeu), carte sans bonus.
insert into public.loyalty_customers (id, phone, first_name, referral_code, source, has_first_purchase, first_purchase_at, loyalty_balance_cents)
values ('c0110000-0000-0000-0000-0000000000a1', '+33614000001', 'Rémi', 'BS-CUMR1', 'online', true, '2026-06-01', 0);
select public.fidelite_creer_carte('c0110000-0000-0000-0000-0000000000a1', 0);

-- ORD-R1 : 100 € de produits dont 40 € payés en carte cadeau, base 60 €, 10 % : 6 € gagnés.
select public.fidelite_crediter_achat('c0110000-0000-0000-0000-0000000000a1', 'ORD-R1', 'online', 6000, 1000);

create temp table res (k text primary key, j jsonb);

-- Remboursement d'un quart des produits : un quart de la base (15 €), 1,50 € retirés.
insert into res values ('C4', public.fidelite_retour_cumul('RF-R1a', 'ORD-R1', 2500, 10000));
select is((select (j->>'refunded_eligible_cents')::int from res where k = 'C4'), 1500,
  'C4 : un quart des produits remboursé = un quart de la base');
select is((select (j->>'earn_reversed_cents')::int from res where k = 'C4'), 150,
  'C5 : cagnotte gagnée retirée au prorata (6 € × 1/4)');

insert into res values ('C6', public.fidelite_retour_cumul('RF-R1a', 'ORD-R1', 2500, 10000));
select is((select (j->>'idempotent_skip')::boolean from res where k = 'C6'), true, 'C6 : même remboursement rejoué, ignoré');
select is((select refunded_cents from public.loyalty_purchases where order_ref = 'ORD-R1'), 1500,
  'C7 : rien de plus retiré après le rejeu');

-- 4 € de cagnotte utilisés sur une autre commande (ORD-R2, 20 € de produits,
-- payée pour le reste en carte cadeau : base nulle). Reste 0,50 €.
select public.fidelite_utiliser('c0110000-0000-0000-0000-0000000000a1', 'ORD-R2', 400, 'online', 2000);
select public.fidelite_crediter_achat('c0110000-0000-0000-0000-0000000000a1', 'ORD-R2', 'online', 0, 1000);

-- Le 3e remboursement arrive avant le 2e : part cumulée 3/4, cible 45 €.
insert into res values ('C8', public.fidelite_retour_cumul('RF-R1c', 'ORD-R1', 7500, 10000));
select is((select (j->>'debt_added_cents')::int from res where k = 'C8'), 0,
  'C8 : bon rendu d''abord : il couvre la reprise, pas de dette (22/12)');
select is((select refunded_cents from public.loyalty_purchases where order_ref = 'ORD-R1'), 4500,
  'C9 : base remboursée = 3/4 de 60 €');

-- Le 2e arrive en retard (part cumulée 1/2, déjà dépassée) : rien de plus.
insert into res values ('C10', public.fidelite_retour_cumul('RF-R1b', 'ORD-R1', 5000, 10000));
select is((select (j->>'earn_reversed_cents')::int from res where k = 'C10'), 0,
  'C10 : remboursement en retard, déjà couvert par la part cumulée : rien retiré');
select is((select count(*)::int from public.loyalty_refunds_processed where refund_ref = 'RF-R1b'), 1,
  'C11 : mais bien noté comme traité');

-- Annulation : tout est retiré.
insert into res values ('C12', public.fidelite_retour_cumul('annulation-ORD-R1', 'ORD-R1', 10000, 10000));
select is(
  (select row(refunded_cents, earn_reversed_cents)::text from public.loyalty_purchases where order_ref = 'ORD-R1'),
  row(6000, 600)::text,
  'C12 : annulation : toute la base et tout le gain retirés'
);
select is((select loyalty_debt_cents from public.loyalty_customers where id = 'c0110000-0000-0000-0000-0000000000a1'), 400,
  'C13 : dette de 4 € (1,50 € de plus)');

-- ORD-R2 (base nulle) : moitié puis totalité remboursées, la cagnotte utilisée revient au prorata.
insert into res values ('C14', public.fidelite_retour_cumul('RF-R2a', 'ORD-R2', 1000, 2000));
select is((select (j->>'spend_recredited_cents')::int from res where k = 'C14'), 200,
  'C14 : moitié remboursée : moitié de la cagnotte utilisée rendue, même à base nulle');
insert into res values ('C15', public.fidelite_retour_cumul('RF-R2b', 'ORD-R2', 2000, 2000));
select is((select reversed_cents from public.loyalty_order_spends where order_ref = 'ORD-R2'), 400,
  'C15 : totalité remboursée : les 4 € utilisés rendus');
select is((select loyalty_debt_cents from public.loyalty_customers where id = 'c0110000-0000-0000-0000-0000000000a1'), 0,
  'C16 : la cagnotte rendue a d''abord remboursé la dette');

-- Commande inconnue du moteur (annulée avant paiement : jamais créditée).
insert into res values ('C17', public.fidelite_retour_cumul('annulation-ORD-X', 'ORD-X', 5000, 5000));
select is((select j->>'reason' from res where k = 'C17'), 'unknown_order', 'C17 : commande jamais créditée : inconnue');
select is((select count(*)::int from public.loyalty_refunds_processed where order_ref = 'ORD-X'), 0,
  'C18 : rien n''est écrit pour elle');

select throws_like($$select public.fidelite_retour_cumul('RF-Z', 'ORD-R1', -1, 10000)$$,
  '%p_refunded_products_cents must be >= 0%', 'C19 : part négative refusée');
select throws_like($$select public.fidelite_retour_cumul(' ', 'ORD-R1', 0, 10000)$$,
  '%p_refund_ref is required%', 'C20 : référence de remboursement obligatoire');

select * from finish();
rollback;
