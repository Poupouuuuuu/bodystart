-- ============================================================
-- supabase/tests/loyalty_referral_bs.test.sql
-- pgTAP : migration 00021 (parrainage, ancien code BS-, décision du 14/12).
-- Lancé en CI via .github/workflows/pgtap.yml.
--
-- Le filleul qui a eu la remise de l'ancien code BS- de son parrain sur sa
-- 1re commande ne touche pas les 5 € de parrainage ; le parrain les touche.
-- Sans cette remise (code donné à l'inscription, autre code de réduction),
-- les deux touchent 5 €.
-- ============================================================

begin;

select plan(13);

-- ─── Fonction et droits ───
select is(
  (select count(*)::int from pg_proc where proname = 'fidelite_crediter_achat' and pronamespace = 'public'::regnamespace),
  1,
  'B1 : une seule version de fidelite_crediter_achat (l''ancienne est supprimée)'
);
select is(
  has_function_privilege('service_role',
    'public.fidelite_crediter_achat(uuid, text, text, integer, integer, timestamptz, text, uuid, integer, text[], integer, integer, integer)', 'execute'),
  true,
  'B2 : service_role peut l''appeler'
);
select is(
  (select bool_or(has_function_privilege(r,
     'public.fidelite_crediter_achat(uuid, text, text, integer, integer, timestamptz, text, uuid, integer, text[], integer, integer, integer)', 'execute'))
   from unnest(array['anon', 'authenticated']) r),
  false,
  'B3 : ni anon ni authenticated'
);

-- ─── Données ───
insert into public.loyalty_customers (id, phone, first_name, referral_code, referred_by_code, source, has_first_purchase, first_purchase_at, loyalty_balance_cents)
values
  ('b5000000-0000-0000-0000-0000000000a0', '+33612000001', 'Paul',  'BS-PARR2', null,       'in_store', true,  '2026-03-01', 0),
  ('b5000000-0000-0000-0000-0000000000a1', '+33612000002', 'Fanny', 'BS-FILF1', null,       'online',   false, null,         0),
  ('b5000000-0000-0000-0000-0000000000a2', '+33612000003', 'Gaby',  'BS-FILF2', 'BS-PARR2', 'online',   false, null,         0),
  ('b5000000-0000-0000-0000-0000000000a3', '+33612000004', 'Iris',  'BS-FILF3', 'BS-PARR2', 'in_store', false, null,         0),
  ('b5000000-0000-0000-0000-0000000000a4', '+33612000005', 'Jules', 'BS-FILF4', null,       'online',   false, null,         0);

create temp table res (k text primary key, j jsonb);

-- Code BS- saisi au paiement en ligne (casse différente) : remise de 10 € eue.
insert into res values ('B4', public.fidelite_crediter_achat(
  'b5000000-0000-0000-0000-0000000000a1', 'ORD-BS1', 'online', 6000, 300, now(), 'BS-PARR2',
  p_discount_codes => array['bs-parr2']));
select is(
  (select array[(j->>'referral_bonus_cents')::int, (j->>'referee_bonus_cents')::int] from res where k = 'B4'),
  array[500, 0],
  'B4 : remise BS- eue : 5 € au parrain, rien au filleul'
);
select is((select (j->>'referee_had_bs_discount')::boolean from res where k = 'B4'), true, 'B5 : remise BS- détectée');
select is((select loyalty_balance_cents from public.loyalty_customers where id = 'b5000000-0000-0000-0000-0000000000a1'), 180,
  'B6 : filleul : seulement 1,80 € gagnés sur 60 €');
select is((select loyalty_balance_cents from public.loyalty_customers where id = 'b5000000-0000-0000-0000-0000000000a0'), 500,
  'B7 : parrain : + 5 €');
select is(
  (select count(*)::int from public.referrals
   where parrain_customer_id = 'b5000000-0000-0000-0000-0000000000a0' and filleul_customer_id = 'b5000000-0000-0000-0000-0000000000a1' and status = 'active'),
  1,
  'B8 : lien de parrainage enregistré quand même'
);

-- Code donné à l'inscription, autre code au paiement : pas de remise BS-.
insert into res values ('B9', public.fidelite_crediter_achat(
  'b5000000-0000-0000-0000-0000000000a2', 'ORD-BS2', 'online', 6000, 300,
  p_discount_codes => array['NOEL10']));
select is(
  (select array[(j->>'referral_bonus_cents')::int, (j->>'referee_bonus_cents')::int] from res where k = 'B9'),
  array[500, 500],
  'B9 : sans remise BS- : 5 € chacun'
);
select is((select loyalty_balance_cents from public.loyalty_customers where id = 'b5000000-0000-0000-0000-0000000000a2'), 680,
  'B10 : filleul : 1,80 € + 5 €');

-- Code donné à l'inscription ET remise BS- appliquée en caisse.
insert into res values ('B11', public.fidelite_crediter_achat(
  'b5000000-0000-0000-0000-0000000000a3', 'ORD-BS3', 'in_store', 6000, 300,
  p_discount_codes => array['NOEL10', ' BS-PARR2 ']));
select is((select (j->>'referee_bonus_cents')::int from res where k = 'B11'), 0, 'B11 : remise BS- en caisse : rien au filleul');

-- Sans liste de codes (appel d'avant 00021) : comportement de 00020.
insert into res values ('B12', public.fidelite_crediter_achat(
  'b5000000-0000-0000-0000-0000000000a4', 'ORD-BS4', 'online', 6000, 300, now(), 'BS-PARR2'));
select is((select (j->>'referee_bonus_cents')::int from res where k = 'B12'), 500, 'B12 : sans codes transmis : 5 € au filleul');

select is((select loyalty_balance_cents from public.loyalty_customers where id = 'b5000000-0000-0000-0000-0000000000a0'), 2000,
  'B13 : parrain : 5 € par filleul, 4 filleuls');

select * from finish();
rollback;
