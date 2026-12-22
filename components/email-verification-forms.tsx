'use client'

import {useEffect, useRef, useState} from 'react'
import Link from 'next/link'
import {MedicabBrand} from '@/components/medicab-brand'
import {confirmRegistrationEmail, resendRegistrationEmail} from '@/lib/email-verification'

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

function ResendForm({initialEmail}: {initialEmail: string}) {
    const [email, setEmail] = useState(initialEmail)
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [requested, setRequested] = useState(false)
    const [error, setError] = useState('')

    async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (isSubmitting) return
        setError('')
        setIsSubmitting(true)
        try {
            await resendRegistrationEmail(email.trim())
            setRequested(true)
        } catch (requestError) {
            setError(requestError instanceof Error
                ? requestError.message
                : 'La demande n’a pas pu être traitée. Veuillez réessayer.')
        } finally {
            setIsSubmitting(false)
        }
    }

    if (requested) {
        return (
            <p role="status" className="mt-6 rounded-xl bg-emerald-50 px-4 py-3 text-sm leading-6 text-emerald-800">
                Si un compte attend la vérification de cette adresse, un nouvel e-mail de confirmation vient d’être envoyé.
            </p>
        )
    }

    return (
        <form className="mt-6 space-y-5" onSubmit={handleSubmit}>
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
                {isSubmitting ? 'Envoi en cours…' : 'Renvoyer l’e-mail de confirmation'}
            </button>
        </form>
    )
}

export function EmailVerificationPendingForm({initialEmail}: {initialEmail: string}) {
    return (
        <AuthCard
            title="Confirmez votre adresse e-mail"
            description="Votre compte est créé, mais restera inactif jusqu’à la confirmation de votre adresse."
        >
            <p className="mt-6 rounded-xl bg-[#eef8f7] px-4 py-3 text-sm leading-6 text-[#315d68]">
                Un lien de confirmation valable 24 heures a été envoyé à
                {initialEmail ? <> <strong>{initialEmail}</strong></> : ' votre adresse e-mail'}.
                Ouvrez-le pour vérifier votre adresse et activer votre compte.
            </p>
            <ResendForm initialEmail={initialEmail}/>
            <p className="mt-7 text-center text-sm text-[#718894]">
                <Link href="/connexion" className="font-semibold text-[#0e8b8c] hover:underline">
                    Retour à la connexion
                </Link>
            </p>
        </AuthCard>
    )
}

export function EmailVerificationConfirmForm({initialToken}: {initialToken: string}) {
    const [tokenLoaded, setTokenLoaded] = useState(false)
    const [confirmed, setConfirmed] = useState(false)
    const [needsNewLink, setNeedsNewLink] = useState(false)
    const [error, setError] = useState('')
    const requestedToken = useRef('')

    useEffect(() => {
        const tokenFromUrl = initialToken
            || new URLSearchParams(window.location.search).get('token')
            || new URLSearchParams(window.location.hash.slice(1)).get('token')
            || ''
        if (window.location.search || window.location.hash) {
            window.history.replaceState(null, '', window.location.pathname)
        }
        setTokenLoaded(true)
        if (!tokenFromUrl) {
            setNeedsNewLink(true)
            return
        }
        if (requestedToken.current === tokenFromUrl) return

        requestedToken.current = tokenFromUrl
        void confirmRegistrationEmail(tokenFromUrl)
            .then(() => setConfirmed(true))
            .catch((confirmationError) => {
                setError(confirmationError instanceof Error
                    ? confirmationError.message
                    : 'Le lien est invalide ou expiré. Demandez un nouvel e-mail de confirmation.')
                setNeedsNewLink(true)
            })
    }, [initialToken])

    return (
        <AuthCard
            title={confirmed ? 'Adresse e-mail vérifiée' : 'Confirmer votre adresse e-mail'}
            description={confirmed
                ? 'Votre adresse e-mail a été vérifiée et votre compte MédiCab a été activé avec succès.'
                : 'Confirmez votre adresse pour finaliser la création de votre compte MédiCab.'}
        >
            {!tokenLoaded ? (
                <p role="status" className="mt-6 text-sm text-[#78909c]">Vérification du lien…</p>
            ) : confirmed ? (
                <Link
                    href="/connexion"
                    className="mt-6 flex h-12 items-center justify-center rounded-xl bg-[#0e8b8c] text-sm font-semibold text-white hover:bg-[#0a7778]"
                >
                    Se connecter
                </Link>
            ) : needsNewLink ? (
                <>
                    <p className="mt-6 rounded-xl bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
                        Le lien est absent, invalide ou expiré. Vous pouvez demander un nouvel e-mail de confirmation.
                    </p>
                    {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
                    <ResendForm initialEmail=""/>
                </>
            ) : (
                <p role="status" className="mt-6 rounded-xl bg-[#eef8f7] px-4 py-3 text-sm leading-6 text-[#315d68]">
                    Vérification de votre adresse et activation de votre compte en cours…
                </p>
            )}
            {!confirmed && <p className="mt-7 text-center text-sm text-[#718894]">
                <Link href="/connexion" className="font-semibold text-[#0e8b8c] hover:underline">
                    Retour à la connexion
                </Link>
            </p>}
        </AuthCard>
    )
}
