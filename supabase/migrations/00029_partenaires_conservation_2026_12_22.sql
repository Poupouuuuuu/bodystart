-- ============================================================
-- 00029 : conservation des données des partenaires (règles de Finances,
-- 22/12/2026). Complète 00028, collée en même temps.
--
--   * coordonnées : le temps du partenariat, puis 5 ans, à l'écart de l'écran
--     de l'équipe, puis effacées chaque nuit ;
--   * accord, ventes, commissions : pièces comptables, 10 ans après la clôture
--     de l'exercice de la dernière commission. Jamais effacées ici ;
--   * export annuel : ni e-mail, ni téléphone ; l'accord en vigueur à la fin de
--     l'année demandée, pour qu'un export passé ne change plus.
-- ============================================================

alter table public.partenaires
  add column arrete_le timestamptz,              -- fin du partenariat
  add column efface_le timestamptz,              -- coordonnées effacées
  alter column email drop not null;              -- vide seulement après l'effacement
alter table public.partenaires add constraint partenaires_email_present check (email is not null or efface_le is not null);

create function public.partenaire_dater_arret()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.statut <> 'arrete' then
    new.arrete_le := null;
  elsif old.statut <> 'arrete' then
    new.arrete_le := now();
  end if;
  return new;
end;
$$;
create trigger partenaires_dater_arret before update on public.partenaires for each row execute function public.partenaire_dater_arret();

create function public.partenaire_purger()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nombre integer;
begin
  update public.partenaires
  set prenom = 'Ancien partenaire', email = null, telephone = null, compte = null, ville = null, efface_le = now()
  where statut = 'arrete' and efface_le is null and arrete_le < now() - interval '5 years';
  get diagnostics v_nombre = row_count;
  return v_nombre;
end;
$$;

-- Partenariat arrêté : l'équipe voit le code et les totaux, plus la personne.
create or replace function public.partenaire_liste()
returns table (
  id uuid, statut text, prenom text, genre text, compte text, ville text, email text, telephone text, code text,
  taux_min_bp integer, correction_cents integer, correction_motif text, created_at timestamptz, actif_le timestamptz,
  derniere_vente_le timestamptz, total_3_mois_cents integer, ventes bigint, commission_cents bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.statut,
         case when p.statut = 'arrete' then 'Ancien partenaire' else p.prenom end, p.genre,
         case when p.statut <> 'arrete' then p.compte end, case when p.statut <> 'arrete' then p.ville end,
         case when p.statut <> 'arrete' then p.email end, case when p.statut <> 'arrete' then p.telephone end, p.code,
         p.taux_min_bp, p.correction_cents, p.correction_motif, p.created_at, p.actif_le,
         p.derniere_vente_le, public.partenaire_total_3_mois(p.id), v.ventes, v.commission_cents
  from public.partenaires p
  cross join lateral (
    select count(*) filter (where rembourse_cents < base_cents) as ventes,
           coalesce(sum(partenaire_ventes.commission_cents - reprise_cents), 0)::bigint as commission_cents
    from public.partenaire_ventes where partenaire_id = p.id
  ) v
  order by case p.statut when 'demande' then 0 when 'arrete' then 2 else 1 end, p.created_at desc
$$;

drop function public.partenaire_export(integer);
create function public.partenaire_export(p_annee integer)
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
  )
  select p.code, coalesce(a.champs->>'nom', p.prenom), a.champs->>'adresse', a.champs->>'pays', a.champs->>'siret',
         (select count(*) from public.partenaire_ventes v where v.partenaire_id = p.id
            and extract(year from v.vendu_le at time zone 'Europe/Paris') = p_annee and v.rembourse_cents < v.base_cents),
         coalesce(c.cents, 0), coalesce(u.cents, 0)
  from public.partenaires p
  left join lateral (
    select champs from public.partenaire_accords
    where partenaire_id = p.id and extract(year from accepte_le at time zone 'Europe/Paris') <= p_annee
    order by accepte_le desc limit 1
  ) a on true
  left join credits c on c.customer_id = p.customer_id
  left join usages u on u.customer_id = p.customer_id
  where coalesce(c.cents, 0) > 0 or coalesce(u.cents, 0) > 0
  order by p.code
$$;

do $$
declare f text;
begin
  foreach f in array array['partenaire_dater_arret()', 'partenaire_purger()', 'partenaire_liste()', 'partenaire_export(integer)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
