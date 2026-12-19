'use client'

import Link from 'next/link'
import {useRouter} from 'next/navigation'
import {ArrowLeft, LoaderCircle, Save} from 'lucide-react'
import {useEffect, useState, type FormEvent, type ReactNode} from 'react'
import Select, {type StylesConfig} from 'react-select'
import {
    AdminUserApiError,
    getAdminUserForEdit,
    listAdminSpecialties,
    updateAdminUser,
    type AdminSpecialty,
    type AdminUserEditData,
} from '@/lib/admin-users'
import {showSuccessToast} from '@/lib/toast'

type SpecialtyOption = {
    value: number
    label: string
}

type UserEditForm = {
    nom: string
    prenom: string
    email: string
    telephone: string
    genre: 'MASCULIN' | 'FEMININ'
    adresse: string
    dateNaissance: string
    numSecuSocial: string
    specialiteIds: number[]
}

const EMPTY_FORM: UserEditForm = {
    nom: '',
    prenom: '',
    email: '',
    telephone: '',
    genre: 'MASCULIN',
    adresse: '',
    dateNaissance: '',
    numSecuSocial: '',
    specialiteIds: [],
}

const ROLE_LABELS = {
    patient: 'Patient',
    admin: 'Administrateur',
    medecin: 'Médecin',
    secretariat: 'Secrétaire',
} as const

const specialtySelectStyles: StylesConfig<SpecialtyOption, true> = {
    control: (base, state) => ({
        ...base,
        minHeight: 42,
        borderColor: state.isFocused ? '#0e8b8c' : '#dce7e9',
        boxShadow: state.isFocused ? '0 0 0 3px rgb(14 139 140 / 15%)' : 'none',
        '&:hover': {borderColor: '#0e8b8c'},
    }),
    menu: (base) => ({...base, zIndex: 60}),
    menuList: (base) => ({...base, maxHeight: 200}),
    option: (base, state) => ({
        ...base,
        backgroundColor: state.isSelected ? '#0e8b8c' : state.isFocused ? '#eaf7f6' : 'white',
        color: state.isSelected ? 'white' : '#23465b',
    }),
    multiValue: (base) => ({...base, backgroundColor: '#eaf7f6'}),
    multiValueLabel: (base) => ({...base, color: '#087e80'}),
    placeholder: (base) => ({...base, color: '#8299a1'}),
}

const fieldClass = 'w-full rounded-xl border border-[#dce7e9] bg-white px-3.5 py-2.5 text-sm text-[#183b50] outline-none transition focus:border-[#0e8b8c] focus:ring-2 focus:ring-[#0e8b8c]/15'
const readonlyFieldClass = `${fieldClass} cursor-not-allowed bg-[#f7fafb]`

function Field({label, children, className = ''}: {
    label: string
    children: ReactNode
    className?: string
}) {
    return (
        <label className={`block ${className}`}>
            <span className="mb-1.5 block text-xs font-semibold text-[#55717e]">{label}</span>
            {children}
        </label>
    )
}

function errorMessage(error: unknown): string {
    return error instanceof AdminUserApiError
        ? error.message
        : 'Impossible de charger les informations de cet utilisateur.'
}

export function AdminUserEdit({userId}: {userId: number}) {
    const router = useRouter()
    const [user, setUser] = useState<AdminUserEditData | null>(null)
    const [form, setForm] = useState<UserEditForm>(EMPTY_FORM)
    const [specialties, setSpecialties] = useState<AdminSpecialty[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [loadError, setLoadError] = useState('')
    const [formError, setFormError] = useState('')
    const [isSaving, setIsSaving] = useState(false)
    const [reloadKey, setReloadKey] = useState(0)

    useEffect(() => {
        const controller = new AbortController()
        setIsLoading(true)
        setLoadError('')
        setFormError('')

        getAdminUserForEdit(userId, controller.signal)
            .then(async (details) => {
                let loadedSpecialties: AdminSpecialty[] = []
                if (details.role === 'medecin') {
                    loadedSpecialties = await listAdminSpecialties(controller.signal)
                }
                if (controller.signal.aborted) return

                setUser(details)
                setSpecialties(loadedSpecialties)
                setForm({
                    nom: details.nom,
                    prenom: details.prenom,
                    email: details.email,
                    telephone: details.telephone,
                    genre: details.genre,
                    adresse: details.adresse,
                    dateNaissance: details.dateNaissance,
                    numSecuSocial: details.numSecuSocial ?? '',
                    specialiteIds: details.specialiteIds,
                })
            })
            .catch((error: unknown) => {
                if (error instanceof DOMException && error.name === 'AbortError') return
                setLoadError(errorMessage(error))
            })
            .finally(() => {
                if (!controller.signal.aborted) setIsLoading(false)
            })

        return () => controller.abort()
    }, [userId, reloadKey])

    function setFormField<K extends keyof UserEditForm>(key: K, value: UserEditForm[K]) {
        setForm((current) => ({...current, [key]: value}))
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (!user || isSaving) return

        setIsSaving(true)
        setFormError('')
        try {
            await updateAdminUser(user.id, {
                nom: form.nom.trim(),
                prenom: form.prenom.trim(),
                email: form.email.trim(),
                telephone: form.telephone.trim(),
                genre: form.genre,
                adresse: form.adresse.trim(),
                dateNaissance: form.dateNaissance,
                numSecuSocial: form.numSecuSocial.trim() || undefined,
                specialiteIds: form.specialiteIds,
            })
            showSuccessToast('Les informations de l’utilisateur ont été modifiées.')
            router.replace('/admin/utilisateurs')
        } catch (error) {
            setFormError(error instanceof AdminUserApiError
                ? error.message
                : 'Impossible d’enregistrer cet utilisateur.')
        } finally {
            setIsSaving(false)
        }
    }

    const specialtyOptions = specialties.map((specialty) => ({
        value: specialty.id,
        label: specialty.libelle,
    }))

    return (
        <div className="mx-auto max-w-4xl space-y-6">
            <div>
                <Link
                    href="/admin/utilisateurs"
                    className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-[#0e8b8c] hover:underline"
                >
                    <ArrowLeft size={16} aria-hidden="true" />
                    Retour aux utilisateurs
                </Link>
                <h1 className="text-2xl font-bold tracking-tight text-[#183b50]">
                    Modifier un utilisateur
                </h1>
                <p className="mt-2 text-sm text-[#78909c]">
                    Modifiez les informations du compte et les données associées à son rôle.
                </p>
            </div>

            {isLoading ? (
                <section className="rounded-2xl border border-[#e7eef0] bg-white p-8 text-center text-sm text-[#78909c]">
                    Chargement des informations de l’utilisateur…
                </section>
            ) : loadError ? (
                <section className="space-y-4 rounded-2xl border border-[#e7eef0] bg-white p-5 sm:p-7">
                    <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                        {loadError}
                    </p>
                    <button
                        type="button"
                        onClick={() => setReloadKey((key) => key + 1)}
                        className="rounded-xl bg-[#0e8b8c] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0a7778]"
                    >
                        Réessayer
                    </button>
                </section>
            ) : user ? (
                <form
                    onSubmit={handleSubmit}
                    className="space-y-6 rounded-2xl border border-[#e7eef0] bg-white p-5 shadow-[0_4px_18px_rgba(30,76,95,0.03)] sm:p-7"
                >
                    <section className="space-y-4">
                        <div>
                            <h2 className="text-sm font-bold text-[#183b50]">Informations personnelles</h2>
                            <p className="mt-1 text-xs text-[#8299a1]">
                                Le code et le rôle du compte sont conservés.
                            </p>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field label="Prénom">
                                <input
                                    required
                                    maxLength={100}
                                    value={form.prenom}
                                    onChange={(event) => setFormField('prenom', event.target.value)}
                                    placeholder="Ex. Aïssatou"
                                    className={fieldClass}
                                />
                            </Field>
                            <Field label="Nom">
                                <input
                                    required
                                    maxLength={100}
                                    value={form.nom}
                                    onChange={(event) => setFormField('nom', event.target.value)}
                                    placeholder="Ex. Diallo"
                                    className={fieldClass}
                                />
                            </Field>
                            <Field label="Adresse e-mail">
                                <input
                                    required
                                    type="email"
                                    autoComplete="email"
                                    value={form.email}
                                    onChange={(event) => setFormField('email', event.target.value)}
                                    placeholder="nom@exemple.com"
                                    className={fieldClass}
                                />
                            </Field>
                            <Field label="Téléphone">
                                <input
                                    required
                                    type="tel"
                                    maxLength={30}
                                    value={form.telephone}
                                    onChange={(event) => setFormField('telephone', event.target.value)}
                                    placeholder="+221 77 000 00 00"
                                    className={fieldClass}
                                />
                            </Field>
                            <Field label="Date de naissance">
                                <input
                                    required
                                    type="date"
                                    value={form.dateNaissance}
                                    onChange={(event) => setFormField('dateNaissance', event.target.value)}
                                    className={fieldClass}
                                />
                            </Field>
                            <Field label="Genre">
                                <select
                                    value={form.genre}
                                    onChange={(event) =>
                                        setFormField('genre', event.target.value as UserEditForm['genre'])
                                    }
                                    className={fieldClass}
                                >
                                    <option value="MASCULIN">Masculin</option>
                                    <option value="FEMININ">Féminin</option>
                                </select>
                            </Field>
                            <Field label="Adresse" className="sm:col-span-2">
                                <input
                                    required
                                    maxLength={250}
                                    value={form.adresse}
                                    onChange={(event) => setFormField('adresse', event.target.value)}
                                    placeholder="Ex. 12, rue de la Paix"
                                    className={fieldClass}
                                />
                            </Field>
                        </div>
                    </section>

                    <section className="space-y-4 border-t border-[#edf2f2] pt-5">
                        <div>
                            <h2 className="text-sm font-bold text-[#183b50]">Compte et rôle</h2>
                            <p className="mt-1 text-xs text-[#8299a1]">
                                Le rôle ne peut pas être changé depuis la modification du compte.
                            </p>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field label="Code utilisateur">
                                <input readOnly value={user.code ?? `USER-${user.id}`} className={readonlyFieldClass} />
                            </Field>
                            <Field label="Rôle">
                                <input readOnly value={ROLE_LABELS[user.role]} className={readonlyFieldClass} />
                            </Field>

                            {user.role === 'patient' && (
                                <Field label="Numéro de sécurité sociale" className="sm:col-span-2">
                                    <input
                                        type="text"
                                        maxLength={50}
                                        autoComplete="off"
                                        value={form.numSecuSocial}
                                        onChange={(event) => setFormField('numSecuSocial', event.target.value)}
                                        placeholder="Saisir le numéro de sécurité sociale"
                                        className={fieldClass}
                                    />
                                </Field>
                            )}

                            {user.role === 'medecin' && (
                                <Field label="Spécialités" className="sm:col-span-2">
                                    <Select<SpecialtyOption, true>
                                        inputId="admin-edit-doctor-specialties"
                                        aria-label="Rechercher et sélectionner des spécialités"
                                        isMulti
                                        isSearchable
                                        closeMenuOnSelect={false}
                                        options={specialtyOptions}
                                        value={specialtyOptions.filter((option) =>
                                            form.specialiteIds.includes(option.value),
                                        )}
                                        onChange={(selected) =>
                                            setFormField(
                                                'specialiteIds',
                                                selected.map((option) => option.value),
                                            )
                                        }
                                        placeholder="Rechercher ou sélectionner des spécialités…"
                                        noOptionsMessage={() => 'Aucune spécialité trouvée'}
                                        styles={specialtySelectStyles}
                                    />
                                </Field>
                            )}
                        </div>
                    </section>

                    <p role="note" className="rounded-xl border border-[#dce9e9] bg-[#f7fafb] px-4 py-3 text-sm text-[#55717e]">
                        Le mot de passe et le statut du compte ne sont pas modifiés depuis ce formulaire.
                    </p>

                    {formError && (
                        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                            {formError}
                        </p>
                    )}

                    <div className="flex flex-wrap justify-end gap-3 border-t border-[#edf2f2] pt-5">
                        <Link
                            href="/admin/utilisateurs"
                            className="inline-flex items-center justify-center rounded-xl border border-[#dce7e9] px-4 py-2.5 text-sm font-semibold text-[#55717e] transition hover:bg-[#f7fafa]"
                        >
                            Annuler
                        </Link>
                        <button
                            type="submit"
                            disabled={isSaving}
                            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0e8b8c] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0a7778] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {isSaving
                                ? <LoaderCircle size={16} className="animate-spin" />
                                : <Save size={16} />}
                            {isSaving ? 'Enregistrement…' : 'Enregistrer les modifications'}
                        </button>
                    </div>
                </form>
            ) : null}
        </div>
    )
}
