'use client'

import {useEffect, useState} from 'react'
import {useRouter} from 'next/navigation'
import {
    Check,
    ClipboardPlus,
    FlaskConical,
    Play,
    Plus,
    Save,
    Stethoscope,
    X,
} from 'lucide-react'

import {Alert} from '@/components/ui/alert'
import {Button} from '@/components/ui/button'
import {Input, NativeSelect} from '@/components/ui/input'
import {Label} from '@/components/ui/label'
import {Skeleton} from '@/components/ui/skeleton'
import {ApiError} from '@/lib/availability'
import {showSuccessToast} from '@/lib/toast'
import {
    addComplementaryObservation,
    closeConsultation,
    listDoctorConfirmedAppointments,
    listDoctorConsultations,
    startConsultation,
    updateConsultation,
    type ConsultationUpdateInput,
    type DoctorConfirmedAppointment,
    type DoctorConsultation,
} from '@/lib/consultations'

const SUGGESTED_DIAGNOSTICS = [
    'Bronchite aiguë',
    'Syndrome fébrile',
    'Infection respiratoire',
    'Grippe saisonnière',
    'Hypertension artérielle',
]

const longDateFormatter = new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
})

const shortDateTimeFormatter = new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
})

function capitalize(value: string): string {
    return value ? value.charAt(0).toUpperCase() + value.slice(1) : value
}

function formatBirthDateAndAge(isoDate: string | null): string {
    if (!isoDate) return 'Date de naissance non renseignée'
    const [year, month, day] = isoDate.split('-').map(Number)
    if (!year || !month || !day) return isoDate
    const now = new Date()
    let age = now.getFullYear() - year
    const hasBirthdayPassed =
        now.getMonth() + 1 > month ||
        (now.getMonth() + 1 === month && now.getDate() >= day)
    if (!hasBirthdayPassed) age -= 1
    const formatted = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`
    return `Né(e) le ${formatted} (${Math.max(age, 0)} ans)`
}

function formatSessionDate(isoDateTime: string): string {
    const parsed = new Date(isoDateTime)
    if (Number.isNaN(parsed.getTime())) return isoDateTime
    return capitalize(longDateFormatter.format(parsed))
}

function parseDiagnostics(raw: string | null): string[] {
    if (!raw) return []
    return raw
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
}

function parseNumericConstant(value: string): number | null {
    const cleaned = value.trim().replace(',', '.')
    if (!cleaned) return null
    // Si le médecin saisit "132/85", on extrait 132 pour le champ Double du backend
    const firstPart = cleaned.split('/')[0]?.trim() ?? ''
    const parsed = Number(firstPart)
    return Number.isFinite(parsed) ? parsed : null
}

function errorMessage(error: unknown): string {
    return error instanceof ApiError
        ? error.message
        : 'Une erreur est survenue. Veuillez réessayer.'
}

export function DoctorConsultations({
    initialConsultationId,
}: {
    initialConsultationId?: number | null
} = {}) {
    const router = useRouter()

    const [consultations, setConsultations] = useState<DoctorConsultation[]>([])
    const [confirmedAppointments, setConfirmedAppointments] = useState<
        DoctorConfirmedAppointment[]
    >([])
    const [selectedConsultationId, setSelectedConsultationId] = useState<number | null>(
        initialConsultationId ?? null,
    )

    const [isLoading, setIsLoading] = useState(true)
    const [loadError, setLoadError] = useState('')
    const [actionError, setActionError] = useState('')
    const [statusMessage, setStatusMessage] = useState('')

    // Champs cliniques de la consultation sélectionnée
    const [motif, setMotif] = useState('')
    const [observations, setObservations] = useState('')
    const [diagnosticTags, setDiagnosticTags] = useState<string[]>([])
    const [diagnosticInput, setDiagnosticInput] = useState('')
    const [tensionInput, setTensionInput] = useState('')
    const [temperatureInput, setTemperatureInput] = useState('')
    const [poidsInput, setPoidsInput] = useState('')
    const [tailleInput, setTailleInput] = useState('175')

    // Observation complémentaire pour une consultation clôturée (RG13)
    const [complementaryNote, setComplementaryNote] = useState('')

    // États de soumission
    const [selectedRdvToStart, setSelectedRdvToStart] = useState('')
    const [isStarting, setIsStarting] = useState(false)
    const [isSaving, setIsSaving] = useState(false)
    const [isClosing, setIsClosing] = useState(false)

    function populateForm(consultation: DoctorConsultation) {
        setMotif(consultation.motif ?? '')
        setObservations(consultation.observations ?? '')
        setDiagnosticTags(parseDiagnostics(consultation.diagnostic))
        setDiagnosticInput('')
        setTensionInput(consultation.tension != null ? String(consultation.tension) : '')
        setTemperatureInput(
            consultation.temperature != null ? String(consultation.temperature) : '',
        )
        setPoidsInput(consultation.poids != null ? String(consultation.poids) : '')
        setComplementaryNote('')
    }

    async function loadInitialData() {
        setIsLoading(true)
        setLoadError('')
        try {
            const [loadedConsultations, loadedConfirmedRdv] = await Promise.all([
                listDoctorConsultations(),
                listDoctorConfirmedAppointments(),
            ])
            const validConsultations = loadedConsultations.filter((item) => item != null)
            const validRdv = loadedConfirmedRdv.filter((item) => item != null)

            setConsultations(validConsultations)
            setConfirmedAppointments(validRdv)

            const activeOrFirst =
                (initialConsultationId != null
                    ? validConsultations.find((c) => c.id === initialConsultationId)
                    : null) ??
                validConsultations.find((c) => c.statut === 'EN_COURS') ??
                validConsultations[0] ??
                null

            if (activeOrFirst) {
                setSelectedConsultationId(activeOrFirst.id)
                populateForm(activeOrFirst)
            }
        } catch (error) {
            setLoadError(errorMessage(error))
        } finally {
            setIsLoading(false)
        }
    }

    useEffect(() => {
        void loadInitialData()
    }, [])

    const activeConsultation =
        consultations.find((item) => item.id === selectedConsultationId) ?? null

    // Rendez-vous confirmés qui n'ont pas encore de consultation créée
    const usedRendezVousIds = new Set(consultations.map((item) => item.rendezVousId))
    const startableAppointments = confirmedAppointments.filter(
        (rdv) => !usedRendezVousIds.has(rdv.id),
    )

    function handleSelectConsultation(id: number) {
        const target = consultations.find((item) => item.id === id)
        if (!target) return
        setSelectedConsultationId(target.id)
        populateForm(target)
        setActionError('')
        setStatusMessage('')
    }

    function handleAddDiagnosticTag(rawTag: string) {
        const clean = rawTag.trim()
        if (!clean) return
        if (!diagnosticTags.some((existing) => existing.toLowerCase() === clean.toLowerCase())) {
            setDiagnosticTags((current) => [...current, clean])
        }
        setDiagnosticInput('')
    }

    function handleRemoveDiagnosticTag(tagToRemove: string) {
        setDiagnosticTags((current) => current.filter((tag) => tag !== tagToRemove))
    }

    function buildUpdatePayload(): ConsultationUpdateInput {
        const pendingTag = diagnosticInput.trim()
        const allTags = pendingTag
            ? [
                  ...diagnosticTags,
                  ...(diagnosticTags.some((t) => t.toLowerCase() === pendingTag.toLowerCase())
                      ? []
                      : [pendingTag]),
              ]
            : diagnosticTags

        return {
            motif: motif.trim(),
            observations: observations.trim(),
            diagnostic: allTags.join(', '),
            tension: parseNumericConstant(tensionInput),
            temperature: parseNumericConstant(temperatureInput),
            poids: parseNumericConstant(poidsInput),
        }
    }

    async function handleStartFromAppointment(rendezVousId: number) {
        setIsStarting(true)
        setActionError('')
        setStatusMessage('')
        try {
            const created = await startConsultation(rendezVousId)
            setConsultations((current) => [created, ...current])
            setSelectedConsultationId(created.id)
            populateForm(created)
            setSelectedRdvToStart('')
            showSuccessToast('La consultation a été démarrée en direct.')
        } catch (error) {
            if (error instanceof ApiError && error.status === 409) {
                try {
                    const existingConsultations = await listDoctorConsultations()
                    const existing = existingConsultations.find(
                        (consultation) => consultation.rendezVousId === rendezVousId,
                    )
                    if (existing) {
                        setConsultations((current) => [
                            existing,
                            ...current.filter((consultation) => consultation.id !== existing.id),
                        ])
                        setSelectedConsultationId(existing.id)
                        populateForm(existing)
                        setSelectedRdvToStart('')
                        setStatusMessage(
                            existing.statut === 'EN_COURS'
                                ? 'Cette consultation était déjà démarrée.'
                                : 'Une consultation existe déjà pour ce rendez-vous ; elle a été ouverte.',
                        )
                        return
                    }
                } catch (recoveryError) {
                    setActionError(errorMessage(recoveryError))
                    return
                }
            }
            setActionError(errorMessage(error))
        } finally {
            setIsStarting(false)
        }
    }

    async function handleSaveClinicalData(): Promise<DoctorConsultation | null> {
        if (!activeConsultation) return null
        if (activeConsultation.statut !== 'EN_COURS') return activeConsultation

        setIsSaving(true)
        setActionError('')
        setStatusMessage('')
        try {
            const updated = await updateConsultation(
                activeConsultation.id,
                buildUpdatePayload(),
            )
            setConsultations((current) =>
                current.map((item) => (item.id === updated.id ? updated : item)),
            )
            populateForm(updated)
            showSuccessToast('Les données cliniques ont été enregistrées.')
            return updated
        } catch (error) {
            setActionError(errorMessage(error))
            return null
        } finally {
            setIsSaving(false)
        }
    }

    async function handleGoToPrescription() {
        if (!activeConsultation) return
        if (activeConsultation.statut === 'EN_COURS') {
            const saved = await handleSaveClinicalData()
            if (!saved) return
        }
        router.push(`/medecin/prescriptions?consultationId=${activeConsultation.id}`)
    }

    async function handleGoToExams() {
        if (!activeConsultation) return
        if (activeConsultation.statut === 'EN_COURS') {
            const saved = await handleSaveClinicalData()
            if (!saved) return
        }
        router.push(`/medecin/examens?consultationId=${activeConsultation.id}`)
    }

    async function handleCloseConsultation() {
        if (!activeConsultation || activeConsultation.statut !== 'EN_COURS') return
        setIsClosing(true)
        setActionError('')
        setStatusMessage('')
        try {
            await updateConsultation(activeConsultation.id, buildUpdatePayload())
            const closed = await closeConsultation(activeConsultation.id)
            setConsultations((current) =>
                current.map((item) => (item.id === closed.id ? closed : item)),
            )
            populateForm(closed)
            showSuccessToast('La consultation a été clôturée avec succès.')
        } catch (error) {
            setActionError(errorMessage(error))
        } finally {
            setIsClosing(false)
        }
    }

    async function handleAddComplementaryObservation() {
        if (!activeConsultation || !complementaryNote.trim()) return
        setIsSaving(true)
        setActionError('')
        setStatusMessage('')
        try {
            const updated = await addComplementaryObservation(
                activeConsultation.id,
                complementaryNote.trim(),
            )
            setConsultations((current) =>
                current.map((item) => (item.id === updated.id ? updated : item)),
            )
            populateForm(updated)
            showSuccessToast("L'observation complémentaire a été ajoutée au dossier.")
        } catch (error) {
            setActionError(errorMessage(error))
        } finally {
            setIsSaving(false)
        }
    }

    const isEditable = activeConsultation?.statut === 'EN_COURS'

    return (
        <div className="space-y-6">
            {/* En-tête affiché immédiatement dès l'ouverture */}
            {!isLoading && !loadError && activeConsultation ? (
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <div className="flex flex-wrap items-center gap-3">
                            <h1 className="text-2xl font-bold tracking-tight text-[#183b50]">
                                {activeConsultation.statut === 'EN_COURS'
                                    ? 'Consultation en cours'
                                    : activeConsultation.statut === 'TERMINEE'
                                      ? 'Consultation clôturée'
                                      : 'Consultation annulée'}
                            </h1>
                            <span
                                className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold ${
                                    activeConsultation.statut === 'EN_COURS'
                                        ? 'bg-[#fef3c7] text-[#d97706]'
                                        : activeConsultation.statut === 'TERMINEE'
                                          ? 'bg-[#dcfce7] text-[#15803d]'
                                          : 'bg-red-50 text-red-700'
                                }`}
                            >
                                {activeConsultation.statut === 'EN_COURS'
                                    ? 'En direct'
                                    : activeConsultation.statut === 'TERMINEE'
                                      ? 'Terminée'
                                      : 'Annulée'}
                            </span>
                        </div>
                        <p className="mt-1.5 text-xs text-[#5f7a86]">
                            Patient :{' '}
                            <strong className="font-bold text-[#183b50]">
                                {activeConsultation.prenomPatient}{' '}
                                {activeConsultation.nomPatient}
                            </strong>{' '}
                            • {formatBirthDateAndAge(activeConsultation.dateNaissancePatient)} •
                            Dossier #{activeConsultation.numeroDossier}
                        </p>
                    </div>
                    <p className="text-xs font-semibold text-[#5f7a86]">
                        Date de séance :{' '}
                        <span className="text-[#183b50]">
                            {formatSessionDate(activeConsultation.dateHeure)}
                        </span>
                    </p>
                </div>
            ) : (
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-[#183b50]">
                        Consultations
                    </h1>
                    <p className="mt-1.5 text-sm text-[#78909c]">
                        Démarrez et suivez vos consultations cliniques à partir de vos rendez-vous
                        confirmés.
                    </p>
                </div>
            )}

            {isLoading ? (
                <div
                    className="space-y-5"
                    aria-busy="true"
                    aria-label="Chargement des consultations"
                >
                    <Skeleton className="h-14" />
                    <div className="grid gap-6 xl:grid-cols-[1.65fr_1fr]">
                        <Skeleton className="h-96" />
                        <Skeleton className="h-96" />
                    </div>
                </div>
            ) : loadError ? (
                <Alert>
                    <p>{loadError}</p>
                    <Button
                        variant="outline"
                        className="mt-3"
                        onClick={() => void loadInitialData()}
                    >
                        Réessayer
                    </Button>
                </Alert>
            ) : (
                <>
                    {/* Barre de sélection de consultation ou démarrage depuis un RDV confirmé */}
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e7eef0] bg-white px-5 py-3.5 shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                        <div className="flex flex-wrap items-center gap-3">
                            <Label
                                htmlFor="consultation-select"
                                className="text-xs font-bold text-[#183b50]"
                            >
                                Séance :
                            </Label>
                            {consultations.length > 0 ? (
                                <NativeSelect
                                    id="consultation-select"
                                    value={selectedConsultationId ?? ''}
                                    onChange={(event) =>
                                        handleSelectConsultation(Number(event.target.value))
                                    }
                                    className="h-9 w-auto min-w-[270px] text-xs font-semibold"
                                >
                                    <option value="" disabled>Choisir une consultation…</option>
                                    {consultations.map((item) => (
                                        <option key={item.id} value={item.id}>
                                            {item.prenomPatient} {item.nomPatient} —{' '}
                                            {shortDateTimeFormatter.format(new Date(item.dateHeure))}{' '}
                                            (
                                            {item.statut === 'EN_COURS'
                                                ? 'En direct'
                                                : item.statut === 'TERMINEE'
                                                  ? 'Clôturée'
                                                  : 'Annulée'}
                                            )
                                        </option>
                                    ))}
                                </NativeSelect>
                            ) : (
                                <span className="text-xs text-[#78909c]">
                                    Aucune consultation enregistrée
                                </span>
                            )}
                        </div>

                        {startableAppointments.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2">
                                <NativeSelect
                                    aria-label="Choisir un rendez-vous confirmé à démarrer"
                                    value={selectedRdvToStart}
                                    onChange={(event) =>
                                        setSelectedRdvToStart(event.target.value)
                                    }
                                    className="h-9 w-auto min-w-[240px] text-xs"
                                >
                                    <option value="">Démarrer depuis un RDV confirmé…</option>
                                    {startableAppointments.map((rdv) => (
                                        <option key={rdv.id} value={rdv.id}>
                                            {rdv.prenomPatient} {rdv.nomPatient} —{' '}
                                            {shortDateTimeFormatter.format(new Date(rdv.dateHeure))}
                                        </option>
                                    ))}
                                </NativeSelect>
                                <Button
                                    disabled={!selectedRdvToStart || isStarting}
                                    onClick={() =>
                                        selectedRdvToStart &&
                                        void handleStartFromAppointment(
                                            Number(selectedRdvToStart),
                                        )
                                    }
                                >
                                    <Play size={14} aria-hidden="true" />
                                    {isStarting ? 'Démarrage…' : 'Démarrer'}
                                </Button>
                            </div>
                        )}
                    </div>

                    {statusMessage && (
                        <div
                            role="status"
                            className="flex items-center justify-between rounded-xl border border-[#bbf7d0] bg-[#dcfce7]/70 px-4 py-3 text-xs font-semibold text-[#15803d]"
                        >
                            <span>{statusMessage}</span>
                            <button
                                type="button"
                                onClick={() => setStatusMessage('')}
                                className="ml-4 text-xs underline"
                            >
                                Fermer
                            </button>
                        </div>
                    )}

                    {actionError && <Alert>{actionError}</Alert>}

                    {!activeConsultation ? (
                        <div className="rounded-2xl border border-dashed border-[#d9e4e7] bg-white p-10 text-center shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                            <Stethoscope
                                className="mx-auto text-[#8299a1]"
                                size={34}
                                aria-hidden="true"
                            />
                            <h2 className="mt-3 text-lg font-bold text-[#183b50]">
                                Aucune consultation en cours
                            </h2>
                            <p className="mt-1 text-sm text-[#78909c]">
                                {startableAppointments.length > 0
                                    ? 'Sélectionnez un rendez-vous confirmé ci-dessus pour démarrer une consultation en direct.'
                                    : "Dès qu'un rendez-vous est confirmé, vous pourrez démarrer la consultation ici."}
                            </p>
                        </div>
                    ) : (
                        <>
                            {/* Grille principale à 2 colonnes (Maquette 1) */}
                    <div className="grid gap-6 xl:grid-cols-[1.65fr_1fr]">
                        {/* Colonne gauche */}
                        <div className="space-y-5">
                            {/* Motif de consultation */}
                            <section className="rounded-2xl border border-[#e7eef0] bg-white p-6 shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                                <h2 className="text-sm font-bold text-[#183b50]">
                                    Motif de consultation
                                </h2>
                                <div className="mt-3 space-y-1.5">
                                    <Label
                                        htmlFor="consult-motif"
                                        className="text-xs font-medium text-[#78909c]"
                                    >
                                        Description principale
                                    </Label>
                                    <Input
                                        id="consult-motif"
                                        type="text"
                                        disabled={!isEditable}
                                        value={motif}
                                        onChange={(event) => setMotif(event.target.value)}
                                        placeholder="Ex : Toux grasse persistante et fièvre modérée depuis 48 heures"
                                        className="bg-[#f8fbfc]"
                                    />
                                </div>
                            </section>

                            {/* Observations cliniques */}
                            <section className="rounded-2xl border border-[#e7eef0] bg-white p-6 shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                                <h2 className="text-sm font-bold text-[#183b50]">
                                    Observations cliniques
                                </h2>
                                <div className="mt-3 space-y-1.5">
                                    <Label
                                        htmlFor="consult-observations"
                                        className="text-xs font-medium text-[#78909c]"
                                    >
                                        Remarques et auscultation
                                    </Label>
                                    <textarea
                                        id="consult-observations"
                                        rows={4}
                                        disabled={!isEditable}
                                        value={observations}
                                        onChange={(event) => setObservations(event.target.value)}
                                        placeholder="Auscultation pulmonaire, examen clinique, remarques..."
                                        className="w-full rounded-xl border border-[#d9e4e7] bg-[#f8fbfc] p-3.5 text-sm leading-relaxed text-[#183b50] outline-none transition-colors placeholder:text-[#8299a1] focus-visible:border-[#0e8b8c] focus-visible:ring-3 focus-visible:ring-[#0e8b8c]/15 disabled:cursor-not-allowed disabled:opacity-60"
                                    />
                                </div>

                                {activeConsultation.statut === 'TERMINEE' && (
                                    <div className="mt-4 border-t border-[#edf2f4] pt-4">
                                        <Label
                                            htmlFor="consult-complement"
                                            className="text-xs font-semibold text-[#183b50]"
                                        >
                                            Ajouter une observation complémentaire (consultation clôturée)
                                        </Label>
                                        <div className="mt-2 flex gap-2">
                                            <Input
                                                id="consult-complement"
                                                type="text"
                                                value={complementaryNote}
                                                onChange={(event) =>
                                                    setComplementaryNote(event.target.value)
                                                }
                                                placeholder="Saisir un complément d'observation..."
                                            />
                                            <Button
                                                disabled={!complementaryNote.trim() || isSaving}
                                                onClick={() =>
                                                    void handleAddComplementaryObservation()
                                                }
                                            >
                                                Ajouter
                                            </Button>
                                        </div>
                                    </div>
                                )}
                            </section>

                            {/* Diagnostics */}
                            <section className="rounded-2xl border border-[#e7eef0] bg-white p-6 shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                                <h2 className="text-sm font-bold text-[#183b50]">Diagnostics</h2>
                                <div className="mt-3 space-y-3">
                                    <Label
                                        htmlFor="consult-diagnostic"
                                        className="text-xs font-medium text-[#78909c]"
                                    >
                                        Rechercher ou ajouter un diagnostic
                                    </Label>
                                    {isEditable && (
                                        <>
                                            <div className="flex gap-2">
                                                <Input
                                                    id="consult-diagnostic"
                                                    type="text"
                                                    value={diagnosticInput}
                                                    onChange={(event) =>
                                                        setDiagnosticInput(event.target.value)
                                                    }
                                                    onKeyDown={(event) => {
                                                        if (event.key === 'Enter') {
                                                            event.preventDefault()
                                                            handleAddDiagnosticTag(diagnosticInput)
                                                        }
                                                    }}
                                                    placeholder="Ex: Grippe, Hypertension artérielle..."
                                                    className="bg-[#f8fbfc]"
                                                />
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    onClick={() =>
                                                        handleAddDiagnosticTag(diagnosticInput)
                                                    }
                                                >
                                                    <Plus size={14} aria-hidden="true" /> Ajouter
                                                </Button>
                                            </div>
                                            <div className="flex flex-wrap gap-1.5">
                                                {SUGGESTED_DIAGNOSTICS.map((suggestion) => (
                                                    <button
                                                        key={suggestion}
                                                        type="button"
                                                        onClick={() =>
                                                            handleAddDiagnosticTag(suggestion)
                                                        }
                                                        className="rounded-lg border border-[#e7eef0] bg-[#f8fbfc] px-2.5 py-1 text-[11px] font-medium text-[#5f7a86] transition hover:border-[#0e8b8c] hover:text-[#0e8b8c]"
                                                    >
                                                        + {suggestion}
                                                    </button>
                                                ))}
                                            </div>
                                        </>
                                    )}

                                    <div className="flex flex-wrap gap-2 pt-1">
                                        {diagnosticTags.length === 0 ? (
                                            <span className="text-xs text-[#90a3ae]">
                                                Aucun diagnostic saisi pour le moment.
                                            </span>
                                        ) : (
                                            diagnosticTags.map((tag) => (
                                                <span
                                                    key={tag}
                                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#e4f6f4] px-3 py-1.5 text-xs font-semibold text-[#0e8b8c]"
                                                >
                                                    {tag}
                                                    {isEditable && (
                                                        <button
                                                            type="button"
                                                            aria-label={`Retirer ${tag}`}
                                                            onClick={() =>
                                                                handleRemoveDiagnosticTag(tag)
                                                            }
                                                            className="rounded-full p-0.5 hover:bg-[#d3f1ef]"
                                                        >
                                                            <X size={12} aria-hidden="true" />
                                                        </button>
                                                    )}
                                                </span>
                                            ))
                                        )}
                                    </div>
                                </div>
                            </section>
                        </div>

                        {/* Colonne droite */}
                        <div className="space-y-5">
                            {/* Constantes relevées */}
                            <section className="rounded-2xl border border-[#e7eef0] bg-white p-6 shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                                <h2 className="text-sm font-bold text-[#183b50]">
                                    Constantes relevées
                                </h2>
                                <div className="mt-4 space-y-4">
                                    <div className="space-y-1.5">
                                        <Label
                                            htmlFor="const-tension"
                                            className="text-xs font-medium text-[#78909c]"
                                        >
                                            Tension artérielle (mmHg)
                                        </Label>
                                        <Input
                                            id="const-tension"
                                            type="text"
                                            disabled={!isEditable}
                                            value={tensionInput}
                                            onChange={(event) =>
                                                setTensionInput(event.target.value)
                                            }
                                            placeholder="132"
                                            className="bg-[#f8fbfc]"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label
                                            htmlFor="const-temp"
                                            className="text-xs font-medium text-[#78909c]"
                                        >
                                            Température (°C)
                                        </Label>
                                        <Input
                                            id="const-temp"
                                            type="number"
                                            step="0.1"
                                            disabled={!isEditable}
                                            value={temperatureInput}
                                            onChange={(event) =>
                                                setTemperatureInput(event.target.value)
                                            }
                                            placeholder="38.2"
                                            className="bg-[#f8fbfc]"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label
                                            htmlFor="const-poids"
                                            className="text-xs font-medium text-[#78909c]"
                                        >
                                            Poids (kg)
                                        </Label>
                                        <Input
                                            id="const-poids"
                                            type="number"
                                            step="0.5"
                                            disabled={!isEditable}
                                            value={poidsInput}
                                            onChange={(event) => setPoidsInput(event.target.value)}
                                            placeholder="78"
                                            className="bg-[#f8fbfc]"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label
                                            htmlFor="const-taille"
                                            className="text-xs font-medium text-[#78909c]"
                                        >
                                            Taille (cm)
                                        </Label>
                                        <Input
                                            id="const-taille"
                                            type="number"
                                            disabled={!isEditable}
                                            value={tailleInput}
                                            onChange={(event) => setTailleInput(event.target.value)}
                                            placeholder="175"
                                            className="bg-[#f8fbfc]"
                                        />
                                    </div>
                                </div>
                            </section>

                            {/* Antécédents / Informations dossier */}
                            <section className="rounded-2xl border border-[#e7eef0] bg-white p-6 shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                                <h2 className="text-sm font-bold text-[#183b50]">
                                    Antécédents &amp; Dossier médical
                                </h2>
                                <ul className="mt-3 space-y-2 text-xs text-[#5f7a86]">
                                    <li>
                                        • Dossier médical :{' '}
                                        <strong className="text-[#183b50]">
                                            #{activeConsultation.numeroDossier}
                                        </strong>
                                    </li>
                                    {activeConsultation.codePatient && (
                                        <li>
                                            • Code patient :{' '}
                                            <strong className="text-[#183b50]">
                                                {activeConsultation.codePatient}
                                            </strong>
                                        </li>
                                    )}
                                    {activeConsultation.telephonePatient && (
                                        <li>
                                            • Téléphone :{' '}
                                            <strong className="text-[#183b50]">
                                                {activeConsultation.telephonePatient}
                                            </strong>
                                        </li>
                                    )}
                                    <li>
                                        • Régime Général • Suivi dossier patient actif
                                    </li>
                                </ul>
                            </section>
                        </div>
                    </div>

                    {/* Barre d'actions inférieure conforme à la Maquette 1 */}
                    <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#e7eef0] bg-white p-4 shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                        <div className="flex flex-wrap items-center gap-3">
                            <button
                                type="button"
                                disabled={isSaving || isClosing}
                                onClick={() => void handleGoToPrescription()}
                                className="inline-flex items-center gap-2 rounded-xl border border-[#0e8b8c] bg-white px-4 py-2.5 text-xs font-semibold text-[#0e8b8c] transition hover:bg-[#eff8f7] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <ClipboardPlus size={15} aria-hidden="true" />
                                Créer une prescription
                            </button>
                            <button
                                type="button"
                                disabled={isSaving || isClosing}
                                onClick={() => void handleGoToExams()}
                                className="inline-flex items-center gap-2 rounded-xl border border-[#d8e3e8] bg-white px-4 py-2.5 text-xs font-semibold text-[#5f7a86] transition hover:border-[#0e8b8c] hover:text-[#0e8b8c] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <FlaskConical size={15} aria-hidden="true" />
                                Demander un examen
                            </button>
                        </div>

                        {isEditable && (
                            <div className="flex flex-wrap items-center gap-2.5">
                                <Button
                                    type="button"
                                    variant="outline"
                                    disabled={isSaving || isClosing}
                                    onClick={() => void handleSaveClinicalData()}
                                >
                                    <Save size={14} aria-hidden="true" />
                                    {isSaving ? 'Enregistrement…' : 'Enregistrer'}
                                </Button>
                                <button
                                    type="button"
                                    disabled={isSaving || isClosing}
                                    onClick={() => void handleCloseConsultation()}
                                    className="inline-flex items-center gap-2 rounded-xl bg-[#0e8b8c] px-5 py-2.5 text-xs font-semibold text-white shadow-[0_6px_16px_rgba(14,139,140,0.18)] transition hover:bg-[#0a7778] disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                    <Check size={15} aria-hidden="true" />
                                    {isClosing ? 'Clôture en cours…' : 'Clôturer la consultation'}
                                </button>
                            </div>
                        )}
                    </div>
                        </>
                    )}
                </>
            )}
        </div>
    )
}
