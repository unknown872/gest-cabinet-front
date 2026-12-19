'use client'

import Link from 'next/link'
import {useRouter} from 'next/navigation'
import {ArrowLeft, Check, Copy, LoaderCircle, UserPlus} from 'lucide-react'
import {useEffect, useState, type FormEvent, type ReactNode} from 'react'
import Select, {type StylesConfig} from 'react-select'
import {
    AdminUserApiError,
    createAdminUser,
    listAdminSpecialties,
    type AdminSpecialty,
    type CreateAdminUserInput,
} from '@/lib/admin-users'
import {showSuccessToast} from '@/lib/toast'

type SpecialtyOption = {
    value: number
    label: string
}

type UserForm = {
    nom: string
    prenom: string
    email: string
    telephone: string
    role: CreateAdminUserInput['role']
    genre: CreateAdminUserInput['genre']
    adresse: string
    dateNaissance: string
    numSecuSocial: string
    specialiteIds: number[]
}

const INITIAL_FORM: UserForm = {
    nom: '',
    prenom: '',
    email: '',
    telephone: '',
    role: 'PATIENT',
    genre: 'MASCULIN',
    adresse: '',
    dateNaissance: '',
    numSecuSocial: '',
    specialiteIds: [],
}

const ROLE_OPTIONS: {value: CreateAdminUserInput['role']; label: string}[] = [
    {value: 'PATIENT', label: 'Patient'},
    {value: 'ADMINISTRATEUR', label: 'Administrateur'},
    {value: 'MEDECIN', label: 'Médecin'},
    {value: 'SECRETAIRE', label: 'Secrétaire'},
]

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

function generateInitialPassword(): string {
    const groups = [
        'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
        'abcdefghijklmnopqrstuvwxyz',
        '0123456789',
    ]
    const alphabet = groups.join('')
    const randomIndex = (maximum: number) => {
        const bytes = new Uint8Array(1)
        const limit = Math.floor(256 / maximum) * maximum
        do {
            crypto.getRandomValues(bytes)
        } while (bytes[0] >= limit)
        return bytes[0] % maximum
    }

    const characters = groups.map((group) => group[randomIndex(group.length)])
    while (characters.length < 20) {
        characters.push(alphabet[randomIndex(alphabet.length)])
    }
    for (let index = characters.length - 1; index > 0; index -= 1) {
        const swapIndex = randomIndex(index + 1)
        const character = characters[index]
        characters[index] = characters[swapIndex]
        characters[swapIndex] = character
    }
    return characters.join('')
}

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

export function AdminUserCreate() {
    const router = useRouter()
    const [form, setForm] = useState<UserForm>(INITIAL_FORM)
    const [formError, setFormError] = useState('')
    const [createdCredentials, setCreatedCredentials] = useState<{email: string; password: string} | null>(null)
    const [copyError, setCopyError] = useState('')
    const [passwordCopied, setPasswordCopied] = useState(false)
    const [isSaving, setIsSaving] = useState(false)
    const [specialties, setSpecialties] = useState<AdminSpecialty[]>([])
    const specialtyOptions = specialties.map((specialty) => ({
        value: specialty.id,
        label: specialty.libelle,
    }))
    const [isLoadingSpecialties, setIsLoadingSpecialties] = useState(false)
    const [specialtiesError, setSpecialtiesError] = useState('')
    const [specialtiesReloadKey, setSpecialtiesReloadKey] = useState(0)

    useEffect(() => {
        if (form.role !== 'MEDECIN') {
            setSpecialties([])
            setSpecialtiesError('')
            setIsLoadingSpecialties(false)
            return
        }

        const controller = new AbortController()
        setSpecialties([])
        setSpecialtiesError('')
        setIsLoadingSpecialties(true)
        listAdminSpecialties(controller.signal)
            .then(setSpecialties)
            .catch((error: unknown) => {
                if (error instanceof DOMException && error.name === 'AbortError') return
                setSpecialtiesError(error instanceof AdminUserApiError
                    ? error.message
                    : 'Impossible de charger les spécialités.')
            })
            .finally(() => {
                if (!controller.signal.aborted) setIsLoadingSpecialties(false)
            })

        return () => controller.abort()
    }, [form.role, specialtiesReloadKey])

    function setFormField<K extends keyof UserForm>(key: K, value: UserForm[K]) {
        setForm((current) => ({...current, [key]: value}))
    }

    async function copyInitialPassword() {
        if (!createdCredentials) return
        setCopyError('')
        try {
            await navigator.clipboard.writeText(createdCredentials.password)
            setPasswordCopied(true)
        } catch {
            setCopyError('La copie automatique a échoué. Sélectionnez le mot de passe pour le copier manuellement.')
        }
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (isSaving || createdCredentials) return
        setIsSaving(true)
        setFormError('')
        const initialPassword = generateInitialPassword()

        const common = {
            nom: form.nom.trim(),
            prenom: form.prenom.trim(),
            email: form.email.trim(),
            motDePasse: initialPassword,
            telephone: form.telephone.trim(),
            genre: form.genre,
            adresse: form.adresse.trim(),
            dateNaissance: form.dateNaissance,
        }

        let input: CreateAdminUserInput
        switch (form.role) {
            case 'PATIENT':
                input = {...common, role: form.role, numSecuSocial: form.numSecuSocial.trim() || undefined}
                break
            case 'MEDECIN':
                input = {
                    ...common,
                    role: form.role,
                    specialiteIds: form.specialiteIds,
                }
                break
            default:
                input = {...common, role: form.role}
        }

        try {
            await createAdminUser(input)
            setCreatedCredentials({email: common.email, password: initialPassword})
            showSuccessToast('Utilisateur créé. Copiez son mot de passe initial avant de quitter cette page.')
        } catch (error) {
            setFormError(error instanceof AdminUserApiError
                ? error.message
                : 'Impossible d’enregistrer cet utilisateur.')
        } finally {
            setIsSaving(false)
        }
    }

    return (
        <div className="mx-auto max-w-4xl space-y-6">
            <div>
                {!createdCredentials && (
                    <Link
                        href="/admin/utilisateurs"
                        className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-[#0e8b8c] hover:underline"
                    >
                        <ArrowLeft size={16} aria-hidden="true"/>
                        Retour aux utilisateurs
                    </Link>
                )}
                <h1 className="text-2xl font-bold tracking-tight text-[#183b50]">Ajouter un utilisateur</h1>
                <p className="mt-2 text-sm text-[#78909c]">
                    Renseignez les informations du nouveau compte et choisissez son rôle dans le cabinet.
                </p>
            </div>

            {createdCredentials ? (
                <section className="space-y-5 rounded-2xl border border-[#b8e3d2] bg-white p-5 shadow-[0_4px_18px_rgba(30,76,95,0.03)] sm:p-7" aria-labelledby="created-user-title">
                    <div>
                        <h2 id="created-user-title" className="text-lg font-bold text-[#183b50]">Utilisateur créé avec succès</h2>
                        <p className="mt-1 text-sm text-[#78909c]">
                            Transmettez ces identifiants à l’utilisateur par un canal sûr. Le mot de passe ne sera plus affiché après avoir quitté cette page.
                        </p>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Adresse e-mail">
                            <input readOnly value={createdCredentials.email} className={fieldClass}/>
                        </Field>
                        <Field label="Mot de passe initial">
                            <div className="flex gap-2">
                                <input
                                    readOnly
                                    value={createdCredentials.password}
                                    onFocus={(event) => event.currentTarget.select()}
                                    autoComplete="off"
                                    className={fieldClass}
                                />
                                <button
                                    type="button"
                                    onClick={() => void copyInitialPassword()}
                                    className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-[#dce7e9] px-3 text-sm font-semibold text-[#55717e] transition hover:bg-[#f7fafa]"
                                >
                                    {passwordCopied ? <Check size={16}/> : <Copy size={16}/>}
                                    {passwordCopied ? 'Copié' : 'Copier'}
                                </button>
                            </div>
                            {copyError && <span role="alert" className="mt-1 block text-xs text-red-700">{copyError}</span>}
                        </Field>
                    </div>
                    <div className="flex justify-end border-t border-[#edf2f2] pt-5">
                        <button
                            type="button"
                            onClick={() => router.replace('/admin/utilisateurs')}
                            className="inline-flex items-center gap-2 rounded-xl bg-[#0e8b8c] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0a7778]"
                        >
                            <ArrowLeft size={16} aria-hidden="true"/>
                            Retour aux utilisateurs
                        </button>
                    </div>
                </section>
            ) : <form
                onSubmit={handleSubmit}
                className="space-y-6 rounded-2xl border border-[#e7eef0] bg-white p-5 shadow-[0_4px_18px_rgba(30,76,95,0.03)] sm:p-7"
            >
                <section className="space-y-4">
                    <h2 className="text-sm font-bold text-[#183b50]">Informations personnelles</h2>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Prénom">
                            <input required maxLength={100} value={form.prenom} onChange={(event) => setFormField('prenom', event.target.value)} placeholder="Ex. Aïssatou" className={fieldClass}/>
                        </Field>
                        <Field label="Nom">
                            <input required maxLength={100} value={form.nom} onChange={(event) => setFormField('nom', event.target.value)} placeholder="Ex. Diallo" className={fieldClass}/>
                        </Field>
                        <Field label="Adresse e-mail">
                            <input required type="email" autoComplete="email" value={form.email} onChange={(event) => setFormField('email', event.target.value)} placeholder="nom@exemple.com" className={fieldClass}/>
                        </Field>
                        <Field label="Téléphone">
                            <input required type="tel" maxLength={30} value={form.telephone} onChange={(event) => setFormField('telephone', event.target.value)} placeholder="+221 77 000 00 00" className={fieldClass}/>
                        </Field>
                        <Field label="Date de naissance">
                            <input required type="date" value={form.dateNaissance} onChange={(event) => setFormField('dateNaissance', event.target.value)} className={fieldClass}/>
                        </Field>
                        <Field label="Genre">
                            <select value={form.genre} onChange={(event) => setFormField('genre', event.target.value as UserForm['genre'])} className={fieldClass}>
                                <option value="MASCULIN">Masculin</option>
                                <option value="FEMININ">Féminin</option>
                            </select>
                        </Field>
                        <Field label="Adresse" className="sm:col-span-2">
                            <input required maxLength={250} value={form.adresse} onChange={(event) => setFormField('adresse', event.target.value)} placeholder="Ex. 12, rue de la Paix" className={fieldClass}/>
                        </Field>
                    </div>
                </section>

                <section className="space-y-4 border-t border-[#edf2f2] pt-5">
                    <h2 className="text-sm font-bold text-[#183b50]">Accès et rôle</h2>
                    <p role="note" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                        Un mot de passe initial unique sera généré automatiquement. Il s’affichera après la création pour que vous puissiez le copier et le transmettre à l’utilisateur.
                    </p>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Rôle">
                            <select value={form.role} onChange={(event) => setFormField('role', event.target.value as UserForm['role'])} className={fieldClass}>
                                {ROLE_OPTIONS.map(({value, label}) => <option key={value} value={value}>{label}</option>)}
                            </select>
                        </Field>

                        {form.role === 'PATIENT' && (
                            <Field label="Numéro de sécurité sociale">
                                <input type="text" maxLength={50} autoComplete="off" value={form.numSecuSocial} onChange={(event) => setFormField('numSecuSocial', event.target.value)} placeholder="Saisir le numéro de sécurité sociale" className={fieldClass}/>
                            </Field>
                        )}

                        {form.role === 'MEDECIN' && (
                            <>
                                <Field label="Spécialités" className="sm:col-span-2">
                                    <Select<SpecialtyOption, true>
                                        inputId="admin-doctor-specialties"
                                        aria-label="Rechercher et sélectionner des spécialités"
                                        isMulti
                                        isSearchable
                                        closeMenuOnSelect={false}
                                        options={specialtyOptions}
                                        value={specialtyOptions.filter((option) => form.specialiteIds.includes(option.value))}
                                        onChange={(selected) => setFormField(
                                            'specialiteIds',
                                            selected.map((option) => option.value),
                                        )}
                                        isDisabled={isLoadingSpecialties || Boolean(specialtiesError)}
                                        isLoading={isLoadingSpecialties}
                                        placeholder="Rechercher ou sélectionner des spécialités…"
                                        noOptionsMessage={() => 'Aucune spécialité trouvée'}
                                        loadingMessage={() => 'Chargement des spécialités…'}
                                        aria-describedby={specialtiesError ? 'create-specialties-error' : undefined}
                                        styles={specialtySelectStyles}
                                    />
                                    <span className="mt-1 block text-xs text-[#8299a1]">
                                        {specialtiesError
                                            ? <span id="create-specialties-error" className="text-red-700">{specialtiesError}</span>
                                            : 'Saisissez quelques lettres pour filtrer les spécialités, puis sélectionnez-en une ou plusieurs.'}
                                    </span>
                                    {specialtiesError && (
                                        <button
                                            type="button"
                                            onClick={() => setSpecialtiesReloadKey((key) => key + 1)}
                                            className="mt-2 text-xs font-semibold text-[#0e8b8c] underline"
                                        >
                                            Réessayer
                                        </button>
                                    )}
                                </Field>
                            </>
                        )}
                    </div>
                </section>

                {formError && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{formError}</p>}

                <div className="flex flex-wrap justify-end gap-3 border-t border-[#edf2f2] pt-5">
                    <Link
                        href="/admin/utilisateurs"
                        className="inline-flex items-center justify-center rounded-xl border border-[#dce7e9] px-4 py-2.5 text-sm font-semibold text-[#55717e] transition hover:bg-[#f7fafa]"
                    >
                        Annuler
                    </Link>
                    <button
                        type="submit"
                        disabled={isSaving || (form.role === 'MEDECIN' && (isLoadingSpecialties || Boolean(specialtiesError)))}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0e8b8c] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0a7778] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        {isSaving ? <LoaderCircle size={16} className="animate-spin"/> : <UserPlus size={16}/>}
                        {isSaving ? 'Création en cours…' : 'Créer le compte'}
                    </button>
                </div>
            </form>}
        </div>
    )
}
