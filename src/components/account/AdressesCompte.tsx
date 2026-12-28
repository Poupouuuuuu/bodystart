'use client'

import { useRef, useState } from 'react'
import { Loader2, MapPin, Pencil, Plus, Star, Trash2, X } from 'lucide-react'
import { useCustomer } from '@/context/CustomerContext'
import type { AddressInput, Customer } from '@/lib/shopify/customer'

export default function AdressesCompte({ customer }: { customer: Customer }) {
  const { addAddress, editAddress, removeAddress, makeDefaultAddress } = useCustomer()
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  type AddressSuggestion = { label: string; name: string; postcode: string; city: string }
  const EMPTY: AddressInput = { firstName: '', lastName: '', address1: '', address2: '', city: '', zip: '', country: 'France', phone: '', company: '' }
  const [form, setForm] = useState<AddressInput>(EMPTY)
  const [submitting, setSubmitting] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [settingDefaultId, setSettingDefaultId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Destinataire alternatif (cadeau/travail) : masqué par défaut → le destinataire
  // est le client (nom/prénom du profil renseignés silencieusement).
  const [otherRecipient, setOtherRecipient] = useState(false)
  // Propositions d'adresses : service public (IGN), gratuit, sans clé. Son domaine
  // doit rester autorisé dans next.config.js (connect-src), sinon rien ne s'affiche.
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([])
  const [showSug, setShowSug] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  const addresses = customer.addresses?.nodes ?? []
  const inputClass = "w-full px-4 py-3 rounded-bouton border border-contour text-[16px] text-ink bg-white focus:outline-none focus:border-ink focus:ring-1 focus:ring-ink placeholder:text-ink-mute transition-colors"
  const labelClass = "mb-2 block text-[15px] font-semibold"
  const profileFullName = `${customer.firstName ?? ''} ${customer.lastName ?? ''}`.trim()

  const resetAutocomplete = () => { setSuggestions([]); setShowSug(false) }

  // Pré-remplit prénom/nom + téléphone depuis le profil (silencieux).
  const openAdd = () => {
    setEditingId(null)
    setForm({ ...EMPTY, firstName: customer.firstName ?? '', lastName: customer.lastName ?? '', phone: customer.phone ?? '' })
    setOtherRecipient(false)
    resetAutocomplete()
    setError(null); setShowForm(true)
  }
  const openEdit = (addr: typeof addresses[0]) => {
    setEditingId(addr.id)
    setForm({ firstName: addr.name?.split(' ')[0] ?? '', lastName: addr.name?.split(' ').slice(1).join(' ') ?? '', address1: addr.address1, address2: addr.address2 ?? '', city: addr.city, zip: addr.zip, country: addr.country, phone: addr.phone ?? customer.phone ?? '', company: '' })
    // Déplie le bloc destinataire si l'adresse porte un nom ≠ du profil.
    const addrName = (addr.name ?? '').trim()
    setOtherRecipient(addrName !== '' && addrName !== profileFullName)
    resetAutocomplete()
    setError(null); setShowForm(true)
  }
  const closeForm = () => { setShowForm(false); setEditingId(null); setOtherRecipient(false); resetAutocomplete(); setError(null) }

  // ─── Autocomplétion API Adresse (debounce 300 ms, min 3 caractères) ───
  const fetchSuggestions = async (q: string) => {
    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    try {
      const res = await fetch(`https://data.geopf.fr/geocodage/search?q=${encodeURIComponent(q)}&limit=5`, { signal: ctrl.signal })
      if (!res.ok) return
      const data = (await res.json()) as { features?: { properties: AddressSuggestion }[] }
      const items = (data.features ?? []).map((f) => ({
        label: f.properties.label,
        name: f.properties.name,
        postcode: f.properties.postcode,
        city: f.properties.city,
      }))
      setSuggestions(items)
      setShowSug(items.length > 0)
    } catch {
      // abort / réseau : on ignore, la saisie manuelle reste possible
    }
  }
  const onAddressChange = (v: string) => {
    setForm((f) => ({ ...f, address1: v }))
    if (debounceRef.current) clearTimeout(debounceRef.current)
    const q = v.trim()
    if (q.length < 3) { resetAutocomplete(); return }
    debounceRef.current = setTimeout(() => fetchSuggestions(q), 300)
  }
  const selectSuggestion = (s: AddressSuggestion) => {
    setForm((f) => ({ ...f, address1: s.name, zip: s.postcode, city: s.city }))
    resetAutocomplete()
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.address1 || !form.city || !form.zip) { setError('Remplis les champs obligatoires.'); return }
    setSubmitting(true); setError(null)
    // Téléphone non saisi ici : repris du profil si dispo, sinon omis.
    const payload: AddressInput = { ...form }
    if (!payload.phone || !payload.phone.trim()) delete payload.phone
    const { errors } = editingId ? await editAddress(editingId, payload) : await addAddress(payload)
    setSubmitting(false)
    if (errors.length > 0) setError(errors[0].message); else closeForm()
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-[clamp(34px,4.4vw,56px)]">Mes adresses</h1>
        {!showForm && (
          <button onClick={openAdd} className="inline-flex items-center gap-2 px-5 py-3 bg-fresh text-white text-[14px] font-semibold rounded-full hover:bg-fresh-deep transition-colors">
            <Plus className="w-4 h-4" /> Ajouter
          </button>
        )}
      </div>
      {error && <div className="bg-terracotta/10 border border-terracotta/20 text-terracotta text-sm font-medium rounded-xl px-5 py-3">{error}</div>}

      {showForm && (
        <div className="bg-white rounded-2xl border border-spruce/10 p-6 md:p-8">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-spruce text-lg">{editingId ? "Modifier l'adresse" : 'Nouvelle adresse'}</h3>
            <button onClick={closeForm} aria-label="Fermer le formulaire" className="h-11 w-11 rounded-full bg-sage flex items-center justify-center hover:bg-spruce/10 transition-colors"><X className="w-4 h-4 text-spruce" /></button>
          </div>
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Adresse avec autocomplétion (API Adresse gouv) */}
            <div>
              <label className={labelClass}>Adresse *</label>
              <div className="relative">
                <input
                  type="text"
                  value={form.address1}
                  onChange={(e) => onAddressChange(e.target.value)}
                  onFocus={() => { if (suggestions.length > 0) setShowSug(true) }}
                  onBlur={() => setTimeout(() => setShowSug(false), 150)}
                  required
                  autoComplete="off"
                  placeholder="Commence à taper ton adresse…"
                  className={inputClass}
                />
                {showSug && suggestions.length > 0 && (
                  <ul className="absolute z-20 left-0 right-0 top-full mt-1 bg-white border border-spruce/15 rounded-xl shadow-lg overflow-hidden max-h-64 overflow-y-auto">
                    {suggestions.map((s, i) => (
                      <li key={i}>
                        <button
                          type="button"
                          onMouseDown={(e) => { e.preventDefault(); selectSuggestion(s) }}
                          className="w-full text-left px-4 py-2.5 text-[13px] text-ink hover:bg-sage transition-colors flex items-start gap-2"
                        >
                          <MapPin className="w-4 h-4 text-spruce flex-shrink-0 mt-0.5" />
                          <span>{s.label}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div><label className={labelClass}>Complément <span className="text-ink-mute font-medium">(optionnel)</span></label><input type="text" value={form.address2 ?? ''} onChange={(e) => setForm({ ...form, address2: e.target.value })} className={inputClass} /></div>

            <div className="grid grid-cols-3 gap-4">
              <div><label className={labelClass}>CP *</label><input type="text" value={form.zip} onChange={(e) => setForm({ ...form, zip: e.target.value })} required className={inputClass} /></div>
              <div className="col-span-2"><label className={labelClass}>Ville *</label><input type="text" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} required className={inputClass} /></div>
            </div>

            {/* Destinataire alternatif (cadeau/travail) — masqué par défaut */}
            {!otherRecipient ? (
              <button type="button" onClick={() => setOtherRecipient(true)} className="min-h-[44px] text-[15px] underline underline-offset-[3px]">
                Livrer à un autre destinataire ?
              </button>
            ) : (
              <div className="space-y-3 rounded-xl bg-canvas border border-spruce/10 p-4">
                <div className="flex items-center justify-between">
                  <p className="text-[12px] font-semibold text-ink">Destinataire</p>
                  <button type="button" onClick={() => { setOtherRecipient(false); setForm((f) => ({ ...f, firstName: customer.firstName ?? '', lastName: customer.lastName ?? '' })) }} className="text-[12px] text-ink-mute hover:text-spruce transition-colors">
                    Utiliser mon nom
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div><label className={labelClass}>Prénom</label><input type="text" value={form.firstName ?? ''} onChange={(e) => setForm({ ...form, firstName: e.target.value })} className={inputClass} /></div>
                  <div><label className={labelClass}>Nom</label><input type="text" value={form.lastName ?? ''} onChange={(e) => setForm({ ...form, lastName: e.target.value })} className={inputClass} /></div>
                </div>
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <button type="submit" disabled={submitting} className="flex-1 inline-flex items-center justify-center gap-2 py-3.5 bg-fresh text-white text-[14px] font-semibold rounded-full hover:bg-fresh-deep transition-colors disabled:opacity-50">
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {editingId ? 'Enregistrer' : "Ajouter l'adresse"}
              </button>
              <button type="button" onClick={closeForm} className="px-6 py-3.5 text-[14px] font-semibold text-ink-mute rounded-full hover:bg-spruce/5 transition-colors">Annuler</button>
            </div>
          </form>
        </div>
      )}

      {addresses.length === 0 && !showForm ? (
        <div className="bg-white rounded-2xl border border-spruce/10 py-16 text-center">
          <div className="w-20 h-20 rounded-full bg-sage flex items-center justify-center mx-auto mb-6"><MapPin className="w-8 h-8 text-spruce" /></div>
          <p className="font-display font-bold text-spruce text-lg mb-2">Aucune adresse</p>
          <p className="text-sm text-ink-mute mb-8 font-medium max-w-sm mx-auto">Ajoute une adresse de livraison pour faciliter tes prochaines commandes.</p>
          <button onClick={openAdd} className="inline-flex items-center gap-2 px-7 py-3.5 bg-fresh text-white text-[14px] font-semibold rounded-full hover:bg-fresh-deep transition-colors">
            <Plus className="w-4 h-4" /> Ajouter une adresse
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {addresses.map((addr) => {
            const isDefault = customer.defaultAddress?.id === addr.id
            return (
              <div key={addr.id} className="rounded-carte border border-contour bg-white p-5">
                <div className="flex justify-between gap-4 max-sm:flex-col">
                  <div className="flex items-start gap-4 flex-1">
                    <div>
                      {addr.name && <p className="font-display font-bold text-ink mb-1">{addr.name}</p>}
                      <p className="text-[15px] text-ink-mute">{addr.address1}</p>
                      {addr.address2 && <p className="text-[15px] text-ink-mute">{addr.address2}</p>}
                      <p className="text-[15px] text-ink-mute">{addr.zip} {addr.city}</p>
                      <p className="text-[15px] text-ink-mute">{addr.country}</p>
                      {addr.phone && <p className="text-[15px] text-ink-mute mt-1">{addr.phone}</p>}
                      {isDefault && <span className="inline-flex items-center gap-1 mt-3 text-[11px] font-semibold text-spruce bg-sage px-3 py-1 rounded-full"><Star className="w-3 h-3" /> Adresse par défaut</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {!isDefault && (
                      <button onClick={async () => { setSettingDefaultId(addr.id); await makeDefaultAddress(addr.id); setSettingDefaultId(null) }} disabled={settingDefaultId === addr.id} title="Définir par défaut" aria-label={`Définir par défaut : ${addr.address1}`} className="h-11 w-11 rounded-full bg-sage flex items-center justify-center hover:bg-spruce/10 transition-colors disabled:opacity-50">
                        {settingDefaultId === addr.id ? <Loader2 className="w-4 h-4 text-spruce animate-spin" /> : <Star className="w-4 h-4 text-ink-mute" />}
                      </button>
                    )}
                    <button onClick={() => openEdit(addr)} title="Modifier" aria-label={`Modifier : ${addr.address1}`} className="h-11 w-11 rounded-full bg-sage flex items-center justify-center hover:bg-spruce/10 transition-colors"><Pencil className="w-4 h-4 text-spruce" /></button>
                    <button onClick={async () => { setDeletingId(addr.id); const { errors } = await removeAddress(addr.id); setDeletingId(null); if (errors.length > 0) setError(errors[0].message) }} disabled={deletingId === addr.id} title="Supprimer" aria-label={`Supprimer : ${addr.address1}`} className="h-11 w-11 rounded-full bg-terracotta/10 flex items-center justify-center hover:bg-terracotta/20 transition-colors disabled:opacity-50">
                      {deletingId === addr.id ? <Loader2 className="w-4 h-4 text-terracotta animate-spin" /> : <Trash2 className="w-4 h-4 text-terracotta" />}
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
