'use client'

import {useCallback, useState} from 'react'
import {useRouter} from 'next/navigation'
import {Eye, EyeOff, ShieldCheck} from 'lucide-react'
import {getRoleRoute, getSafeReturnTo, loginUser} from '@/lib/auth'
import {MedicabBrand} from '@/components/medicab-brand'
import {GoogleSignIn} from '@/components/google-sign-in'
import {Loader} from '@/components/ui/loader'

function Brand({light = false}: {light?: boolean}) {
    return (
        <MedicabBrand className={`h-20 w-auto ${light ? 'brightness-0 invert' : ''}`}/>
    )
}

export function MedicabLogin({registrationSuccess, returnTo, googleClientId}: {registrationSuccess: boolean; returnTo?: string; googleClientId: string}) {
    const router = useRouter()
    const [showPassword, setShowPassword] = useState(false)
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [error, setError] = useState('')
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [googleProfileRequired, setGoogleProfileRequired] = useState(false)
    const [googleButtonReady, setGoogleButtonReady] = useState(false)

    const handleGoogleAuthenticated = useCallback((user: {role: 'patient' | 'medecin' | 'secretariat' | 'admin'}) => {
        router.replace(getSafeReturnTo(returnTo) ?? getRoleRoute(user.role))
        router.refresh()
    }, [router, returnTo])

    const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (isSubmitting) return
        setError('')

        const trimmedEmail = email.trim()
        if (!trimmedEmail || !password) {
            setError('Veuillez renseigner votre e-mail et votre mot de passe.')
            return
        }

        setIsSubmitting(true)

        try {
            const {user} = await loginUser({
                email: trimmedEmail,
                motDePasse: password,
            })

            router.replace(getSafeReturnTo(returnTo) ?? getRoleRoute(user.role))
            router.refresh()
        } catch (loginError) {
            setError(loginError instanceof Error ? loginError.message : 'Une erreur est survenue pendant la connexion.')
        } finally {
            setIsSubmitting(false)
        }
    }

    return (
        <main className="min-h-screen bg-[#f8fbfc]">
            <div className="flex min-h-screen">
                <aside className="relative isolate hidden min-h-screen overflow-hidden bg-gradient-to-br from-[#073e50] via-[#0a7778] to-[#12a6a0] lg:flex lg:w-[43%] lg:flex-col lg:justify-between lg:p-14">
                    <div className="absolute -right-14 -top-32 h-80 w-80 rounded-full border border-white/15"/>
                    <div className="absolute bottom-[-110px] right-[22%] h-48 w-48 rounded-full bg-[#b4f0dc]/10 blur-2xl"/>
                    <div className="relative z-10 flex justify-center items-center"><Brand light/></div>
                    <div className="relative z-10 max-w-md pb-8">
                        <div className="mb-7 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-white shadow-sm">
                            <ShieldCheck size={28} strokeWidth={1.7}/>
                        </div>
                        <h2 className="max-w-sm text-4xl font-semibold leading-[1.12] tracking-[-0.05em] text-white">
                            La gestion simplifiée de votre cabinet
                        </h2>
                        <p className="mt-5 text-[15px] leading-7 text-white/75">
                            Gagnez du temps au quotidien pour vous concentrer sur la santé de vos patients. Un espace dédié pour les médecins, secrétaires, patients et administrateurs.
                        </p>
                    </div>
                    <p className="relative z-10 text-xs text-white/60">© 2026 MédiCab. Tous droits réservés.</p>
                </aside>
                <section className="flex flex-1 items-center justify-center px-6 py-12">
                    <div className="relative w-full max-w-[430px]" aria-busy={!googleButtonReady}>
                        <div className={googleButtonReady ? '' : 'invisible'}>
                        <div className="mb-10 flex items-center justify-center lg:hidden"><Brand/></div>
                        <div className="mb-9">
                            <p className="mb-3 text-sm font-semibold text-[#0e8b8c]">Bienvenue</p>
                            <h1 className="text-3xl font-semibold tracking-[-0.04em] text-[#123a53]">Connectez-vous à votre espace</h1>
                            <p className="mt-3 text-sm leading-6 text-[#78909c]">Accédez à votre cabinet médical en toute simplicité.</p>
                        </div>
                        {registrationSuccess && (
                            <p role="status" className="mb-5 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                                Votre compte a été créé avec succès. Vous pouvez maintenant vous connecter.
                            </p>
                        )}
                        {error && (
                            <p role="alert" className="mb-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                                {error}
                            </p>
                        )}
                        {!googleProfileRequired && <form className="space-y-5" onSubmit={handleSubmit}>
                            <label className="block space-y-2">
                                <span className="text-sm font-medium text-[#24445a]">Identifiant ou e-mail</span>
                                <input
                                    className="h-12 w-full rounded-xl border border-[#d8e3e8] bg-white px-4 text-sm text-[#18374d] outline-none focus:border-[#0e8b8c] focus:ring-4 focus:ring-[#0e8b8c]/10"
                                    type="email"
                                    value={email}
                                    onChange={(event) => setEmail(event.target.value)}
                                    autoComplete="email"
                                    placeholder="votre.identifiant@medicab.sn"
                                />
                            </label>
                            <label className="block space-y-2">
                                <span className="text-sm font-medium text-[#24445a]">Mot de passe</span>
                                <span className="relative block">
                                    <input
                                        className="h-12 w-full rounded-xl border border-[#d8e3e8] bg-white px-4 pr-12 text-sm text-[#18374d] outline-none focus:border-[#0e8b8c] focus:ring-4 focus:ring-[#0e8b8c]/10"
                                        type={showPassword ? 'text' : 'password'}
                                        value={password}
                                        onChange={(event) => setPassword(event.target.value)}
                                        autoComplete="current-password"
                                        placeholder="Saisir votre mot de passe"
                                    />
                                    <button
                                        type="button"
                                        aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                                        onClick={() => setShowPassword((visible) => !visible)}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#90a3ae] hover:text-[#0e8b8c]"
                                    >
                                        {showPassword ? <EyeOff size={18}/> : <Eye size={18}/>}
                                    </button>
                                </span>
                            </label>
                            <div className="text-right">
                                <a href="/mot-de-passe-oublie" className="text-xs font-medium text-[#0e8b8c] hover:underline">
                                    Mot de passe oublié ?
                                </a>
                            </div>
                            <button
                                type="submit"
                                disabled={isSubmitting}
                                className="flex h-12 w-full items-center justify-center rounded-xl bg-gradient-to-br from-[#073e50] via-[#0a7778] to-[#12a6a0] text-sm font-semibold text-white shadow-[0_8px_20px_rgba(14,139,140,0.18)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-70"
                            >
                                {isSubmitting ? 'Connexion...' : 'Se connecter'}
                            </button>
                        </form>}
                        <GoogleSignIn clientId={googleClientId} onAuthenticated={handleGoogleAuthenticated}
                                      onProfileRequiredChange={setGoogleProfileRequired}
                                      onButtonReadyChange={setGoogleButtonReady}/>
                        {!googleProfileRequired && <p className="mt-8 text-center text-sm text-[#718894]">
                            Pas encore de compte ? <a href="/inscription" className="font-semibold text-[#0e8b8c] hover:underline">Créer un compte</a>
                        </p>}
                        </div>
                        {!googleButtonReady && <div className="absolute inset-0 z-10 flex min-h-[65vh] items-center justify-center bg-[#f8fbfc]">
                            <Loader label="Chargement de la connexion…" size={38}/>
                        </div>}
                    </div>
                </section>
            </div>
        </main>
    )
}
