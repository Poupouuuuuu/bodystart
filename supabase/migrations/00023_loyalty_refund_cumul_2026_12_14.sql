-- ============================================================
-- 00023 : retours du moteur de cagnotte par part cumulée
-- (carte de fidélité, 14/12/2026).
--
-- Ajoute fidelite_retour_cumul, appelée par le webhook des commandes mises à
-- jour ou annulées une fois le moteur actif (src/lib/fidelite/retours-commande.ts).
--
-- Règle (Digital, 14/12) :
--   * remboursement partiel : au prorata de la base des lignes remboursées,
--     avec la dette si la cagnotte gagnée a déjà été utilisée ;
--   * annulation d'une commande payée : tout est retiré (part = 1) ;
--   * commande annulée avant paiement : rien n'a été crédité, donc rien
--     n'est débité (commande inconnue du moteur, rien n'est écrit) ;
--   * un webhook rejoué ne débite pas deux fois : idempotence par l'id du
--     remboursement (loyalty_refunds_processed, 00020).
--
-- Pourquoi une part cumulée plutôt qu'un montant : Shopify peut livrer deux
-- webhooks de la même commande en même temps. Un montant calculé par le site
-- à partir d'un état lu avant le verrou pourrait compter deux fois le même
-- remboursement si deux remboursements sont traités en parallèle. Ici, le
-- site donne la part des produits remboursée depuis le début de la commande
-- (tous les remboursements jusqu'à celui-ci compris) ; la fonction calcule,
-- sous le verrou du client, ce qui reste à retirer (cible moins déjà retiré).
-- Rejoué, livré en double ou dans le désordre, un remboursement ne retire
-- jamais plus que la part cumulée.
--
-- Part remboursée = p_refunded_products_cents / p_order_products_cents,
-- bornée à 1. Les deux montants sont des produits après remises, hors cartes
-- cadeaux, lus comme la base (src/lib/fidelite/base-commande.ts).
--   * base retirée : arrondi(base de la cagnotte × part) moins ce qui a déjà
--     été retiré ; fidelite_retour en déduit la cagnotte gagnée à retirer ;
--   * cagnotte utilisée recréditée : arrondi(montant utilisé × part) moins ce
--     qui a déjà été rendu, quelle que soit la base (une commande à base
--     nulle, payée en carte cadeau, rend quand même la cagnotte utilisée).
--
-- Additive : une fonction nouvelle, rien de modifié. Le travail reste fait
-- par fidelite_retour (00020), appelée avec les montants calculés ici.
-- ============================================================

create or replace function public.fidelite_retour_cumul(
  p_refund_ref              text,
  p_order_ref               text,
  p_refunded_products_cents integer,
  p_order_products_cents    integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_client_id uuid;
  v_achat     public.loyalty_purchases%rowtype;
  v_depense   public.loyalty_order_spends%rowtype;
  v_rembourse integer;
  v_base      integer := 0;
  v_recredit  integer := 0;
begin
  if p_refund_ref is null or length(trim(p_refund_ref)) = 0 then raise exception 'p_refund_ref is required'; end if;
  if p_order_ref is null or length(trim(p_order_ref)) = 0 then raise exception 'p_order_ref is required'; end if;
  if p_refunded_products_cents is null or p_refunded_products_cents < 0 then
    raise exception 'p_refunded_products_cents must be >= 0';
  end if;
  if p_order_products_cents is null or p_order_products_cents < 0 then
    raise exception 'p_order_products_cents must be >= 0';
  end if;

  select customer_id into v_client_id from public.loyalty_purchases where order_ref = p_order_ref;
  if v_client_id is null then
    select customer_id into v_client_id from public.loyalty_order_spends where order_ref = p_order_ref;
  end if;
  if v_client_id is null then
    return jsonb_build_object('idempotent_skip', false, 'refund_ref', p_refund_ref, 'reason', 'unknown_order');
  end if;

  -- Client d'abord (même ordre de verrous que les autres fonctions), puis
  -- l'achat et l'utilisation, relus une fois le verrou pris.
  perform public.fidelite_preparer(v_client_id);

  if exists (select 1 from public.loyalty_refunds_processed where refund_ref = p_refund_ref) then
    return jsonb_build_object('idempotent_skip', true, 'refund_ref', p_refund_ref);
  end if;

  v_rembourse := least(p_refunded_products_cents, p_order_products_cents);

  select * into v_achat from public.loyalty_purchases where order_ref = p_order_ref for update;
  if found and p_order_products_cents > 0 then
    v_base := greatest(0,
      round(v_achat.eligible_cents::numeric * v_rembourse / p_order_products_cents)::integer
      - v_achat.refunded_cents);
  end if;

  select * into v_depense from public.loyalty_order_spends where order_ref = p_order_ref for update;
  if found and p_order_products_cents > 0 then
    v_recredit := greatest(0,
      round(v_depense.amount_cents::numeric * v_rembourse / p_order_products_cents)::integer
      - v_depense.reversed_cents);
  end if;

  return public.fidelite_retour(p_refund_ref, p_order_ref, v_base, v_recredit)
    || jsonb_build_object('refunded_eligible_cents', v_base);
end;
$$;

revoke execute on function public.fidelite_retour_cumul(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.fidelite_retour_cumul(text, text, integer, integer) to service_role;
