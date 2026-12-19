'use client'

import {memo, useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode, type RefObject} from 'react'
import Select, {type StylesConfig} from 'react-select'
import SignatureCanvas from 'react-signature-canvas'
import Link from 'next/link'
import {ArrowRight, LoaderCircle, LockKeyhole, Save, UserRound} from 'lucide-react'
import {Alert} from '@/components/ui/alert'
import {Input, NativeSelect} from '@/components/ui/input'
import {ProfileApiError, getMyProfile, listProfileSpecialties, updateMyProfile, type ProfileData, type ProfileSpecialty, type ProfileUpdateInput} from '@/lib/profile'
import type {UserRole} from '@/lib/auth'
import {showSuccessToast} from '@/lib/toast'

type ProfileForm = {
    nom: string
    prenom: string
    email: string
    telephone: string
    genre: 'MASCULIN' | 'FEMININ'
    adresse: string
    dateNaissance: string
    numSecuSocial: string
    signatureNumerique: string
    specialiteIds: number[]
}

type SpecialtyOption = {
    value: number
    label: string
}

const EMPTY_FORM: ProfileForm = {
    nom: '',
    prenom: '',
    email: '',
    telephone: '',
    genre: 'MASCULIN',
    adresse: '',
    dateNaissance: '',
    numSecuSocial: '',
    signatureNumerique: '',
    specialiteIds: [],
}

const fieldClass = 'w-full rounded-xl border border-[#dce7e9] bg-white px-3.5 py-2.5 text-sm text-[#183b50] outline-none transition focus:border-[#0e8b8c] focus:ring-2 focus:ring-[#0e8b8c]/15'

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

function formFromProfile(profile: ProfileData): ProfileForm {
    return {
        nom: profile.nom,
        prenom: profile.prenom,
        email: profile.email,
        telephone: profile.telephone,
        genre: profile.genre,
        adresse: profile.adresse,
        dateNaissance: profile.dateNaissance,
        numSecuSocial: profile.numSecuSocial ?? '',
        signatureNumerique: profile.signatureNumerique ?? '',
        specialiteIds: profile.specialiteIds,
    }
}

const DoctorSignatureField = memo(function DoctorSignatureField({value, canvasRef, onClear, disabled}: {
    value: string
    canvasRef: RefObject<SignatureCanvas | null>
    onClear: () => void
    disabled: boolean
}) {
    useEffect(() => {
        if (value.startsWith('data:image/')) {
            canvasRef.current?.fromDataURL(value)
        }
    }, [value])

    function clearSignature() {
        canvasRef.current?.clear()
        onClear()
    }

    return (
        <div>
            <div className="aspect-[3/1] overflow-hidden rounded-xl border border-[#dce7e9] bg-white">
                <SignatureCanvas
                    ref={canvasRef}
                    penColor="#183b50"
                    clearOnResize={false}
                    canvasProps={{
                        width: 900,
                        height: 300,
                        className: 'block h-full w-full touch-none',
                        'aria-label': 'Zone de dessin de la signature',
                    }}
                />
            </div>
            <div className="mt-2 flex items-center justify-between gap-3">
                <p className="text-xs text-[#8299a1]">Dessinez votre signature dans la zone ci-dessus.</p>
                <button
                    type="button"
                    onClick={clearSignature}
                    disabled={disabled}
                    className="shrink-0 rounded-lg border border-[#dce7e9] px-3 py-1.5 text-xs font-semibold text-[#55717e] transition hover:border-[#0e8b8c] hover:text-[#0e8b8c] disabled:cursor-not-allowed disabled:opacity-60"
                >
                    Effacer
                </button>
            </div>
            {value && !value.startsWith('data:image/') && (
                <p className="mt-2 text-xs text-amber-700">
                    La signature enregistrée n’est pas une image. Redessinez-la pour la remplacer.
                </p>
            )}
        </div>
    )
})

export function ProfileSettings({role}: {role: UserRole}) {
    const [form, setForm] = useState<ProfileForm>(EMPTY_FORM)
    const signatureValueRef = useRef('')
    const signatureCanvasRef = useRef<SignatureCanvas | null>(null)
    const [specialties, setSpecialties] = useState<ProfileSpecialty[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [loadError, setLoadError] = useState('')
    const [formError, setFormError] = useState('')
    const [isSaving, setIsSaving] = useState(false)
    const [reloadKey, setReloadKey] = useState(0)
    const specialtyOptions = specialties.map(({id, libelle}) => ({value: id, label: libelle}))
    const clearSignatureValue = useCallback(() => {
        signatureValueRef.current = ''
    }, [])

    useEffect(() => {
        const controller = new AbortController()
        setIsLoading(true)
        setLoadError('')

        Promise.all([
            getMyProfile(controller.signal),
            role === 'medecin' ? listProfileSpecialties(controller.signal) : Promise.resolve([]),
        ])
            .then(([profile, availableSpecialties]) => {
                if (profile.role !== role) {
                    throw new ProfileApiError('Le profil reçu ne correspond pas au rôle du compte connecté.')
                }
                setForm(formFromProfile(profile))
                signatureValueRef.current = profile.signatureNumerique ?? ''
                setSpecialties(availableSpecialties)
            })
            .catch((error: unknown) => {
                if (error instanceof DOMException && error.name === 'AbortError') return
                setLoadError(error instanceof ProfileApiError
                    ? error.message
                    : 'Impossible de charger votre profil.')
            })
            .finally(() => {
                if (!controller.signal.aborted) setIsLoading(false)
            })

        return () => controller.abort()
    }, [role, reloadKey])

    function setFormField<K extends keyof ProfileForm>(key: K, value: ProfileForm[K]) {
        setForm((current) => ({...current, [key]: value}))
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (isSaving) return
        setIsSaving(true)
        setFormError('')

        const common = {
            nom: form.nom.trim(),
            prenom: form.prenom.trim(),
            telephone: form.telephone.trim(),
            genre: form.genre,
            adresse: form.adresse.trim(),
            dateNaissance: form.dateNaissance,
        }
        const signatureCanvas = signatureCanvasRef.current
        const signature = signatureCanvas && !signatureCanvas.isEmpty()
            ? signatureCanvas.toDataURL('image/png')
            : signatureValueRef.current

        const input: ProfileUpdateInput = role === 'patient'
            ? {...common, numSecuSocial: form.numSecuSocial.trim() || undefined}
            : role === 'medecin'
                ? {
                    ...common,
                    signatureNumerique: signature.trim(),
                    specialiteIds: form.specialiteIds,
                }
                : common

        try {
            const updated = await updateMyProfile(input)
            setForm(formFromProfile(updated))
            signatureValueRef.current = updated.signatureNumerique ?? ''
            showSuccessToast('Votre profil a été mis à jour.')
        } catch (error) {
            setFormError(error instanceof ProfileApiError
                ? error.message
                : 'Impossible de mettre à jour votre profil.')
        } finally {
            setIsSaving(false)
        }
    }

    return (
        <div className="mx-auto max-w-6xl space-y-6">
            <header>
                <h1 className="text-2xl font-bold tracking-tight text-[#183b50]">Paramètres</h1>
                <p className="mt-2 text-sm text-[#78909c]">Gérez vos informations personnelles et celles liées à votre rôle.</p>
            </header>
            <section className="flex flex-col gap-4 rounded-2xl border border-[#e7eef0] bg-white p-5 shadow-[0_4px_18px_rgba(30,76,95,0.03)] sm:flex-row sm:items-center sm:justify-between sm:p-7">
                <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e4f6f4] text-[#0e8b8c]">
                        <LockKeyhole size={19} aria-hidden="true"/>
                    </span>
                    <div>
                        <h2 className="font-bold text-[#183b50]">Sécurité du compte</h2>
                        <p className="mt-1 text-sm text-[#78909c]">Modifiez votre mot de passe depuis la page dédiée à la sécurité.</p>
                    </div>
                </div>
                <Link
                    href={`/${role}/parametres/mot-de-passe`}
                    className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#0e8b8c] px-5 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(14,139,140,0.18)] transition hover:bg-[#0a7778] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0e8b8c]/20 disabled:cursor-not-allowed disabled:opacity-60"
                >
                    Modifier le mot de passe
                    <ArrowRight size={16} aria-hidden="true"/>
                </Link>
            </section>

            {isLoading ? (
                <section className="rounded-2xl border border-[#e7eef0] bg-white p-8 text-center text-sm text-[#78909c]">
                    Chargement de votre profil…
                </section>
            ) : loadError ? (
                <section className="space-y-4 rounded-2xl border border-[#e7eef0] bg-white p-5 sm:p-7">
                    <Alert role="alert">{loadError}</Alert>
                    <button
                        type="button"
                        onClick={() => setReloadKey((key) => key + 1)}
                        className="rounded-xl bg-[#0e8b8c] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0a7778]"
                    >
                        Réessayer
                    </button>
                </section>
            ) : (
                <section className="rounded-2xl border border-[#e7eef0] bg-white p-5 shadow-[0_4px_18px_rgba(30,76,95,0.03)] sm:p-7">
                    <div className="mb-6 flex items-start gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e4f6f4] text-[#0e8b8c]">
                            <UserRound size={19} aria-hidden="true"/>
                        </span>
                        <div>
                            <h2 className="font-bold text-[#183b50]">Informations du profil</h2>
                            <p className="mt-1 text-sm text-[#78909c]">Modifiez vos coordonnées et les informations propres à votre rôle.</p>
                        </div>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-6">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field label="Prénom">
                                <Input required maxLength={100} value={form.prenom} onChange={(event) => setFormField('prenom', event.target.value)} placeholder="Votre prénom" className={fieldClass}/>
                            </Field>
                            <Field label="Nom">
                                <Input required maxLength={100} value={form.nom} onChange={(event) => setFormField('nom', event.target.value)} placeholder="Votre nom" className={fieldClass}/>
                            </Field>
                            <Field label="Adresse e-mail">
                                <Input type="email" value={form.email} readOnly aria-describedby="profile-email-note" className={`${fieldClass} cursor-not-allowed bg-[#f7fafb]`}/>
                                <span id="profile-email-note" className="mt-1 block text-xs text-[#8299a1]">L’adresse e-mail sert d’identifiant de connexion et ne peut pas être modifiée ici.</span>
                            </Field>
                            <Field label="Téléphone">
                                <Input required type="tel" maxLength={30} value={form.telephone} onChange={(event) => setFormField('telephone', event.target.value)} placeholder="+221 77 000 00 00" className={fieldClass}/>
                            </Field>
                            <Field label="Date de naissance">
                                <Input required type="date" value={form.dateNaissance} onChange={(event) => setFormField('dateNaissance', event.target.value)} className={fieldClass}/>
                            </Field>
                            <Field label="Genre">
                                <NativeSelect value={form.genre} onChange={(event) => setFormField('genre', event.target.value as ProfileForm['genre'])} className={fieldClass}>
                                    <option value="MASCULIN">Masculin</option>
                                    <option value="FEMININ">Féminin</option>
                                </NativeSelect>
                            </Field>
                            <Field label="Adresse" className="sm:col-span-2">
                                <Input required maxLength={250} value={form.adresse} onChange={(event) => setFormField('adresse', event.target.value)} placeholder="Votre adresse" className={fieldClass}/>
                            </Field>

                            {role === 'patient' && (
                                <Field label="Numéro de sécurité sociale" className="sm:col-span-2">
                                    <Input maxLength={50} autoComplete="off" value={form.numSecuSocial} onChange={(event) => setFormField('numSecuSocial', event.target.value)} placeholder="Saisir le numéro de sécurité sociale" className={fieldClass}/>
                                </Field>
                            )}

                            {role === 'medecin' && (
                                <>
                                    <div className="sm:col-span-2">
                                        <span className="mb-1.5 block text-xs font-semibold text-[#55717e]">Signature numérique</span>
                                        <DoctorSignatureField
                                            value={form.signatureNumerique}
                                            canvasRef={signatureCanvasRef}
                                            onClear={clearSignatureValue}
                                            disabled={isSaving}
                                        />
                                    </div>
                                    <Field label="Spécialités" className="sm:col-span-2">
                                        <Select<SpecialtyOption, true>
                                            inputId="profile-doctor-specialties"
                                            aria-label="Rechercher et sélectionner des spécialités"
                                            isMulti
                                            isSearchable
                                            closeMenuOnSelect={false}
                                            options={specialtyOptions}
                                            value={specialtyOptions.filter((option) => form.specialiteIds.includes(option.value))}
                                            onChange={(selected) => setFormField('specialiteIds', selected.map((option) => option.value))}
                                            placeholder="Rechercher ou sélectionner des spécialités…"
                                            noOptionsMessage={() => 'Aucune spécialité trouvée'}
                                            styles={specialtySelectStyles}
                                        />
                                    </Field>
                                </>
                            )}
                        </div>

                        {formError && <Alert role="alert">{formError}</Alert>}

                        <div className="flex justify-end border-t border-[#edf2f2] pt-5">
                            <button
                                type="submit"
                                disabled={isSaving}
                                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#0e8b8c] px-5 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(14,139,140,0.18)] transition hover:bg-[#0a7778] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0e8b8c]/20 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                {isSaving ? <LoaderCircle size={16} className="animate-spin"/> : <Save size={16}/>}
                                {isSaving ? 'Enregistrement…' : 'Enregistrer mon profil'}
                            </button>
                        </div>
                    </form>
                </section>
            )}
        </div>
    )
}
