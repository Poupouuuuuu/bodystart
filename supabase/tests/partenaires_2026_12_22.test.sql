-- pgTAP : migration 00028 (programme partenaires). Lancé en CI via pgtap.yml.
begin;
select plan(28);
insert into public.loyalty_customers (id, phone, first_name, referral_code, source, shopify_customer_id) values
  ('e0000000-0000-0000-0000-000000000001', '+33655100001', 'Coach', 'BS-PCOA1', 'online', 'gid://shopify/Customer/21'),
  ('e0000000-0000-0000-0000-000000000002', '+33655100002', 'Vie', 'BS-PCOA2', 'online', 'gid://shopify/Customer/22');
insert into public.partenaires (id, prenom, genre, email, code, statut, correction_cents, correction_motif, taux_min_bp) values
  ('f0000000-0000-0000-0000-000000000001', 'Coach', 'coach', 'coach@exemple.invalid', 'COACH', 'valide', 1095, 'Commandes 1588 et 1589', 500),
  ('f0000000-0000-0000-0000-000000000002', 'Vie', 'coach', 'vie@exemple.invalid', 'VIE', 'valide', 0, null, 1000);
create function pg_temp.vendre(p text, ref text, base integer, le timestamptz) returns jsonb language sql as
  $$select public.partenaire_crediter(('f0000000-0000-0000-0000-00000000000' || p)::uuid, ref, base, le, 'in_store')$$;
create function pg_temp.solde(p text) returns integer language sql as
  $$select loyalty_balance_cents from public.loyalty_customers where id = ('e0000000-0000-0000-0000-00000000000' || p)::uuid$$;

select is((pg_temp.vendre('1', 'P0', 1000, '2027-01-05 12:00+01')->>'raison'), 'inactif', 'P1 : sans accord accepté, rien');
select is((public.partenaire_activer('f0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 'gid://d/1', 1, repeat('Accord ', 40), '{"nom":"Coach Test","adresse":"1 rue","pays":"France"}', 'coach@exemple.invalid')->>'active')::boolean, true, 'P2 : accord accepté, actif');
select is(pg_temp.solde('1'), 1095, 'P3 : commission due avant le programme versée');
select is((public.partenaire_activer('f0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 'gid://d/1', 1, repeat('Accord ', 40), '{}', 'x')->>'active')::boolean, false, 'P4 : accepté deux fois, une seule preuve');
select is(pg_temp.solde('1'), 1095, 'P5 : et versée une seule fois');
select is((select count(*)::int from public.partenaire_accords), 1, 'P6 : une preuve gardée');

select is((pg_temp.vendre('1', 'P1', 60000, '2027-01-10 12:00+01')->>'commission_cents')::int, 3000, 'P7 : 5 % ; la vente qui atteint 600 € est au taux d''avant');
select is((pg_temp.vendre('1', 'P1', 60000, '2027-01-10 12:00+01')->>'raison'), 'deja_vue', 'P8 : rejeu sans effet');
select is((pg_temp.vendre('1', 'P2', 90000, '2027-02-10 12:00+01')->>'commission_cents')::int, 6300, 'P9 : 7 % ensuite');
select is((pg_temp.vendre('1', 'P3', 1999, '2027-02-11 12:00+01')->>'commission_cents')::int, 199, 'P10 : 10 % dès 1 500 €, arrondi inférieur');
select is((pg_temp.vendre('1', 'P4', 10000, '2027-04-20 12:00+02')->>'taux_bp')::int, 700, 'P11 : la vente de janvier sort des 3 mois');
select is((pg_temp.vendre('1', 'P5', 10000, '2027-08-20 12:00+02')->>'taux_bp')::int, 500, 'P12 : retour à 5 %');
select is(pg_temp.solde('1'), 1095 + 3000 + 6300 + 199 + 700 + 500, 'P13 : tout dans la même cagnotte');
select is((select expires_at from public.loyalty_lots where order_ref = 'P1' and source = 'partner'), '2029-01-01 00:00+01'::timestamptz, 'P14 : valable jusqu''au 31/12 de l''année suivante');

select is((public.partenaire_retour('P2', 45000)->>'repris_cents')::int, 3150, 'P15 : remboursement partiel, au prorata');
select is((public.partenaire_retour('P2', 45000)->>'repris_cents')::int, 0, 'P16 : rejoué, rien de plus');
select is((public.partenaire_retour('P2', 90000)->>'repris_cents')::int, 3150, 'P17 : puis total');
select is((public.partenaire_retour('INCONNUE', 100)->>'repris_cents')::int, 0, 'P18 : commande d''un autre, rien');
select is(pg_temp.solde('1'), 1095 + 3000 + 199 + 700 + 500, 'P19 : solde juste après les retours');
select is(public.partenaire_total_3_mois('f0000000-0000-0000-0000-000000000001', '2027-03-01'), 61999, 'P20 : une vente remboursée ne compte plus pour le taux');

select public.partenaire_activer('f0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000002', 'gid://d/2', 1, repeat('Accord ', 40), '{"nom":"Vie"}', 'vie@exemple.invalid');
select is((pg_temp.vendre('2', 'V1', 7812, '2027-01-10 12:00+01')->>'commission_cents')::int, 781, 'P21 : taux minimum de 10 % tenu dès la première vente');

select public.fidelite_utiliser_bon('e0000000-0000-0000-0000-000000000001', 'BON1', 500, 'in_store');
select is((select array[credite_cents, utilise_cents] from public.partenaire_export(extract(year from now())::int) where code = 'COACH')::bigint[] is not null, true, 'P22 : export de l''année');
select is((select sum(credite_cents)::int from public.partenaire_export(2027) where code = 'COACH'), 3000 + 199 + 700 + 500 + case when extract(year from now() at time zone 'Europe/Paris') = 2027 then 1095 else 0 end, 'P23 : crédits nets des reprises');
select is((select count(*)::int from jsonb_array_elements(public.fidelite_releve()->'gains') g where g->>'origine' = 'partenaire') > 0, true, 'P24 : origine à part dans le relevé');
select throws_like($$insert into public.partenaires (prenom, genre, email, code) values ('X', 'coach', 'coach@exemple.invalid', 'AUTRE')$$, '%idx_partenaires_email%', 'P25 : un partenaire par e-mail');
select throws_like($$insert into public.partenaires (prenom, genre, email, code) values ('X', 'coach', 'x@exemple.invalid', 'COACH')$$, '%idx_partenaires_code%', 'P26 : un code n''a qu''un partenaire');
select is(has_table_privilege('anon', 'public.partenaires', 'select') or has_table_privilege('authenticated', 'public.partenaire_ventes', 'select')
  or has_function_privilege('authenticated', 'public.partenaire_crediter(uuid, text, integer, timestamptz, text)', 'execute'), false, 'P27 : jamais un visiteur');
select is((select array[total_3_mois_cents, ventes, commission_cents] from public.partenaire_liste() where code = 'VIE')::bigint[] is not null, true, 'P28 : liste de l''équipe');
select * from finish();
rollback;
