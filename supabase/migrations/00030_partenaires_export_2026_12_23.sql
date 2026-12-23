-- ============================================================
-- 00030 : export annuel des partenaires, une ligne par personne (défaut trouvé
-- par Gestion, 23/12/2026). Collée en même temps que 00028 et 00029.
--
-- Une personne peut avoir deux dossiers : le premier arrêté, un autre ouvert
-- plus tard avec un nouveau code. Sa cagnotte, elle, est unique. L'export
-- partait des dossiers : il comptait deux fois les mêmes commissions, dans un
-- document qui sert à la déclaration fiscale.
--
-- Il part maintenant de la personne : ses codes réunis, son dernier accord
-- accepté avant la fin de l'année, tous dossiers confondus, ses ventes
-- additionnées et ses montants comptés une fois. Mêmes colonnes, mêmes droits.
-- ============================================================
create or replace function public.partenaire_export(p_annee integer)
returns table (code text, nom text, adresse text, pays text, siret text, ventes bigint, credite_cents bigint, utilise_cents bigint)
language sql
stable
security definer
set search_path = public
as $$
  with lots as (
    select l.id, l.customer_id, l.amount_cents, l.reversed_cents, extract(year from l.earned_at at time zone 'Europe/Paris') as annee
    from public.loyalty_lots l where l.source = 'partner'
  ), credits as (
    select customer_id, sum(amount_cents - least(amount_cents, reversed_cents))::bigint as cents from lots where annee = p_annee group by 1
  ), usages as (
    select l.customer_id, sum(s.amount_cents - least(s.amount_cents, s.reversed_cents))::bigint as cents
    from public.loyalty_lot_spends s
    join lots l on l.id = s.lot_id
    join public.loyalty_order_spends o on o.order_ref = s.order_ref
    where extract(year from o.created_at at time zone 'Europe/Paris') = p_annee group by 1
  ), personnes as (
    select customer_id, coalesce(c.cents, 0) as credite, coalesce(u.cents, 0) as utilise
    from credits c full join usages u using (customer_id)
    where coalesce(c.cents, 0) > 0 or coalesce(u.cents, 0) > 0
  )
  select d.codes, coalesce(a.champs->>'nom', d.prenom), a.champs->>'adresse', a.champs->>'pays', a.champs->>'siret',
         v.nombre, k.credite, k.utilise
  from personnes k
  cross join lateral (
    -- Dossiers mis en service un jour ; une demande sans suite n'a rien rapporté.
    select string_agg(p.code, ' + ' order by p.created_at, p.code) as codes,
           (array_agg(p.prenom order by p.created_at desc, p.code desc))[1] as prenom
    from public.partenaires p where p.customer_id = k.customer_id and p.actif_le is not null
  ) d
  cross join lateral (
    select count(*) as nombre
    from public.partenaire_ventes x join public.partenaires p on p.id = x.partenaire_id
    where p.customer_id = k.customer_id and extract(year from x.vendu_le at time zone 'Europe/Paris') = p_annee
      and x.rembourse_cents < x.base_cents
  ) v
  left join lateral (
    select x.champs from public.partenaire_accords x join public.partenaires p on p.id = x.partenaire_id
    where p.customer_id = k.customer_id and extract(year from x.accepte_le at time zone 'Europe/Paris') <= p_annee
    order by x.accepte_le desc limit 1
  ) a on true
  order by 1, 2
$$;

revoke execute on function public.partenaire_export(integer) from public, anon, authenticated;
grant execute on function public.partenaire_export(integer) to service_role;
