// Fabrique supabase/cagnotte/installer.sql : les migrations 00019 à 00027 en un
// seul fichier à coller dans l'éditeur SQL de Supabase. Rejouable : la 2e fois,
// rien n'est refait. À relancer après toute modification de ces migrations
// (contrôlé par src/lib/fidelite/installation.test.ts).
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'

const DOSSIER = 'supabase/migrations/'
export function assembler() {
  const fichiers = readdirSync(DOSSIER).filter((f) => /^000(19|2[0-7])_/.test(f)).sort()
  if (fichiers.length !== 9) throw new Error(`9 migrations attendues, ${fichiers.length} trouvées`)
  const corps = fichiers.map((f) => `-- >>> ${f}\n${readFileSync(DOSSIER + f, 'utf8').trim()}\n`).join('\n')
  if (corps.includes('$installation$')) throw new Error('balise réservée')
  return `-- ============================================================
-- CAGNOTTE BODYSTART : installation dans la base du site.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase, puis « Run ».
-- Résultat attendu, en bas : « OK, 6 sur 6 ».
--
-- Ce fichier ajoute seulement : aucune table, colonne ni donnée n'est effacée
-- ou renommée. Il ne change rien au site tant que la cagnotte n'est pas
-- ouverte. On peut le relancer sans risque : la 2e fois, il ne fait rien.
-- Retour en arrière : supabase/cagnotte/retour-arriere.sql.
-- Fabriqué par scripts/cagnotte-sql.mjs : ne pas modifier à la main.
-- ============================================================
begin;
set local lock_timeout = '10s';

do $garde$
begin
  if to_regclass('public.loyalty_customers') is null or to_regclass('public.loyalty_redemptions') is null then
    raise exception 'Mauvaise base : les tables de la cagnotte du site n''existent pas ici. Rien n''a été changé.';
  end if;
  if to_regclass('public.fidelite_etat') is not null then
    raise notice 'Déjà installé : rien à refaire.';
    return;
  end if;
  execute $installation$
${corps}
$installation$;
  insert into public.fidelite_etat(cle) values ('installation');
end
$garde$;

commit;

-- Contrôle : une seule ligne.
with controles(ok) as (values
  ((select count(*) = 10 from pg_tables where schemaname = 'public' and rowsecurity and tablename in (
    'loyalty_cards', 'loyalty_purchases', 'loyalty_wallet_registrations', 'loyalty_lots', 'loyalty_order_spends', 'loyalty_lot_spends',
    'loyalty_refunds_processed', 'loyalty_order_outcomes', 'fidelite_etat', 'fidelite_releves'))),
  ((select count(*) = 8 from information_schema.columns where table_schema = 'public' and table_name = 'loyalty_customers'
    and column_name in ('loyalty_debt_cents', 'anonymized_at', 'parrain_a_vie', 'accord_le', 'accord_canal', 'accord_ref', 'bon_max_cents', 'shopify_caisse_id'))),
  ((select count(distinct proname) = 8 from pg_proc where pronamespace = 'public'::regnamespace and proname in (
    'fidelite_crediter_achat', 'fidelite_utiliser_bon', 'fidelite_retour_cumul', 'fidelite_ouvrir', 'fidelite_releve', 'fidelite_expirer', 'fidelite_anonymiser', 'fidelite_quitter'))),
  ((select coalesce(bool_and(has_table_privilege('service_role', 'public.' || t, d)), false)
    from unnest(array['loyalty_lots', 'loyalty_purchases', 'loyalty_order_spends', 'fidelite_etat', 'fidelite_releves']) t, unnest(array['select', 'insert', 'update']) d)),
  ((select not coalesce(bool_or(has_table_privilege(r, 'public.' || t, 'select')), true)
    from unnest(array['anon', 'authenticated']) r, unnest(array['loyalty_lots', 'loyalty_purchases', 'fidelite_releves']) t)),
  ((select count(*) = 1 from public.fidelite_etat where cle = 'installation'))
)
select case when bool_and(ok) then 'OK, ' else 'PROBLÈME, ' end || count(*) filter (where ok) || ' sur ' || count(*) as controle from controles;
`
}

/** Programme partenaires (00028 à 00030) : à coller après installer.sql, avant d'ouvrir le programme. */
export function assemblerPartenaires() {
  const fichiers = ['00028_partenaires_2026_12_22.sql', '00029_partenaires_conservation_2026_12_22.sql', '00030_partenaires_export_2026_12_23.sql']
  const corps = fichiers.map((f) => `-- >>> ${f}\n${readFileSync(DOSSIER + f, 'utf8').trim()}\n`).join('\n')
  if (corps.includes('$installation$')) throw new Error('balise réservée')
  return `-- ============================================================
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
${corps}
$installation$;
end
$garde$;

commit;

-- Contrôle : une seule ligne.
with controles(ok) as (values
  ((select count(*) = 3 from pg_tables where schemaname = 'public' and rowsecurity and tablename in ('partenaires', 'partenaire_accords', 'partenaire_ventes'))),
  ((select count(distinct proname) = 10 from pg_proc where pronamespace = 'public'::regnamespace and proname like 'partenaire\\_%')),
  ((select coalesce(bool_and(has_table_privilege('service_role', 'public.' || t, d)), false)
    from unnest(array['partenaires', 'partenaire_accords', 'partenaire_ventes']) t, unnest(array['select', 'insert', 'update']) d)),
  ((select not coalesce(bool_or(has_table_privilege(r, 'public.' || t, 'select')), true)
    from unnest(array['anon', 'authenticated']) r, unnest(array['partenaires', 'partenaire_accords', 'partenaire_ventes']) t)),
  ((select pg_get_constraintdef(oid) like '%partner%' from pg_constraint where conname = 'loyalty_lots_source_check')),
  ((select count(*) = 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'partenaire_export' and prosrc like '%personnes%'))
)
select case when bool_and(ok) then 'OK, ' else 'PROBLÈME, ' end || count(*) filter (where ok) || ' sur ' || count(*) as controle from controles;
`
}

if (process.argv[1]?.endsWith('cagnotte-sql.mjs')) {
  writeFileSync('supabase/cagnotte/installer.sql', assembler())
  writeFileSync('supabase/cagnotte/partenaires.sql', assemblerPartenaires())
  console.log('supabase/cagnotte/installer.sql, partenaires.sql')
}
