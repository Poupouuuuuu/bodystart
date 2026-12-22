'use client'

import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react'
import {
  getCustomer,
  loginCustomer,
  logoutCustomer,
  createCustomer,
  createAddress,
  updateAddress,
  deleteAddress,
  setDefaultAddress,
  getStoredToken,
  isTokenExpired,
  clearStoredToken,
  type Customer,
  type CustomerError,
  type AddressInput,
} from '@/lib/shopify/customer'
import { CONNEXION_PAR_CODE } from '@/lib/connexion-code/config'
import { adresseParDefaut, creerAdresse, lireMoi, modifierAdresse, seDeconnecter, supprimerAdresse } from '@/lib/connexion-code/navigateur'

interface CustomerContextType {
  customer: Customer | null
  /** Connexion par code : change avec la session, pour rattacher le panier (CartContext). */
  lien: string | null
  isLoading: boolean
  isLoggedIn: boolean
  login: (email: string, password: string) => Promise<{ errors: CustomerError[] }>
  register: (data: {
    email: string
    password: string
    firstName: string
    lastName: string
  }) => Promise<{ errors: CustomerError[] }>
  logout: () => Promise<void>
  refreshCustomer: () => Promise<void>
  addAddress: (address: AddressInput) => Promise<{ errors: CustomerError[] }>
  editAddress: (id: string, address: AddressInput) => Promise<{ errors: CustomerError[] }>
  removeAddress: (id: string) => Promise<{ errors: CustomerError[] }>
  makeDefaultAddress: (id: string) => Promise<{ errors: CustomerError[] }>
}

const CustomerContext = createContext<CustomerContextType | null>(null)

export function CustomerProvider({ children }: { children: ReactNode }) {
  const [customer, setCustomer] = useState<Customer | null>(null)
  const [lien, setLien] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const refreshCustomer = useCallback(async () => {
    if (CONNEXION_PAR_CODE) {
      try {
        const moi = await lireMoi()
        setCustomer(moi?.customer ?? null)
        setLien(moi?.lien ?? null)
      } catch (err) {
        console.warn('[compte]', err)
        setCustomer(null)
      } finally {
        setIsLoading(false)
      }
      return
    }
    const token = getStoredToken()
    if (!token || isTokenExpired()) {
      clearStoredToken()
      setCustomer(null)
      setIsLoading(false)
      return
    }
    try {
      const c = await getCustomer(token)
      setCustomer(c)
    } catch {
      clearStoredToken()
      setCustomer(null)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    refreshCustomer()
  }, [refreshCustomer])

  const login = async (email: string, password: string) => {
    const { errors } = await loginCustomer({ email, password })
    if (errors.length === 0) await refreshCustomer()
    return { errors }
  }

  const register = async (data: {
    email: string
    password: string
    firstName: string
    lastName: string
  }) => {
    const { errors } = await createCustomer(data)
    if (errors.length === 0) await refreshCustomer()
    return { errors }
  }

  const logout = async () => {
    if (CONNEXION_PAR_CODE) return seDeconnecter()
    const token = getStoredToken()
    if (token) await logoutCustomer(token)
    setCustomer(null)
  }

  /** Carnet d'adresses avec la connexion par code. */
  const enregistrer = async (demande: Promise<{ errors: CustomerError[] }>) => {
    const { errors } = await demande
    if (errors.length === 0) await refreshCustomer()
    return { errors }
  }

  const addAddress = async (address: AddressInput) => {
    if (CONNEXION_PAR_CODE) return enregistrer(creerAdresse(address))
    const token = getStoredToken()
    if (!token) return { errors: [{ code: 'TOKEN', field: [], message: 'Non connecté' }] }
    const { errors } = await createAddress(token, address)
    if (errors.length === 0) await refreshCustomer()
    return { errors }
  }

  const editAddress = async (id: string, address: AddressInput) => {
    if (CONNEXION_PAR_CODE) return enregistrer(modifierAdresse(id, address))
    const token = getStoredToken()
    if (!token) return { errors: [{ code: 'TOKEN', field: [], message: 'Non connecté' }] }
    const { errors } = await updateAddress(token, id, address)
    if (errors.length === 0) await refreshCustomer()
    return { errors }
  }

  const removeAddress = async (id: string) => {
    if (CONNEXION_PAR_CODE) return enregistrer(supprimerAdresse(id))
    const token = getStoredToken()
    if (!token) return { errors: [{ code: 'TOKEN', field: [], message: 'Non connecté' }] }
    const { errors } = await deleteAddress(token, id)
    if (errors.length === 0) await refreshCustomer()
    return { errors }
  }

  const makeDefaultAddress = async (id: string) => {
    if (CONNEXION_PAR_CODE) return enregistrer(adresseParDefaut(id))
    const token = getStoredToken()
    if (!token) return { errors: [{ code: 'TOKEN', field: [], message: 'Non connecté' }] }
    const { errors } = await setDefaultAddress(token, id)
    if (errors.length === 0) await refreshCustomer()
    return { errors }
  }

  return (
    <CustomerContext.Provider value={{
      customer,
      lien,
      isLoading,
      isLoggedIn: !!customer,
      login,
      register,
      logout,
      refreshCustomer,
      addAddress,
      editAddress,
      removeAddress,
      makeDefaultAddress,
    }}>
      {children}
    </CustomerContext.Provider>
  )
}

export function useCustomer() {
  const ctx = useContext(CustomerContext)
  if (!ctx) throw new Error('useCustomer must be used within CustomerProvider')
  return ctx
}
