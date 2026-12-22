'use client'

import {useEffect, useState} from 'react'
import Link from 'next/link'
import {MedicabBrand} from '@/components/medicab-brand'
import {activateAccount, requestAccountActivation} from '@/lib/account-activation'

function AuthCard({title, description, children}: {
    title: string
    description: string
    children: React.ReactNode
}) {
    return (
        <main className="flex min-h-screen items-center justify-center bg-[#f8fbfc] px-5 py-12">
            <section className="w-full max-w-md rounded-2xl border border-[#e1eaed] bg-white p-7 shadow-sm sm:p-9">
                <div className="mb-8 flex justify-center">
                    <MedicabBrand className="h-16 w-auto"/>
                </div>
                <h1 className="text-2xl font-semibold tracking-[-0.04em] text-[#123a53]">{title}</h1>
                <p className="mt-3 text-sm leading-6 text-[#78909c]">{description}</p>
                {children}
            </section>
        </main>
    )
}

export function AccountActivationForm({initialToken}: {initialToken: string}) {
    const [token, setToken] = useState(initialToken)
    const [isTokenLoaded, setIsTokenLoaded] = useState(false)
    const [needsNewLink, setNeedsNewLink] = useState(false)
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [confirmation, setConfirmation] = useState('')
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [error, setError] = useState('')
    const [activationRequested, setActivationRequested] = useState(false)
    const [activated, setActivated] = useState(false)

    useEffect(() => {
        const tokenFromUrl = initialToken
            || new URLSearchParams(window.location.search).get('token')
            || new URLSearchParams(window.location.hash.slice(1)).get('token')
            || ''
        setToken(tokenFromUrl)
        setNeedsNewLink(!tokenFromUrl)
        if (window.location.search || window.location.hash) {
            window.history.replaceState(null, '', window.location.pathname)
        }
        setIsTokenLoaded(true)
    }, [initialToken])

    async function handleActivation(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (isSubmitting) return
        setError('')

        if (password.length < 8) {
            setError('Le mot de passe doit contenir au moins 8 caractères.')
            return
        }
        if (password !== confirmation) {
            setError('Les deux mots de passe ne correspondent pas.')
            return
        }

        setIsSubmitting(true)
        try {
            await activateAccount(token, password)
            setActivated(true)
        } catch (activationError) {
            setError(activationError instanceof Error
                ? activationError.message
                : 'Le lien d’activation est invalide ou expiré. Demandez-en un nouveau.')
            setNeedsNewLink(true)
        } finally {
            setIsSubmitting(false)
        }
    }

    async function handleNewLinkRequest(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (isSubmitting) return
        setError('')
        setIsSubmitting(true)
        try {
            await requestAccountActivation(email.trim())
            setActivationRequested(true)
        } catch (requestError) {
            setError(requestError instanceof Error
                ? requestError.message
                : 'La demande n’a pas pu être traitée. Veuillez réessayer.')
        } finally {
            setIsSubmitting(false)
        }
    }

    return (
        <AuthCard
            title={activated ? 'Compte activé' : 'Activer votre compte'}
            description={activated
                ? 'Votre mot de passe est défini et votre compte est maintenant actif.'
                : 'Choisissez un mot de passe pour terminer l’activation de votre compte MédiCab.'}
        >
            {activated ? (
                <Link
                    href="/connexion"
                    className="mt-6 flex h-12 items-center justify-center rounded-xl bg-[#0e8b8c] text-sm font-semibold text-white hover:bg-[#0a7778]"
                >
                    Se connecter
                </Link>
            ) : !isTokenLoaded ? (
                <p role="status" className="mt-6 text-sm text-[#78909c]">Vérification du lien…</p>
            ) : needsNewLink ? (
                activationRequested ? (
                    <p role="status" className="mt-6 rounded-xl bg-emerald-50 px-4 py-3 text-sm leading-6 text-emerald-800">
                        Si un compte est en attente d’activation pour cette adresse, un nouveau lien valable 24 heures vient d’être envoyé.
                    </p>
                ) : (
                    <form className="mt-6 space-y-5" onSubmit={handleNewLinkRequest}>
                        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
                            Le lien est absent, invalide ou expiré. Saisissez votre adresse e-mail pour demander un nouveau lien d’activation.
                        </p>
                        <label className="block space-y-2">
                            <span className="text-sm font-medium text-[#24445a]">Adresse e-mail</span>
                            <input
                                className="h-12 w-full rounded-xl border border-[#d8e3e8] bg-white px-4 text-sm text-[#18374d] outline-none focus:border-[#0e8b8c] focus:ring-4 focus:ring-[#0e8b8c]/10"
                                type="email"
                                autoComplete="email"
                                required
                                value={email}
                                onChange={(event) => setEmail(event.target.value)}
                            />
                        </label>
                        {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="flex h-12 w-full items-center justify-center rounded-xl bg-[#0e8b8c] text-sm font-semibold text-white hover:bg-[#0a7778] disabled:cursor-not-allowed disabled:opacity-70"
                        >
                            {isSubmitting ? 'Envoi en cours…' : 'Renvoyer le lien d’activation'}
                        </button>
                    </form>
                )
            ) : (
                <form className="mt-6 space-y-5" onSubmit={handleActivation}>
                    <label className="block space-y-2">
                        <span className="text-sm font-medium text-[#24445a]">Nouveau mot de passe</span>
                        <input
                            className="h-12 w-full rounded-xl border border-[#d8e3e8] bg-white px-4 text-sm text-[#18374d] outline-none focus:border-[#0e8b8c] focus:ring-4 focus:ring-[#0e8b8c]/10"
                            type="password"
                            autoComplete="new-password"
                            minLength={8}
                            required
                            value={password}
                            onChange={(event) => setPassword(event.target.value)}
                        />
                    </label>
                    <label className="block space-y-2">
                        <span className="text-sm font-medium text-[#24445a]">Confirmer le mot de passe</span>
                        <input
                            className="h-12 w-full rounded-xl border border-[#d8e3e8] bg-white px-4 text-sm text-[#18374d] outline-none focus:border-[#0e8b8c] focus:ring-4 focus:ring-[#0e8b8c]/10"
                            type="password"
                            autoComplete="new-password"
                            minLength={8}
                            required
                            value={confirmation}
                            onChange={(event) => setConfirmation(event.target.value)}
                        />
                    </label>
                    {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
                    <button
                        type="submit"
                        disabled={isSubmitting}
                        className="flex h-12 w-full items-center justify-center rounded-xl bg-[#0e8b8c] text-sm font-semibold text-white hover:bg-[#0a7778] disabled:cursor-not-allowed disabled:opacity-70"
                    >
                        {isSubmitting ? 'Activation en cours…' : 'Définir mon mot de passe et activer'}
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setError('')
                            setNeedsNewLink(true)
                        }}
                        className="w-full text-sm font-medium text-[#0e8b8c] hover:underline"
                    >
                        Le lien a expiré ? Demander un nouvel e-mail
                    </button>
                </form>
            )}
            {!activated && <p className="mt-7 text-center text-sm text-[#718894]">
                <Link href="/connexion" className="font-semibold text-[#0e8b8c] hover:underline">
                    Retour à la connexion
                </Link>
            </p>}
        </AuthCard>
    )
}
