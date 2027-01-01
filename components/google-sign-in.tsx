'use client'

import Script from 'next/script'
import {useCallback, useEffect, useRef, useState} from 'react'
import type {AuthenticatedUser, UserRole} from '@/lib/auth'

type GoogleCredentialResponse = {credential: string}
type GoogleProfile = {email: string; nom: string; prenom: string}
type GoogleAuthResponse = {user: AuthenticatedUser}

declare global {
    interface Window {
        google?: {
            accounts: {
                id: {
                    initialize: (options: {
                        client_id: string
                        callback: (response: GoogleCredentialResponse) => void
                    }) => void
                    renderButton: (container: HTMLElement, options: Record<string, string | number>) => void
                }
            }
        }
    }
}

function normalizeRole(value: unknown): UserRole | null {
    if (typeof value !== 'string') return null
    const role = value.toLowerCase()
    if (role.includes('admin')) return 'admin'
    if (role.includes('secretariat') || role.includes('secretaire')) return 'secretariat'
    if (role.includes('medecin')) return 'medecin'
    if (role.includes('patient')) return 'patient'
    return null
}

function readUser(value: unknown): AuthenticatedUser | null {
    if (typeof value !== 'object' || value === null) return null
    const record = value as Record<string, unknown>
    const role = normalizeRole(record.role)
    if (!role) return null
    return {
        identifiant: typeof record.identifiant === 'string' ? record.identifiant : null,
        nom: typeof record.nom === 'string' ? record.nom : null,
        email: typeof record.email === 'string' ? record.email : null,
        role,
    }
}

export function GoogleSignIn({
    clientId,
    onAuthenticated,
    onProfileRequiredChange,
    onButtonReadyChange,
}: {
    clientId: string
    onAuthenticated: (user: AuthenticatedUser) => void
    onProfileRequiredChange?: (required: boolean) => void
    onButtonReadyChange?: (ready: boolean) => void
}) {
    const buttonRef = useRef<HTMLDivElement>(null)
    const [scriptReady, setScriptReady] = useState(false)
    const [credential, setCredential] = useState('')
    const [profile, setProfile] = useState<GoogleProfile | null>(null)
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [error, setError] = useState('')
    const [details, setDetails] = useState({telephone: '', genre: '', adresse: '', dateNaissance: ''})

    const sendCredential = useCallback(async (idToken: string, profileDetails?: typeof details & {nom?: string; prenom?: string}) => {
        setIsSubmitting(true)
        setError('')
        try {
            const response = await fetch('/api/auth/google', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({credential: idToken, ...profileDetails}),
            })
            const body: unknown = await response.json()
            if (response.status === 428 && typeof body === 'object' && body !== null) {
                const result = body as {profile?: unknown}
                const googleProfile = result.profile as Partial<GoogleProfile> | undefined
                if (googleProfile && typeof googleProfile.email === 'string') {
                    setCredential(idToken)
                    setProfile({
                        email: googleProfile.email,
                        nom: googleProfile.nom ?? '',
                        prenom: googleProfile.prenom ?? '',
                    })
                    onProfileRequiredChange?.(true)
                    return
                }
            }
            if (!response.ok) {
                const result = body as {message?: unknown}
                throw new Error(typeof result.message === 'string' ? result.message : 'Connexion Google impossible.')
            }
            const result = body as GoogleAuthResponse
            const user = readUser(result.user)
            if (!user) throw new Error('Réponse de connexion invalide.')
            setProfile(null)
            setCredential('')
            onProfileRequiredChange?.(false)
            onAuthenticated(user)
        } catch (submissionError) {
            setError(submissionError instanceof Error ? submissionError.message : 'Connexion Google impossible.')
        } finally {
            setIsSubmitting(false)
        }
    }, [details, onAuthenticated, onProfileRequiredChange])

    const onCredential = useCallback((response: GoogleCredentialResponse) => {
        if (!response.credential) {
            setError('Google n’a pas renvoyé de jeton de connexion.')
            return
        }
        void sendCredential(response.credential)
    }, [sendCredential])

    useEffect(() => {
        if (profile) return
        if (!clientId) {
            onButtonReadyChange?.(true)
            return
        }
        onButtonReadyChange?.(false)
        if (!scriptReady || !buttonRef.current || !window.google) return

        const container = buttonRef.current
        container.replaceChildren()
        window.google.accounts.id.initialize({client_id: clientId, callback: onCredential})
        window.google.accounts.id.renderButton(container, {
            theme: 'outline',
            size: 'large',
            width: Math.max(container.clientWidth, 260),
            text: 'continue_with',
            shape: 'rectangular',
            logo_alignment: 'left',
        })

        let frame = 0
        let ready = false
        const checkVisibility = () => {
            if (ready) return
            const button = container.querySelector('iframe, [role="button"]')
            const bounds = button?.getBoundingClientRect()
            if (button && bounds && bounds.width > 0 && bounds.height > 0) {
                ready = true
                observer.disconnect()
                cancelAnimationFrame(frame)
                frame = requestAnimationFrame(() => onButtonReadyChange?.(true))
            }
        }
        const observer = new MutationObserver(checkVisibility)
        observer.observe(container, {childList: true, subtree: true, attributes: true})
        checkVisibility()
        return () => {
            observer.disconnect()
            cancelAnimationFrame(frame)
        }
    }, [clientId, onButtonReadyChange, onCredential, profile, scriptReady])

    const completeProfile = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (!profile || !credential) return
        void sendCredential(credential, {...details, nom: profile.nom, prenom: profile.prenom})
    }

    const cancelProfileCompletion = () => {
        setCredential('')
        setProfile(null)
        setError('')
        onProfileRequiredChange?.(false)
    }

    return (
        <div className="mb-7">
            <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive"
                    onLoad={() => setScriptReady(true)}
                    onError={() => {
                        setError('Le service Google ne peut pas être chargé pour le moment.')
                        onButtonReadyChange?.(true)
                    }}/>
            {profile ? (
                <form onSubmit={completeProfile} className="space-y-4 rounded-2xl border border-[#dce7eb] bg-white p-5 shadow-sm">
                    <div>
                        <h2 className="text-xl font-semibold tracking-[-0.03em] text-[#123a53]">Complétez votre profil</h2>
                        <p className="mt-1 text-sm text-[#78909c]">Quelques informations suffisent pour finaliser votre compte patient.</p>
                    </div>
                    <label className="block space-y-1.5"><span className="text-sm font-medium text-[#24445a]">Adresse e-mail</span><input value={profile.email} readOnly className="h-11 w-full rounded-xl border border-[#d8e3e8] bg-[#f6f9fa] px-3 text-sm text-[#617d89]"/></label>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <label className="block space-y-1.5"><span className="text-sm font-medium text-[#24445a]">Prénom</span><input required value={profile.prenom} onChange={event => setProfile(current => current ? {...current, prenom: event.target.value} : current)} className="h-11 w-full rounded-xl border border-[#d8e3e8] bg-white px-3 text-sm text-[#18374d]"/></label>
                        <label className="block space-y-1.5"><span className="text-sm font-medium text-[#24445a]">Nom</span><input required value={profile.nom} onChange={event => setProfile(current => current ? {...current, nom: event.target.value} : current)} className="h-11 w-full rounded-xl border border-[#d8e3e8] bg-white px-3 text-sm text-[#18374d]"/></label>
                        <label className="block space-y-1.5"><span className="text-sm font-medium text-[#24445a]">Téléphone</span><input required type="tel" autoComplete="tel" value={details.telephone} onChange={event => setDetails(current => ({...current, telephone: event.target.value}))} className="h-11 w-full rounded-xl border border-[#d8e3e8] bg-white px-3 text-sm text-[#18374d]"/></label>
                        <label className="block space-y-1.5"><span className="text-sm font-medium text-[#24445a]">Genre</span><select required value={details.genre} onChange={event => setDetails(current => ({...current, genre: event.target.value}))} className="h-11 w-full rounded-xl border border-[#d8e3e8] bg-white px-3 text-sm text-[#18374d]"><option value="">Sélectionnez</option><option value="MASCULIN">Homme</option><option value="FEMININ">Femme</option></select></label>
                        <label className="block space-y-1.5"><span className="text-sm font-medium text-[#24445a]">Date de naissance</span><input required type="date" value={details.dateNaissance} onChange={event => setDetails(current => ({...current, dateNaissance: event.target.value}))} className="h-11 w-full rounded-xl border border-[#d8e3e8] bg-white px-3 text-sm text-[#18374d]"/></label>
                        <label className="block space-y-1.5 sm:col-span-2"><span className="text-sm font-medium text-[#24445a]">Adresse</span><input required autoComplete="street-address" value={details.adresse} onChange={event => setDetails(current => ({...current, adresse: event.target.value}))} className="h-11 w-full rounded-xl border border-[#d8e3e8] bg-white px-3 text-sm text-[#18374d]"/></label>
                    </div>
                    <label className="flex items-start gap-2.5 text-sm leading-5 text-[#526f7b]"><input type="checkbox" required className="mt-1 h-4 w-4 accent-[#0e8b8c]"/>J&apos;accepte les conditions générales d&apos;utilisation.</label>
                    {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
                    <button type="submit" disabled={isSubmitting} className="flex h-11 w-full items-center justify-center rounded-xl bg-gradient-to-br from-[#073e50] via-[#0a7778] to-[#12a6a0] px-4 text-sm font-semibold text-white shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60">
                        {isSubmitting ? 'Création du compte…' : 'Créer mon compte patient'}
                    </button>
                    <button type="button" onClick={cancelProfileCompletion} className="w-full py-1 text-sm font-medium text-[#0e8b8c] hover:underline">
                        Annuler
                    </button>
                </form>
            ) : (
                <>
                    <div className="mb-4 mt-5 flex items-center gap-3 text-xs font-medium text-[#93a4ad]"><span className="h-px flex-1 bg-[#dce6ea]"/><span>ou continuer avec</span><span className="h-px flex-1 bg-[#dce6ea]"/></div>
                    {clientId ? <div ref={buttonRef} className="flex min-h-10 w-full items-center justify-center"/> : <p className="rounded-xl border border-[#dce7eb] bg-white px-4 py-3 text-center text-sm text-[#78909c]">La connexion Google sera disponible après configuration de GOOGLE_CLIENT_ID.</p>}
                    {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
                    {isSubmitting && <p role="status" className="mt-3 text-center text-sm text-[#78909c]">Connexion à Google…</p>}
                </>
            )}
        </div>
    )
}
