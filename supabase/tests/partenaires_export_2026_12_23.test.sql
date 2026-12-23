-- pgTAP : migration 00030 (export annuel, une ligne par personne). Lancé en CI via pgtap.yml.
-- Cas trouvé par Gestion : AAA arrêté, puis AAB ouvert pour la même personne.
begin;
select plan(9);
insert into public.loyalty_customers (id, phone, first_name, referral_code, source) values
  ('e2000000-0000-0000-0000-000000000001', '+33655300001', 'Deux', 'BS-PDEU1', 'online'),
  ('e2000000-0000-0000-0000-000000000002', '+33655300002', 'Seul', 'BS-PSEU1', 'online');
insert into public.partenaires (id, prenom, genre, email, code, statut, created_at) values
  ('f2000000-0000-0000-0000-000000000001', 'Deux', 'coach', 'deux@exemple.invalid', 'AAA', 'valide', now() - interval '2 days'),
  ('f2000000-0000-0000-0000-000000000003', 'Seul', 'club', 'seul@exemple.invalid', 'CCC', 'valide', now());
create function pg_temp.annee() returns integer language sql as $$select extract(year from now() at time zone 'Europe/Paris')::int$$;

select public.partenaire_activer('f2000000-0000-0000-0000-000000000001', 'e2000000-0000-0000-0000-000000000001', 'gid://d/21', 1, repeat('Accord ', 40), '{"nom":"Deux Dossiers","adresse":"1 rue Ancienne","pays":"France"}', 'deux@exemple.invalid');
update public.partenaire_accords set accepte_le = now() - interval '1 hour' where partenaire_id = 'f2000000-0000-0000-0000-000000000001';
select public.partenaire_crediter('f2000000-0000-0000-0000-000000000001', 'X1', 60000, now(), 'online');
update public.partenaires set statut = 'arrete' where code = 'AAA';
insert into public.partenaires (id, prenom, genre, email, code, statut, created_at) values
  ('f2000000-0000-0000-0000-000000000002', 'Deux', 'coach', 'deux@exemple.invalid', 'AAB', 'valide', now() - interval '1 day');
select public.partenaire_activer('f2000000-0000-0000-0000-000000000002', 'e2000000-0000-0000-0000-000000000001', 'gid://d/22', 1, repeat('Accord ', 40), '{"nom":"Deux Dossiers","adresse":"2 rue Nouvelle","pays":"France","siret":"12345678900011"}', 'deux@exemple.invalid');
select public.partenaire_crediter('f2000000-0000-0000-0000-000000000002', 'X2', 49000, now(), 'in_store');
select public.partenaire_activer('f2000000-0000-0000-0000-000000000003', 'e2000000-0000-0000-0000-000000000002', 'gid://d/23', 1, repeat('Accord ', 40), '{"nom":"Club Seul","adresse":"3 rue C","pays":"France"}', 'seul@exemple.invalid');
select public.partenaire_crediter('f2000000-0000-0000-0000-000000000003', 'X3', 10000, now(), 'online');
-- Demande sans suite de la même personne : jamais mise en service.
insert into public.partenaires (id, prenom, genre, email, code, statut, customer_id) values
  ('f2000000-0000-0000-0000-000000000004', 'Seul', 'club', 'autre@exemple.invalid', 'CCD', 'demande', 'e2000000-0000-0000-0000-000000000002');

select is((select count(*)::int from public.partenaire_export(pg_temp.annee())), 2, 'E1 : une ligne par personne, pas par dossier');
select is((select code from public.partenaire_export(pg_temp.annee()) where nom = 'Deux Dossiers'), 'AAA + AAB', 'E2 : ses deux codes, dans l''ordre');
select is((select credite_cents from public.partenaire_export(pg_temp.annee()) where nom = 'Deux Dossiers'), 5450::bigint, 'E3 : 54,50 € comptés une fois (30 € puis 24,50 €)');
select is((select sum(credite_cents)::bigint from public.partenaire_export(pg_temp.annee())),
  (select sum(amount_cents - reversed_cents)::bigint from public.loyalty_lots where source = 'partner'), 'E4 : total de l''export = total de la base');
select is((select ventes from public.partenaire_export(pg_temp.annee()) where nom = 'Deux Dossiers'), 2::bigint, 'E5 : les ventes des deux codes');
select is((select array[adresse, siret] from public.partenaire_export(pg_temp.annee()) where nom = 'Deux Dossiers'), array['2 rue Nouvelle', '12345678900011'], 'E6 : son dernier accord, tous dossiers confondus');
select is((select code from public.partenaire_export(pg_temp.annee()) where nom = 'Club Seul'), 'CCC', 'E7 : une demande sans suite n''ajoute pas son code');
select is((select count(*)::int from public.partenaire_export(pg_temp.annee() - 1)), 0, 'E8 : rien pour une année sans commission');
select is(has_function_privilege('anon', 'public.partenaire_export(integer)', 'execute') or has_function_privilege('authenticated', 'public.partenaire_export(integer)', 'execute')
  or not has_function_privilege('service_role', 'public.partenaire_export(integer)', 'execute'), false, 'E9 : le site seulement, jamais un visiteur');
select * from finish();
rollback;
