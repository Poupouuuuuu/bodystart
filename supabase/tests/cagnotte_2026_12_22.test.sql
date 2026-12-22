-- ============================================================
-- pgTAP : migration 00025 (cagnotte, règle du 22/12/2026).
-- Lancé en CI via .github/workflows/pgtap.yml.
-- ============================================================
begin;
select plan(47);

create function pg_temp.solde(c text) returns integer language sql as
  $$select loyalty_balance_cents from public.loyalty_customers where first_name = c$$;
create function pg_temp.dette(c text) returns integer language sql as
  $$select loyalty_debt_cents from public.loyalty_customers where first_name = c$$;
create function pg_temp.client(c text) returns uuid language sql as
  $$select id from public.loyalty_customers where first_name = c$$;
create function pg_temp.achat(c text, ref text, cents integer, taux integer default 300, code text default null, codes text[] default null) returns jsonb language sql as
  $$select public.fidelite_crediter_achat(pg_temp.client(c), ref, 'online', cents, taux, now(), code, p_discount_codes => codes)$$;

insert into public.loyalty_customers (phone, first_name, referral_code, referred_by_code, source, has_first_purchase, loyalty_balance_cents) values
  ('+33622000001', 'Vieux',   'BS-VIEUX', null,       'online', true,  2850),
  ('+33622000002', 'Filleul', 'BS-FILLE', 'BS-VIEUX', 'online', true,  0),
  ('+33622000003', 'Pierre',  'BS-PIERR', null,       'online', false, 0);

-- ─── Droits ───
select is((select bool_or(has_function_privilege('service_role', 'public.' || f, 'execute')) from unnest(array[
  'fidelite_reconcilier(uuid)', 'fidelite_reprendre_lot(uuid, integer, text, text)']) f), false, 'D1 : fonctions internes fermées à tous');
select is((select bool_and(has_function_privilege('service_role', 'public.' || f, 'execute')) from unnest(array[
  'fidelite_utiliser_bon(uuid, text, integer, text)', 'fidelite_ouvrir()', 'fidelite_releve()']) f), true, 'D2 : le site peut appeler les autres');
select is((select bool_or(has_function_privilege(r, 'public.' || f, 'execute')) from unnest(array['anon', 'authenticated']) r, unnest(array[
  'fidelite_utiliser_bon(uuid, text, integer, text)', 'fidelite_ouvrir()', 'fidelite_releve()']) f), false, 'D3 : jamais un visiteur');
select is((select bool_or(has_table_privilege(r, 'public.' || t, 'select')) from unnest(array['anon', 'authenticated']) r, unnest(array[
  'fidelite_etat', 'fidelite_releves']) t), false, 'D4 : tables fermées aux visiteurs');

-- ─── Ouverture ───
select is((public.fidelite_ouvrir()->>'filleuls')::int, 1, 'O1 : un filleul déjà rattaché');
select is((public.fidelite_ouvrir()->>'deja_ouverte')::boolean, true, 'O2 : une seule ouverture');
select is(pg_temp.solde('Vieux'), 2850, 'O3 : ancien solde intact');
select is((select expires_at from public.loyalty_lots where customer_id = pg_temp.client('Vieux')), 'infinity'::timestamptz, 'O4 : sans fin de validité');
select is((select count(*)::int from public.loyalty_cards), 3, 'O5 : chaque membre a sa fiche');
select is((select count(*)::int from public.loyalty_lots where source = 'welcome_bonus'), 0, 'O6 : aucun bonus à l''ouverture');

-- ─── Parole tenue : 5 % à vie ───
select is((pg_temp.achat('Filleul', 'F1', 10000)->>'commission_cents')::int, 500, 'V1 : 5 % de 100 € au parrain');
select is(pg_temp.solde('Vieux'), 3350, 'V2 : ajoutés à son solde');
select is(pg_temp.solde('Filleul'), 600, 'V3 : filleul : 3 € gagnés + 3 € de 1er achat, pas de parrainage');
select is((pg_temp.achat('Filleul', 'F2', 5000)->>'commission_cents')::int, 250, 'V4 : à chaque achat');
select is((select expires_at < 'infinity' from public.loyalty_lots where source = 'commission' limit 1), true, 'V5 : gagnés après l''ouverture : règles du jour');

-- ─── Bons ───
select is((public.fidelite_utiliser_bon(pg_temp.client('Vieux'), 'B1', 1000, 'in_store')->>'debt_added_cents')::int, 0, 'B1 : bon de 10 € couvert');
select is((select sum(remaining_cents)::int from public.loyalty_lots where customer_id = pg_temp.client('Vieux') and source = 'commission'), 0, 'B2 : la cagnotte qui expire part d''abord');
select is((select remaining_cents from public.loyalty_lots where customer_id = pg_temp.client('Vieux') and source = 'carryover'), 2600, 'B3 : l''ancien solde ensuite (7,50 € + 2,50 €)');
select is((public.fidelite_utiliser_bon(pg_temp.client('Vieux'), 'B1', 1000, 'in_store')->>'idempotent_skip')::boolean, true, 'B4 : commande rejouée, ignorée');
select is((public.fidelite_utiliser_bon(pg_temp.client('Pierre'), 'B5', 500, 'online')->>'debt_added_cents')::int, 500, 'B5 : solde vide : jamais refusé, mis en dette');
select is(pg_temp.solde('Pierre'), 0, 'B6 : solde jamais négatif');

-- ─── Bon rendu : chaque part revient dans son lot ───
select is((public.fidelite_retour('RB1', 'B1', 0, 1000)->>'spend_recredited_cents')::int, 1000, 'R1 : bon rendu');
select is((select array[(select remaining_cents from public.loyalty_lots where customer_id = pg_temp.client('Vieux') and source = 'carryover'),
  (select sum(remaining_cents)::int from public.loyalty_lots where customer_id = pg_temp.client('Vieux') and source = 'commission')]), array[2850, 750], 'R2 : ancien solde et cagnotte récente comme avant');
select is((select count(*)::int from public.loyalty_lots where source = 'spend_reversal'), 0, 'R3 : pas de nouveau lot, l''ancien solde n''expire toujours pas');
select is((public.fidelite_retour('RB1', 'B1', 0, 1000)->>'idempotent_skip')::boolean, true, 'R4 : remboursement rejoué, ignoré');
select is((public.fidelite_retour('RB5', 'B5', 0, 500)->>'debt_cents')::int, 0, 'R5 : bon en dette rendu : la dette s''efface');
select is(pg_temp.solde('Pierre'), 0, 'R6 : rien de plus');

-- ─── Remboursement de l'achat d'un filleul à vie ───
select is((public.fidelite_retour('RF1', 'F1', 5000)->>'bonus_reversed_cents')::int, 250, 'C1 : moitié remboursée : moitié des 5 % reprise, bonus gardé');
select is(pg_temp.solde('Vieux'), 3350, 'C2 : parrain : 28,50 € + 2,50 € + 2,50 €');
select is((public.fidelite_retour('RF1b', 'F1', 5000)->>'bonus_reversed_cents')::int, 550, 'C3 : le reste remboursé : les 5 % et les 3 € repris');
select is(pg_temp.solde('Filleul'), 150, 'C4 : filleul : il reste le gain du 2e achat');

-- ─── Parrainage à 5 € + 5 € ───
insert into public.loyalty_customers (phone, first_name, referral_code, source, has_first_purchase) values
  ('+33622000011', 'Neuf',   'BS-NEUF1', 'online', false),
  ('+33622000012', 'Petit',  'BS-PETIT', 'online', false),
  ('+33622000013', 'Remise', 'BS-REMIS', 'online', false),
  ('+33622000014', 'Seul',   'BS-SEUL1', 'online', false);
select is((pg_temp.achat('Neuf', 'N1', 6000, 300, 'BS-PIERR')->>'referee_bonus_cents')::int, 500, 'P1 : 60 € pile : 5 € au filleul');
select is(pg_temp.solde('Neuf'), 680, 'P2 : 1,80 € + 5 €, à la place des 3 €');
select is(pg_temp.solde('Pierre'), 500, 'P3 : 5 € au parrain');
select is((pg_temp.achat('Neuf', 'N2', 9000, 300, 'BS-PIERR')->>'commission_cents')::int, 0, 'P4 : pas de 5 % pour un nouveau filleul');
select is(pg_temp.solde('Pierre'), 500, 'P5 : une seule fois');
select is((pg_temp.achat('Petit', 'N3', 5999, 300, 'BS-PIERR')->>'referee_bonus_cents')::int, 0, 'P6 : 59,99 € : pas de parrainage');
select is(pg_temp.solde('Petit'), 479, 'P7 : 1,79 € + 3 € de 1er achat');
select is((pg_temp.achat('Remise', 'N4', 6000, 300, 'BS-PIERR', array['bs-pierr'])->>'welcome_bonus_unlocked_cents')::int, 0, 'P8 : 10 € de remise BS- déjà eus : ni 5 € ni 3 €');
select is(pg_temp.solde('Pierre'), 1000, 'P9 : son parrain touche ses 5 €');
select is((pg_temp.achat('Seul', 'N5', 6000, 300, 'BS-SEUL1')->>'referrer_id'), null, 'P10 : son propre code ne donne rien');
select is(pg_temp.solde('Seul'), 480, 'P11 : 1,80 € + 3 €');
select is((public.fidelite_retour('RN1', 'N1', 6000)->>'bonus_reversed_cents')::int, 1000, 'P12 : 1er achat remboursé en entier : 5 € + 5 € repris');
select is(array[pg_temp.solde('Neuf'), pg_temp.solde('Pierre')], array[270, 500], 'P13 : chacun retrouve son solde sans ce parrainage');

-- ─── Relevé et cohérence ───
select is((public.fidelite_releve()->>'solde_cents')::int, (select sum(loyalty_balance_cents)::int from public.loyalty_customers), 'S1 : total du relevé = total des soldes');
select is((select sum((g->>'restant_cents')::int)::int from jsonb_array_elements(public.fidelite_releve()->'gains') g), (public.fidelite_releve()->>'solde_cents')::int, 'S2 : le détail par origine tombe sur le total');
select is((select count(*)::int from public.loyalty_customers c where c.loyalty_balance_cents <> public.fidelite_solde_disponible(c.id)), 0, 'S3 : chaque solde = la somme de ses lots');

select * from finish();
rollback;
