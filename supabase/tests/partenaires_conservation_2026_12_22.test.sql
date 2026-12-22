-- pgTAP : migration 00029 (conservation des données des partenaires). Lancé en CI via pgtap.yml.
begin;
select plan(13);
insert into public.loyalty_customers (id, phone, first_name, referral_code, source) values ('e1000000-0000-0000-0000-000000000001', '+33655200001', 'Fin', 'BS-PFIN1', 'online');
insert into public.partenaires (id, prenom, genre, email, telephone, compte, ville, code, statut) values
  ('f1000000-0000-0000-0000-000000000001', 'Fin', 'club', 'fin@exemple.invalid', '+33655200001', '@fin', 'Trappes', 'FIN', 'valide');
select public.partenaire_activer('f1000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-000000000001', 'gid://d/9', 1, repeat('Accord ', 40), '{"nom":"Club Fin","adresse":"1 rue A","pays":"France"}', 'fin@exemple.invalid');
select public.partenaire_crediter('f1000000-0000-0000-0000-000000000001', 'F1', 10000, now(), 'online');
create function pg_temp.fiche() returns public.partenaires language sql as $$select * from public.partenaires where code = 'FIN'$$;

select is((select email from public.partenaire_liste() where code = 'FIN'), 'fin@exemple.invalid', 'C1 : partenaire actif, l''équipe a ses coordonnées');
update public.partenaires set statut = 'arrete' where code = 'FIN';
select is((pg_temp.fiche()).arrete_le is not null, true, 'C2 : la fin du partenariat est datée');
select is((select array[prenom, email, telephone, compte, ville] from public.partenaire_liste() where code = 'FIN'), array['Ancien partenaire', null, null, null, null], 'C3 : arrêté, l''équipe ne voit plus la personne');
select is((select commission_cents from public.partenaire_liste() where code = 'FIN'), 500::bigint, 'C4 : mais toujours les totaux');
select is(public.partenaire_purger(), 0, 'C5 : rien d''effacé avant 5 ans');
update public.partenaires set statut = 'valide' where code = 'FIN';
select is((pg_temp.fiche()).arrete_le, null, 'C6 : repris, la date s''efface');

update public.partenaires set statut = 'arrete' where code = 'FIN';
update public.partenaires set arrete_le = now() - interval '5 years 1 day' where code = 'FIN';
select is(public.partenaire_purger(), 1, 'C7 : 5 ans après, effacé');
select is((select array[(f).prenom, (f).email, (f).telephone, (f).compte, (f).ville] from (select pg_temp.fiche() f) x), array['Ancien partenaire', null, null, null, null], 'C8 : plus aucune coordonnée');
select is(public.partenaire_purger(), 0, 'C9 : une seule fois');
select is((select count(*)::int from public.partenaire_accords a join public.partenaires p on p.id = a.partenaire_id where p.code = 'FIN')
  + (select count(*)::int from public.partenaire_ventes where order_ref = 'F1'), 2, 'C10 : accord et ventes gardés');

insert into public.partenaire_accords (partenaire_id, version, texte, champs, email, accepte_le) values
  ('f1000000-0000-0000-0000-000000000001', 1, repeat('Accord ', 40), '{"nom":"Club Fin","adresse":"2 rue B","pays":"France"}', 'fin@exemple.invalid', now() + interval '1 year');
select is((select adresse from public.partenaire_export(extract(year from now() at time zone 'Europe/Paris')::int) where code = 'FIN'), '1 rue A', 'C11 : l''export d''une année garde l''adresse de cette année');
select throws_like($$insert into public.partenaires (prenom, genre, email, code) values ('X', 'coach', null, 'SANSMAIL')$$, '%partenaires_email_present%', 'C12 : pas de fiche sans e-mail');
select is(has_function_privilege('anon', 'public.partenaire_purger()', 'execute') or has_function_privilege('authenticated', 'public.partenaire_export(integer)', 'execute'), false, 'C13 : jamais un visiteur');
select * from finish();
rollback;
