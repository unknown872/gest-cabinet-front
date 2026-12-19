'use client'

import {useState, type FormEvent} from 'react'
import Link from 'next/link'
import {ArrowLeft, Eye, EyeOff, KeyRound, LoaderCircle, Save} from 'lucide-react'
import {Alert} from '@/components/ui/alert'
import {Input} from '@/components/ui/input'
import {Label} from '@/components/ui/label'
import type {UserRole} from '@/lib/auth'
import {changeProfilePassword, ProfilePasswordError} from '@/lib/profile-password'
import {showSuccessToast} from '@/lib/toast'

const fieldClass = 'w-full rounded-xl border border-[#dce7e9] bg-white px-3.5 py-2.5 text-sm text-[#183b50] outline-none transition focus:border-[#0e8b8c] focus:ring-2 focus:ring-[#0e8b8c]/15'

export function PasswordSettings({role}: {role: UserRole}) {
    const [currentPassword, setCurrentPassword] = useState('')
    const [newPassword, setNewPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
    const [showCurrentPassword, setShowCurrentPassword] = useState(false)
    const [showNewPassword, setShowNewPassword] = useState(false)
    const [showConfirmPassword, setShowConfirmPassword] = useState(false)
    const [error, setError] = useState('')
    const [isSaving, setIsSaving] = useState(false)

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (isSaving) return
        setError('')

        if (newPassword !== confirmPassword) {
            setError('Les nouveaux mots de passe ne correspondent pas.')
            return
        }
        if (currentPassword === newPassword) {
            setError('Le nouveau mot de passe doit être différent de l’ancien.')
            return
        }

        setIsSaving(true)
        try {
            await changeProfilePassword({currentPassword, newPassword})
            setCurrentPassword('')
            setNewPassword('')
            setConfirmPassword('')
            showSuccessToast('Votre mot de passe a été modifié.')
        } catch (submitError) {
            setError(submitError instanceof ProfilePasswordError
                ? submitError.message
                : 'Impossible de modifier le mot de passe. Veuillez réessayer.')
        } finally {
            setIsSaving(false)
        }
    }

    return (
        <div className="mx-auto max-w-6xl space-y-6">
            <header>
                <Link
                    href={`/${role}/parametres`}
                    className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-[#0e8b8c] hover:underline"
                >
                    <ArrowLeft size={16} aria-hidden="true"/>
                    Retour au profil
                </Link>
                <h1 className="text-2xl font-bold tracking-tight text-[#183b50]">Sécurité du compte</h1>
                <p className="mt-2 text-sm text-[#78909c]">Modifiez le mot de passe associé à votre compte.</p>
            </header>
            <section className="rounded-2xl border border-[#e7eef0] bg-white p-5 shadow-[0_4px_18px_rgba(30,76,95,0.03)] sm:p-7">
                <div className="mb-6 flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e4f6f4] text-[#0e8b8c]">
                        <KeyRound size={19} aria-hidden="true"/>
                    </span>
                    <div>
                        <h2 className="font-bold text-[#183b50]">Modifier le mot de passe</h2>
                        <p className="mt-1 text-sm text-[#78909c]">Choisissez un nouveau mot de passe d’au moins 8 caractères.</p>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="space-y-5">
                    <div className="space-y-2">
                        <Label htmlFor="current-password">Mot de passe actuel</Label>
                        <div className="relative">
                            <Input
                                id="current-password"
                                type={showCurrentPassword ? 'text' : 'password'}
                                autoComplete="current-password"
                                required
                                value={currentPassword}
                                onChange={(event) => setCurrentPassword(event.target.value)}
                                placeholder="Saisir le mot de passe actuel"
                                className={`${fieldClass} pr-11`}
                            />
                            <button
                                type="button"
                                aria-label={showCurrentPassword ? 'Masquer le mot de passe actuel' : 'Afficher le mot de passe actuel'}
                                aria-pressed={showCurrentPassword}
                                onClick={() => setShowCurrentPassword((visible) => !visible)}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#78909c] transition hover:text-[#0e8b8c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0e8b8c]/40"
                            >
                                {showCurrentPassword ? <EyeOff size={18}/> : <Eye size={18}/>}
                            </button>
                        </div>
                    </div>
                    <div className="grid gap-5 sm:grid-cols-2">
                        <div className="space-y-2">
                            <Label htmlFor="new-password">Nouveau mot de passe</Label>
                            <div className="relative">
                                <Input
                                    id="new-password"
                                    type={showNewPassword ? 'text' : 'password'}
                                    autoComplete="new-password"
                                    minLength={8}
                                    required
                                    value={newPassword}
                                    onChange={(event) => setNewPassword(event.target.value)}
                                    placeholder="8 caractères minimum"
                                    className={`${fieldClass} pr-11`}
                                />
                                <button
                                    type="button"
                                    aria-label={showNewPassword ? 'Masquer le nouveau mot de passe' : 'Afficher le nouveau mot de passe'}
                                    aria-pressed={showNewPassword}
                                    onClick={() => setShowNewPassword((visible) => !visible)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#78909c] transition hover:text-[#0e8b8c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0e8b8c]/40"
                                >
                                    {showNewPassword ? <EyeOff size={18}/> : <Eye size={18}/>}
                                </button>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="confirm-new-password">Confirmer le nouveau mot de passe</Label>
                            <div className="relative">
                                <Input
                                    id="confirm-new-password"
                                    type={showConfirmPassword ? 'text' : 'password'}
                                    autoComplete="new-password"
                                    minLength={8}
                                    required
                                    value={confirmPassword}
                                    onChange={(event) => setConfirmPassword(event.target.value)}
                                    placeholder="Saisir à nouveau le mot de passe"
                                    className={`${fieldClass} pr-11`}
                                />
                                <button
                                    type="button"
                                    aria-label={showConfirmPassword ? 'Masquer la confirmation du mot de passe' : 'Afficher la confirmation du mot de passe'}
                                    aria-pressed={showConfirmPassword}
                                    onClick={() => setShowConfirmPassword((visible) => !visible)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#78909c] transition hover:text-[#0e8b8c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0e8b8c]/40"
                                >
                                    {showConfirmPassword ? <EyeOff size={18}/> : <Eye size={18}/>}
                                </button>
                            </div>
                        </div>
                    </div>

                    {error && <Alert role="alert">{error}</Alert>}

                    <div className="flex justify-end border-t border-[#edf2f2] pt-5">
                        <button
                            type="submit"
                            disabled={isSaving}
                            className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#0e8b8c] px-5 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(14,139,140,0.18)] transition hover:bg-[#0a7778] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0e8b8c]/20 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {isSaving ? <LoaderCircle size={16} className="animate-spin"/> : <Save size={16}/>}
                            {isSaving ? 'Mise à jour…' : 'Mettre à jour le mot de passe'}
                        </button>
                    </div>
                </form>
            </section>
        </div>
    )
}
