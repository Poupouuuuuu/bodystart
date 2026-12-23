-- ============================================================
-- PARTENAIRES BODYSTART : installation dans la base du site.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase, puis « Run ».
-- Résultat attendu, en bas : « OK, 6 sur 6 ».
--
-- Ce fichier ajoute trois tables, vides. Aucune donnée n'est effacée ni
-- modifiée. Il ne change rien au site tant que le programme n'est pas ouvert.
-- On peut le relancer sans risque : la 2e fois, il ne fait rien.
-- Fabriqué par scripts/cagnotte-sql.mjs : ne pas modifier à la main.
-- ============================================================
begin;
set local lock_timeout = '10s';

do $garde$
begin
  if to_regclass('public.fidelite_etat') is null then
    raise exception 'La cagnotte n''est pas installée ici. Rien n''a été changé.';
  end if;
  if to_regclass('public.partenaires') is not null then
    raise notice 'Déjà installé : rien à refaire.';
    return;
  end if;
  execute $installation$
-- >>> 00028_partenaires_2026_12_22.sql
-- ============================================================
-- 00028 : programme partenaires (coachs, clubs, salles, créateurs), validé le
-- 22/12/2026. S'ajoute à la cagnotte (00019 à 00027, installées) : la
-- commission entre dans la même cagnotte, avec sa propre origine « partner »,
-- distincte de la commission des anciens parrains.
--
--   * 5 %, 7 % dès 600 €, 10 % dès 1 500 € de ventes sur 3 mois glissants ;
--     la vente qui franchit un seuil est payée au taux d'avant elle ;
--   * taux minimum par partenaire (ancienne promesse de 10 % à vie) ;
--   * commission valable jusqu'au 31/12 de l'année qui suit son crédit ;
--   * accord accepté en ligne : texte exact, date, version, champs remplis.
--
-- Additive : trois tables nouvelles. Rien ne les lit tant que le programme est
-- fermé (lib/partenaires/ouverture.ts). À coller : supabase/cagnotte/partenaires.sql.
-- ============================================================

create table public.partenaires (
  id uuid primary key default gen_random_uuid(),
  statut text not null default 'demande' check (statut in (
    'demande',  -- formulaire reçu, ou fiche créée par l'équipe
    'valide',   -- accepté par l'équipe, accord pas encore signé
    'actif',    -- accord accepté, code en service
    'pause',    -- sans vente depuis 6 mois, ou suspendu par l'équipe
    'arrete')), -- une demande refusée est effacée
  prenom text not null check (length(trim(prenom)) > 0),
  genre text not null check (genre in ('coach', 'club', 'salle', 'createur')),
  compte text,                                   -- Instagram ou site
  ville text,
  email text not null check (email = lower(trim(email)) and position('@' in email) > 1),
  telephone text,
  code text not null check (code ~ '^[A-Z0-9]{3,15}$'),
  taux_min_bp integer not null default 500 check (taux_min_bp between 0 and 2000),
  correction_cents integer not null default 0 check (correction_cents >= 0),
  correction_motif text,
  customer_id uuid references public.loyalty_customers(id) on delete restrict,
  shopify_discount_id text,
  actif_le timestamptz,                          -- dernière mise en service du code
  derniere_vente_le timestamptz,
  pause_le timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index idx_partenaires_email on public.partenaires(email) where statut <> 'arrete';
create unique index idx_partenaires_code on public.partenaires(code);
create unique index idx_partenaires_client on public.partenaires(customer_id) where statut in ('actif', 'pause');
create trigger partenaires_set_updated_at before update on public.partenaires for each row execute function public.set_updated_at();

create table public.partenaire_accords (
  id uuid primary key default gen_random_uuid(),
  partenaire_id uuid not null references public.partenaires(id) on delete restrict,
  version integer not null check (version > 0),
  texte text not null check (length(texte) > 200),
  champs jsonb not null,                         -- nom, adresse, pays, SIRET
  email text not null,
  accepte_le timestamptz not null default now()
);
create index idx_partenaire_accords on public.partenaire_accords(partenaire_id, accepte_le desc);

create table public.partenaire_ventes (
  order_ref text primary key,
  partenaire_id uuid not null references public.partenaires(id) on delete restrict,
  canal text not null check (canal in ('online', 'in_store')),
  vendu_le timestamptz not null,
  base_cents integer not null check (base_cents >= 0),
  rembourse_cents integer not null default 0 check (rembourse_cents >= 0 and rembourse_cents <= base_cents),
  taux_bp integer not null check (taux_bp >= 0),
  commission_cents integer not null check (commission_cents >= 0),
  reprise_cents integer not null default 0 check (reprise_cents >= 0 and reprise_cents <= commission_cents),
  created_at timestamptz not null default now()
);
create index idx_partenaire_ventes on public.partenaire_ventes(partenaire_id, vendu_le desc);

alter table public.partenaires enable row level security;
alter table public.partenaire_accords enable row level security;
alter table public.partenaire_ventes enable row level security;
revoke all on public.partenaires, public.partenaire_accords, public.partenaire_ventes from anon, authenticated;
grant select, insert, update, delete on public.partenaires to service_role;
grant select, insert, update, delete on public.partenaire_accords to service_role;
grant select, insert, update, delete on public.partenaire_ventes to service_role;

alter table public.loyalty_lots drop constraint if exists loyalty_lots_source_check;
alter table public.loyalty_lots add constraint loyalty_lots_source_check check (source in (
  'purchase', 'welcome_bonus', 'referral_bonus', 'commission', 'carryover', 'spend_reversal', 'adjustment', 'partner'
));
alter table public.loyalty_transactions drop constraint if exists loyalty_transactions_type_check;
alter table public.loyalty_transactions add constraint loyalty_transactions_type_check check (type in (
  'referral_commission', 'referral_revoke', 'spend', 'spend_reversal', 'adjustment', 'import_credit', 'earn', 'earn_reversal',
  'welcome_bonus', 'referral_bonus', 'expiry',
  'partner_commission',  -- vente avec le code d'un partenaire (+)
  'partner_revoke',      -- vente remboursée (-)
  'partner_adjustment'   -- commission due avant le programme (+)
));

-- 1er janvier, deux ans après : utilisable jusqu'au 31/12 de l'année suivante.
create function public.partenaire_fin(p_le timestamptz)
returns timestamptz
language sql
stable
set search_path = public
as $$
  select make_date(extract(year from p_le at time zone 'Europe/Paris')::integer + 2, 1, 1)::timestamp at time zone 'Europe/Paris'
$$;

-- Ventes nettes des 3 mois qui précèdent cet instant.
create function public.partenaire_total_3_mois(p_partenaire_id uuid, p_le timestamptz default now())
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(base_cents - rembourse_cents), 0)::integer from public.partenaire_ventes
  where partenaire_id = p_partenaire_id and vendu_le < p_le and vendu_le >= p_le - interval '3 months'
$$;

create function public.partenaire_taux(p_total_cents integer, p_minimum_bp integer)
returns integer
language sql
immutable
as $$
  select greatest(p_minimum_bp, case when p_total_cents >= 150000 then 1000 when p_total_cents >= 60000 then 700 else 500 end)
$$;

create function public.partenaire_crediter(
  p_partenaire_id uuid,
  p_order_ref     text,
  p_base_cents    integer,
  p_le            timestamptz,
  p_canal         text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_p          public.partenaires%rowtype;
  v_taux       integer;
  v_commission integer;
begin
  if p_order_ref is null or length(trim(p_order_ref)) = 0 then raise exception 'p_order_ref is required'; end if;
  if p_base_cents is null or p_base_cents < 0 then raise exception 'p_base_cents must be >= 0'; end if;
  if p_le is null then raise exception 'p_le is required'; end if;
  select * into v_p from public.partenaires where id = p_partenaire_id for update;
  if not found then raise exception 'partenaire not found: %', p_partenaire_id; end if;
  if exists (select 1 from public.partenaire_ventes where order_ref = p_order_ref) then
    return jsonb_build_object('credite', false, 'raison', 'deja_vue');
  end if;
  if v_p.statut not in ('actif', 'pause') or v_p.customer_id is null then
    return jsonb_build_object('credite', false, 'raison', 'inactif');
  end if;

  v_taux := public.partenaire_taux(public.partenaire_total_3_mois(v_p.id, p_le), v_p.taux_min_bp);
  v_commission := floor(p_base_cents::numeric * v_taux / 10000)::integer;
  insert into public.partenaire_ventes(order_ref, partenaire_id, canal, vendu_le, base_cents, taux_bp, commission_cents)
  values (p_order_ref, v_p.id, p_canal, p_le, p_base_cents, v_taux, v_commission);
  update public.partenaires set derniere_vente_le = greatest(coalesce(derniere_vente_le, p_le), p_le) where id = v_p.id;
  if v_commission > 0 then
    perform public.fidelite_preparer(v_p.customer_id);
    perform public.fidelite_crediter(
      v_p.customer_id, 'partner', v_commission, p_le, public.partenaire_fin(p_le), true, p_order_ref, null, p_canal,
      'partner_commission', 'Vente avec ton code', null
    );
    perform public.fidelite_maj_solde(v_p.customer_id);
  end if;
  return jsonb_build_object('credite', true, 'taux_bp', v_taux, 'commission_cents', v_commission, 'customer_id', v_p.customer_id);
end;
$$;

-- p_rembourse_cents : produits remboursés depuis le début de la commande. Rejouable.
create function public.partenaire_retour(p_order_ref text, p_rembourse_cents integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_v     public.partenaire_ventes%rowtype;
  v_lot   uuid;
  v_total integer;
  v_part  integer;
begin
  select * into v_v from public.partenaire_ventes where order_ref = p_order_ref for update;
  if not found then return jsonb_build_object('repris_cents', 0, 'raison', 'inconnue'); end if;
  v_total := least(greatest(coalesce(p_rembourse_cents, 0), v_v.rembourse_cents), v_v.base_cents);
  v_part := case when v_v.base_cents = 0 then 0
    else floor(v_v.commission_cents::numeric * v_total / v_v.base_cents)::integer - v_v.reprise_cents end;
  if v_total = v_v.base_cents then v_part := v_v.commission_cents - v_v.reprise_cents; end if;
  update public.partenaire_ventes set rembourse_cents = v_total, reprise_cents = reprise_cents + greatest(v_part, 0) where order_ref = p_order_ref;
  if v_part > 0 then
    select id into v_lot from public.loyalty_lots where order_ref = p_order_ref and source = 'partner';
    perform public.fidelite_reprendre_lot(v_lot, v_part, 'partner_revoke', 'Vente remboursée');
  end if;
  return jsonb_build_object('repris_cents', greatest(v_part, 0),
    'customer_id', (select customer_id from public.partenaires where id = v_v.partenaire_id));
end;
$$;

-- Accord accepté : garde la preuve, met le code en service, verse ce qui était dû.
create function public.partenaire_activer(
  p_partenaire_id uuid,
  p_customer_id   uuid,
  p_discount_id   text,
  p_version       integer,
  p_texte         text,
  p_champs        jsonb,
  p_email         text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_p public.partenaires%rowtype;
begin
  if p_customer_id is null or p_discount_id is null then raise exception 'p_customer_id and p_discount_id are required'; end if;
  select * into v_p from public.partenaires where id = p_partenaire_id for update;
  if not found then raise exception 'partenaire not found: %', p_partenaire_id; end if;
  if v_p.statut <> 'valide' then return jsonb_build_object('active', false, 'statut', v_p.statut); end if;
  insert into public.partenaire_accords(partenaire_id, version, texte, champs, email)
  values (v_p.id, p_version, p_texte, p_champs, p_email);
  update public.partenaires
  set statut = 'actif', actif_le = now(), pause_le = null, customer_id = p_customer_id, shopify_discount_id = p_discount_id, correction_cents = 0
  where id = v_p.id;
  if v_p.correction_cents > 0 then
    perform public.fidelite_preparer(p_customer_id);
    perform public.fidelite_crediter(
      p_customer_id, 'partner', v_p.correction_cents, now(), public.partenaire_fin(now()), true, null, null, 'online',
      'partner_adjustment', coalesce(v_p.correction_motif, 'Commission due avant le programme'), null
    );
    perform public.fidelite_maj_solde(p_customer_id);
  end if;
  return jsonb_build_object('active', true, 'correction_cents', v_p.correction_cents);
end;
$$;

-- Écran de l'équipe : chaque partenaire avec ses totaux.
create function public.partenaire_liste()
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
  select p.id, p.statut, p.prenom, p.genre, p.compte, p.ville, p.email, p.telephone, p.code,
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

-- Export annuel (DAS2, colonnes à valider par Finances) : commission seulement.
create function public.partenaire_export(p_annee integer)
returns table (
  code text, nom text, adresse text, pays text, siret text, email text,
  ventes bigint, credite_cents bigint, utilise_cents bigint
)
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
  select p.code, coalesce(a.champs->>'nom', p.prenom), a.champs->>'adresse', a.champs->>'pays', a.champs->>'siret', p.email,
         (select count(*) from public.partenaire_ventes v where v.partenaire_id = p.id
            and extract(year from v.vendu_le at time zone 'Europe/Paris') = p_annee and v.rembourse_cents < v.base_cents),
         coalesce(c.cents, 0), coalesce(u.cents, 0)
  from public.partenaires p
  left join lateral (select champs from public.partenaire_accords where partenaire_id = p.id order by accepte_le desc limit 1) a on true
  left join credits c on c.customer_id = p.customer_id
  left join usages u on u.customer_id = p.customer_id
  where coalesce(c.cents, 0) > 0 or coalesce(u.cents, 0) > 0
  order by p.code
$$;

-- Relevé de la cagnotte : la commission des partenaires a sa ligne.
create or replace function public.fidelite_releve()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'le', now(),
    'comptes', (select count(*) from public.loyalty_customers where anonymized_at is null),
    'comptes_avec_solde', (select count(*) from public.loyalty_customers where loyalty_balance_cents > 0),
    'solde_cents', (select coalesce(sum(loyalty_balance_cents), 0) from public.loyalty_customers),
    'dette_cents', (select coalesce(sum(loyalty_debt_cents), 0) from public.loyalty_customers),
    'gains', coalesce((select jsonb_agg(to_jsonb(g) order by g.mois, g.origine) from (
      select to_char(earned_at at time zone 'Europe/Paris', 'YYYY-MM') as mois,
             case source when 'purchase' then 'fidelite' when 'welcome_bonus' then 'bonus' when 'referral_bonus' then 'parrainage'
                         when 'commission' then 'parrainage' when 'carryover' then 'ancien_solde' when 'spend_reversal' then 'bon_rendu'
                         when 'partner' then 'partenaire' else 'correction' end as origine,
             sum(amount_cents - least(amount_cents, reversed_cents))::bigint as gagne_cents,
             sum(remaining_cents)::bigint as restant_cents
      from public.loyalty_lots group by 1, 2) g), '[]'::jsonb),
    'bons', coalesce((select jsonb_agg(to_jsonb(b) order by b.mois, b.bon_cents, b.canal) from (
      select to_char(created_at at time zone 'Europe/Paris', 'YYYY-MM') as mois, amount_cents as bon_cents, channel as canal,
             count(*) as nombre, sum(amount_cents - reversed_cents)::bigint as montant_cents
      from public.loyalty_order_spends group by 1, 2, 3) b), '[]'::jsonb),
    'expire_cents', (select coalesce(sum(amount_cents), 0) from public.loyalty_transactions where type = 'expiry')
  )
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'partenaire_fin(timestamptz)', 'partenaire_total_3_mois(uuid, timestamptz)', 'partenaire_taux(integer, integer)',
    'partenaire_crediter(uuid, text, integer, timestamptz, text)', 'partenaire_retour(text, integer)',
    'partenaire_activer(uuid, uuid, text, integer, text, jsonb, text)', 'partenaire_liste()', 'partenaire_export(integer)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- >>> 00029_partenaires_conservation_2026_12_22.sql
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

-- >>> 00030_partenaires_export_2026_12_23.sql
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

$installation$;
end
$garde$;

commit;

-- Contrôle : une seule ligne.
with controles(ok) as (values
  ((select count(*) = 3 from pg_tables where schemaname = 'public' and rowsecurity and tablename in ('partenaires', 'partenaire_accords', 'partenaire_ventes'))),
  ((select count(distinct proname) = 10 from pg_proc where pronamespace = 'public'::regnamespace and proname like 'partenaire\_%')),
  ((select coalesce(bool_and(has_table_privilege('service_role', 'public.' || t, d)), false)
    from unnest(array['partenaires', 'partenaire_accords', 'partenaire_ventes']) t, unnest(array['select', 'insert', 'update']) d)),
  ((select not coalesce(bool_or(has_table_privilege(r, 'public.' || t, 'select')), true)
    from unnest(array['anon', 'authenticated']) r, unnest(array['partenaires', 'partenaire_accords', 'partenaire_ventes']) t)),
  ((select pg_get_constraintdef(oid) like '%partner%' from pg_constraint where conname = 'loyalty_lots_source_check')),
  ((select count(*) = 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'partenaire_export' and prosrc like '%personnes%'))
)
select case when bool_and(ok) then 'OK, ' else 'PROBLÈME, ' end || count(*) filter (where ok) || ' sur ' || count(*) as controle from controles;
