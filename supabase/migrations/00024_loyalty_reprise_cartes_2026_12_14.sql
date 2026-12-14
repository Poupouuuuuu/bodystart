-- ============================================================
-- 00024 : reprise des membres actuels au lancement de la carte
-- (14/12/2026).
--
-- Remplace fidelite_reprise_soldes() de 00020 (jamais appliquée en
-- production, appelée par personne) par une version qui donne une carte à
-- chaque membre actuel.
--
-- Pourquoi (Digital, 14/12) : le nouveau moteur ne crédite que les clients
-- qui ont une carte, et il n'y a pas d'inscription automatique à la nouvelle
-- carte. Si la reprise ne faisait que reporter les soldes, un habitué déjà
-- inscrit tomberait en « no_card » après la bascule et ne gagnerait plus rien.
--
-- Pour chaque membre non anonymisé, dans l'ordre des id :
--   1. son solde de l'ancien moteur devient un lot « carryover » (fin de
--      validité du moment : 31/12/2027 au lancement), dette déduite ;
--   2. sa carte est créée (fidelite_creer_carte, sans effet si elle existe) ;
--   3. bonus de bienvenue de p_bonus_cents : débloqué tout de suite si le
--      membre a déjà fait un achat payé, bloqué jusqu'à son 1er achat sinon.
--      Un seul bonus par membre (index unique de 00020).
--
-- Paramètres obligatoires, sans valeur par défaut : ce sont des décisions de
-- l'utilisateur (point 7 de la fiche), à donner au moment du lancement.
--   * p_bonus_cents : 300 si le bonus de 3 € est validé pour les membres
--     actuels, 0 sinon ;
--   * p_anciennete : 'inscription' (l'ancienneté, qui fixe le taux de 3, 4
--     ou 5 %, part de la date d'inscription du membre) ou 'lancement' (elle
--     part du jour de la reprise).
--
-- Rejouable : une 2e exécution ne crée ni carte, ni bonus, ni lot.
-- Une seule transaction pour tous les membres.
-- ============================================================

drop function if exists public.fidelite_reprise_soldes();

create function public.fidelite_reprise_soldes(
  p_bonus_cents integer,
  p_anciennete  text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_client     public.loyalty_customers%rowtype;
  v_carte      jsonb;
  v_ecart      integer;
  v_avait_bonus boolean;
  v_membres    integer := 0;
  v_cartes     integer := 0;
  v_repris_n   integer := 0;
  v_repris     integer := 0;
  v_bonus_n    integer := 0;
begin
  if p_bonus_cents is null or p_bonus_cents < 0 then raise exception 'p_bonus_cents must be >= 0'; end if;
  if p_anciennete is null or p_anciennete not in ('inscription', 'lancement') then
    raise exception 'p_anciennete must be inscription or lancement';
  end if;

  for v_client in
    select * from public.loyalty_customers where anonymized_at is null order by id
  loop
    perform 1 from public.loyalty_customers where id = v_client.id for update;

    v_ecart := public.fidelite_reconcilier(v_client.id);
    if v_ecart > 0 then
      v_repris_n := v_repris_n + 1;
      v_repris := v_repris + v_ecart;
    end if;

    v_avait_bonus := exists (
      select 1 from public.loyalty_lots where customer_id = v_client.id and source = 'welcome_bonus'
    );
    v_carte := public.fidelite_creer_carte(
      v_client.id,
      p_bonus_cents,
      case p_anciennete when 'inscription' then v_client.created_at else now() end
    );

    v_membres := v_membres + 1;
    if (v_carte->>'created')::boolean then
      v_cartes := v_cartes + 1;
    end if;
    if not v_avait_bonus and exists (
      select 1 from public.loyalty_lots where customer_id = v_client.id and source = 'welcome_bonus'
    ) then
      v_bonus_n := v_bonus_n + 1;
    end if;
  end loop;

  return jsonb_build_object(
    'members', v_membres,
    'cards_created', v_cartes,
    'carried_over_customers', v_repris_n,
    'carried_over_cents', v_repris,
    'welcome_bonus_given', v_bonus_n
  );
end;
$$;

revoke execute on function public.fidelite_reprise_soldes(integer, text) from public, anon, authenticated;
grant execute on function public.fidelite_reprise_soldes(integer, text) to service_role;
