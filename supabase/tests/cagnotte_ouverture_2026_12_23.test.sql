-- pgTAP : première nuit après l'ouverture (question de Gestion, 23/12/2026).
-- Les anciens membres, importés avec une vieille date et sans achat enregistré,
-- ne doivent être ni effacés, ni privés de leur solde. Lancé en CI via pgtap.yml.
begin;
select plan(9);
insert into public.loyalty_customers (id, phone, email, first_name, referral_code, referred_by_code, source, has_first_purchase, loyalty_balance_cents, created_at, shopify_caisse_id, bon_max_cents) values
  ('a9000000-0000-0000-0000-000000000001', '+33655900001', 'ancien@exemple.invalid', 'Ancien', 'BS-OUV01', null, 'in_store', false, 0, now() - interval '6 years', 'gid://shopify/Customer/91', -1),
  ('a9000000-0000-0000-0000-000000000002', '+33655900002', null, 'Parrain', 'BS-OUV02', null, 'online', true, 2850, now() - interval '6 years', 'gid://shopify/Customer/92', -1),
  ('a9000000-0000-0000-0000-000000000003', '+33655900003', null, 'Filleul', 'BS-OUV03', 'BS-OUV02', 'online', true, 0, now() - interval '6 years', null, 0);

select public.fidelite_ouvrir();
select is((public.fidelite_expirer()->>'expired_cents')::int, 0, 'O1 : première nuit, rien n''expire');
select is((public.fidelite_anonymiser(3, 500)->>'customers')::int, 0, 'O2 : première nuit, personne n''est effacé');
select is((select array[phone, email, first_name, shopify_caisse_id] from public.loyalty_customers where referral_code = 'BS-OUV01'),
  array['+33655900001', 'ancien@exemple.invalid', 'Ancien', 'gid://shopify/Customer/91'], 'O3 : ancien membre sans achat, intact et toujours relié');
select is((select loyalty_balance_cents from public.loyalty_customers where referral_code = 'BS-OUV02'), 2850, 'O4 : ancien solde de parrain, au centime');
select is((select array_agg(expires_at) from public.loyalty_lots where customer_id = 'a9000000-0000-0000-0000-000000000002'), array['infinity'::timestamptz], 'O5 : sans date de fin (CGV 13.4)');
select is((select parrain_a_vie from public.loyalty_customers where referral_code = 'BS-OUV03'), true, 'O6 : son parrain garde 5 % de ses achats');

-- C'est la carte créée à l'ouverture qui protège : trois ans après elle, la règle s'applique.
update public.loyalty_cards set created_at = now() - interval '2 years 11 months';
select is((public.fidelite_anonymiser(3, 500)->>'customers')::int, 0, 'O7 : 2 ans et 11 mois après l''ouverture, toujours personne');
update public.loyalty_cards set created_at = now() - interval '3 years 1 day';
select is((public.fidelite_anonymiser(3, 500)->>'customers')::int, 3, 'O8 : plus de 3 ans sans achat, effacés comme annoncé');
select is((public.fidelite_ouvrir()->>'deja_ouverte')::boolean, true, 'O9 : l''ouverture ne se fait qu''une fois');
select * from finish();
rollback;
