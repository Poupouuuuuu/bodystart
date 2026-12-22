-- ============================================================
-- supabase/tests/loyalty_reprise_cartes.test.sql
-- pgTAP : migration 00024 (reprise des membres actuels : une carte pour
-- chacun, solde repris, bonus au choix).
-- Lancé en CI via .github/workflows/pgtap.yml.
-- ============================================================

begin;

select plan(17);

select has_function('public', 'fidelite_reprise_soldes', array['integer', 'text'], 'G1 : fidelite_reprise_soldes(integer, text)');
select hasnt_function('public', 'fidelite_reprise_soldes', array[]::text[], 'G2 : l''ancienne version sans paramètre n''existe plus');
select is(has_function_privilege('service_role', 'public.fidelite_reprise_soldes(integer, text)', 'execute'), true,
  'G3 : service_role peut l''appeler');
select is(
  (select bool_or(has_function_privilege(r, 'public.fidelite_reprise_soldes(integer, text)', 'execute'))
   from unnest(array['anon', 'authenticated']) r),
  false,
  'G4 : anon et authenticated ne peuvent pas l''appeler'
);
select throws_like($$select public.fidelite_reprise_soldes(null, 'lancement')$$,
  '%p_bonus_cents must be >= 0%', 'G5 : bonus obligatoire (décision de l''utilisateur)');
select throws_like($$select public.fidelite_reprise_soldes(300, 'aujourd''hui')$$,
  '%p_anciennete must be inscription or lancement%', 'G6 : ancienneté obligatoire, deux choix');

-- Membres actuels : Marc (10 € de cagnotte, a déjà acheté), Nora (rien, n'a
-- jamais acheté), Omar (anonymisé).
insert into public.loyalty_customers (id, phone, first_name, referral_code, source, has_first_purchase, first_purchase_at, loyalty_balance_cents, created_at, anonymized_at)
values
  ('9e910000-0000-0000-0000-0000000000a1', '+33615000001', 'Marc', 'BS-REPM1', 'in_store', true, '2025-04-01', 1200, '2025-03-01 10:00:00+01', null),
  ('9e910000-0000-0000-0000-0000000000b1', '+33615000002', 'Nora', 'BS-REPN1', 'online', false, null, 0, '2026-05-01 10:00:00+02', null),
  ('9e910000-0000-0000-0000-0000000000c1', 'anonyme:9e910000-0000-0000-0000-0000000000c1', 'Anonyme', 'BS-REPO1', 'online', true, '2023-01-01', 0, '2023-01-01 10:00:00+01', now());

create temp table res (k text primary key, j jsonb);

insert into res values ('G7', public.fidelite_reprise_soldes(300, 'inscription'));
select is(
  (select j from res where k = 'G7'),
  '{"members": 2, "cards_created": 2, "carried_over_customers": 1, "carried_over_cents": 1200, "welcome_bonus_given": 2}'::jsonb,
  'G7 : deux membres, deux cartes, un solde repris, deux bonus'
);
select is((select started_at from public.loyalty_cards where customer_id = '9e910000-0000-0000-0000-0000000000a1'),
  '2025-03-01 10:00:00+01'::timestamptz, 'G8 : ancienneté depuis l''inscription');
select is((select loyalty_balance_cents from public.loyalty_customers where id = '9e910000-0000-0000-0000-0000000000a1'), 1500,
  'G9 : Marc : 12 € repris + bonus de 3 € débloqué (il a déjà acheté)');
select is(
  (select array_agg(source || ':' || amount_cents order by source) from public.loyalty_lots
   where customer_id = '9e910000-0000-0000-0000-0000000000a1' and unlocked_at is not null),
  array['carryover:1200', 'welcome_bonus:300'],
  'G10 : Marc : un lot repris, un lot de bonus'
);
select is(
  (select row(count(*), bool_and(unlocked_at is null))::text from public.loyalty_lots
   where customer_id = '9e910000-0000-0000-0000-0000000000b1' and source = 'welcome_bonus'),
  row(1, true)::text,
  'G11 : Nora : bonus créé, bloqué jusqu''à son 1er achat'
);
select is((select count(*)::int from public.loyalty_cards where customer_id = '9e910000-0000-0000-0000-0000000000c1'), 0,
  'G12 : membre anonymisé : pas de carte');

insert into res values ('G13', public.fidelite_reprise_soldes(300, 'inscription'));
select is(
  (select j from res where k = 'G13'),
  '{"members": 2, "cards_created": 0, "carried_over_customers": 0, "carried_over_cents": 0, "welcome_bonus_given": 0}'::jsonb,
  'G13 : rejouée : ni carte, ni solde, ni bonus de plus'
);
select is((select count(*)::int from public.loyalty_lots where customer_id = '9e910000-0000-0000-0000-0000000000a1'), 2,
  'G14 : Marc : toujours deux lots');

-- Bonus refusé et ancienneté au lancement, pour un membre arrivé après.
insert into public.loyalty_customers (id, phone, first_name, referral_code, source, has_first_purchase, first_purchase_at, loyalty_balance_cents, created_at)
values ('9e910000-0000-0000-0000-0000000000d1', '+33615000004', 'Pia', 'BS-REPP1', 'online', true, '2024-02-01', 0, '2024-01-01 10:00:00+01');
insert into res values ('G15', public.fidelite_reprise_soldes(0, 'lancement'));
select is((select started_at from public.loyalty_cards where customer_id = '9e910000-0000-0000-0000-0000000000d1'), now(),
  'G15 : ancienneté depuis le jour de la reprise');
select is((select count(*)::int from public.loyalty_lots where customer_id = '9e910000-0000-0000-0000-0000000000d1'), 0,
  'G16 : bonus à 0 : aucun lot');
select is(
  (select row((j->>'cards_created')::int, (j->>'welcome_bonus_given')::int)::text from res where k = 'G15'),
  row(1, 0)::text,
  'G17 : une carte créée, aucun bonus donné'
);

select * from finish();
rollback;
