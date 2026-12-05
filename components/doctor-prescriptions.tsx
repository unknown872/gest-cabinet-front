'use client'

import {useEffect, useState, type FormEvent} from 'react'
import {useRouter} from 'next/navigation'
import {
    ArrowLeft,
    FileDown,
    Pencil,
    Plus,
    Trash2,
} from 'lucide-react'

import {Alert} from '@/components/ui/alert'
import {Button} from '@/components/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import {Input, NativeSelect} from '@/components/ui/input'
import {Label} from '@/components/ui/label'
import {Skeleton} from '@/components/ui/skeleton'
import type {AuthenticatedUser} from '@/lib/auth'
import {ApiError} from '@/lib/availability'
import {
    listDoctorConsultations,
    type DoctorConsultation,
} from '@/lib/consultations'
import {
    addPrescriptionLine,
    createPrescription,
    decodeDosageAndPosologie,
    deletePrescriptionLine,
    encodeDosageAndPosologie,
    getPrescriptionPdfUrl,
    listDoctorPrescriptions,
    updatePrescription,
    updatePrescriptionLine,
    validatePrescription,
    type Prescription,
    type PrescriptionLine,
} from '@/lib/prescriptions'

type LocalLineItem = {
    localId: string
    backendId: number | null
    medicament: string
    dosage: string
    posologie: string
    frequence: string
    duree: string
}

const EMPTY_LINE_FORM = {
    medicament: '',
    dosage: '1 comprimé',
    posologie: 'Voie orale',
    frequence: '3x / jour',
    duree: '7 jours',
}

const QUICK_MEDICATIONS = [
    {
        medicament: 'Amoxicilline 500mg',
        dosage: '1 comprimé',
        posologie: 'Voie orale',
        frequence: '3x / jour',
        duree: '7 jours',
    },
    {
        medicament: 'Paracétamol 1g',
        dosage: '1 comprimé',
        posologie: 'Si douleur',
        frequence: 'Toutes les 6h',
        duree: '5 jours',
    },
    {
        medicament: 'Ibuprofène 400mg',
        dosage: '1 comprimé',
        posologie: 'Au cours du repas',
        frequence: '2x / jour',
        duree: '5 jours',
    },
]

const longDateFormatter = new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
})

function capitalize(value: string): string {
    return value ? value.charAt(0).toUpperCase() + value.slice(1) : value
}

function formatDateFr(isoDateTime: string | null | undefined): string {
    if (!isoDateTime) return 'Date du jour'
    const parsed = new Date(isoDateTime)
    if (Number.isNaN(parsed.getTime())) return isoDateTime
    return capitalize(longDateFormatter.format(parsed))
}

function computeAgeLabel(birthDateIso: string | null | undefined): string {
    if (!birthDateIso) return 'Régime Général'
    const [year, month, day] = birthDateIso.split('-').map(Number)
    if (!year || !month || !day) return 'Régime Général'
    const now = new Date()
    let age = now.getFullYear() - year
    const passed =
        now.getMonth() + 1 > month ||
        (now.getMonth() + 1 === month && now.getDate() >= day)
    if (!passed) age -= 1
    return `${Math.max(age, 0)} ans • Régime Général`
}

function toLocalLines(lines: PrescriptionLine[]): LocalLineItem[] {
    return lines.map((line) => {
        const decoded = decodeDosageAndPosologie(line.posologie)
        return {
            localId: `server-${line.id}`,
            backendId: line.id,
            medicament: line.medicament,
            dosage: decoded.dosage,
            posologie: decoded.posologie,
            frequence: line.instructions?.trim() || '—',
            duree: line.dureeTraitement?.trim() || '—',
        }
    })
}

function errorMessage(error: unknown): string {
    return error instanceof ApiError
        ? error.message
        : 'Une erreur est survenue. Veuillez réessayer.'
}

export function DoctorPrescriptions({
    initialConsultationId,
    user,
}: {
    initialConsultationId?: number | null
    user: AuthenticatedUser | null
}) {
    const router = useRouter()

    const [consultations, setConsultations] = useState<DoctorConsultation[]>([])
    const [prescriptions, setPrescriptions] = useState<Prescription[]>([])

    const [selectedConsultationId, setSelectedConsultationId] = useState<number | null>(
        initialConsultationId ?? null,
    )
    const [activePrescription, setActivePrescription] = useState<Prescription | null>(null)
    const [lines, setLines] = useState<LocalLineItem[]>([])
    const [instructionsGenerales, setInstructionsGenerales] = useState('')

    const [isLoading, setIsLoading] = useState(true)
    const [loadError, setLoadError] = useState('')
    const [actionError, setActionError] = useState('')
    const [statusMessage, setStatusMessage] = useState('')

    const [isSavingDraft, setIsSavingDraft] = useState(false)
    const [isValidating, setIsValidating] = useState(false)

    // Modale d'ajout / édition d'une ligne de médicament
    const [lineDialogOpen, setLineDialogOpen] = useState(false)
    const [editingLine, setEditingLine] = useState<LocalLineItem | null>(null)
    const [lineForm, setLineForm] = useState(EMPTY_LINE_FORM)
    const [lineFormError, setLineFormError] = useState('')
    const [isSavingLine, setIsSavingLine] = useState(false)

    function selectPrescriptionIntoState(prescription: Prescription) {
        setActivePrescription(prescription)
        setSelectedConsultationId(prescription.consultationId)
        setLines(toLocalLines(prescription.lignes ?? []))
        setInstructionsGenerales(prescription.instructionsGenerales ?? '')
    }

    function selectConsultationIntoState(
        consultationId: number,
        allPrescriptions: Prescription[],
    ) {
        setSelectedConsultationId(consultationId)
        const existingForConsultation =
            allPrescriptions.find(
                (p) => p.consultationId === consultationId && p.statut === 'BROUILLON',
            ) ??
            allPrescriptions.find((p) => p.consultationId === consultationId) ??
            null

        if (existingForConsultation) {
            selectPrescriptionIntoState(existingForConsultation)
        } else {
            setActivePrescription(null)
            setLines([])
            setInstructionsGenerales('')
        }
    }

    async function loadInitialData() {
        setIsLoading(true)
        setLoadError('')
        try {
            const [loadedConsultations, loadedPrescriptions] = await Promise.all([
                listDoctorConsultations(),
                listDoctorPrescriptions(),
            ])
            const validConsultations = loadedConsultations.filter((item) => item != null)
            const validPrescriptions = loadedPrescriptions.filter((item) => item != null)

            setConsultations(validConsultations)
            setPrescriptions(validPrescriptions)

            const targetConsultation =
                (initialConsultationId
                    ? validConsultations.find((c) => c.id === initialConsultationId)
                    : null) ??
                validConsultations.find((c) => c.statut === 'EN_COURS') ??
                validConsultations[0] ??
                null

            if (targetConsultation) {
                selectConsultationIntoState(targetConsultation.id, validPrescriptions)
            } else if (validPrescriptions[0]) {
                selectPrescriptionIntoState(validPrescriptions[0])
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

    const currentStatus = activePrescription?.statut ?? 'BROUILLON'
    const isEditable =
        currentStatus === 'BROUILLON' &&
        (!activeConsultation || activeConsultation.statut === 'EN_COURS')

    const patientName = activeConsultation
        ? `${activeConsultation.prenomPatient} ${activeConsultation.nomPatient}`
        : activePrescription
          ? `${activePrescription.prenomPatient ?? ''} ${activePrescription.nomPatient ?? ''}`.trim()
          : 'Patient'

    const patientSubline = activeConsultation
        ? computeAgeLabel(activeConsultation.dateNaissancePatient)
        : activePrescription?.numeroDossier
          ? `Dossier #${activePrescription.numeroDossier} • Régime Général`
          : 'Régime Général'

    const consultationDateLabel = activeConsultation
        ? formatDateFr(activeConsultation.dateHeure)
        : formatDateFr(activePrescription?.dateEmission)

    const consultationMotif =
        activeConsultation?.motif || 'Consultation médicale'

    const doctorName = activePrescription?.nomMedecin
        ? `Dr. ${[activePrescription.prenomMedecin, activePrescription.nomMedecin].filter(Boolean).join(' ')}`
        : user?.nom
          ? `Dr. ${user.nom}`
          : 'Médecin prescripteur'

    const doctorSubline = activePrescription?.specialiteMedecin
        ? activePrescription.specialiteMedecin
        : user?.identifiant
          ? `Code : ${user.identifiant}`
          : 'Médecin Généraliste'

    function openAddLineModal() {
        setEditingLine(null)
        setLineForm(EMPTY_LINE_FORM)
        setLineFormError('')
        setLineDialogOpen(true)
    }

    function openEditLineModal(item: LocalLineItem) {
        setEditingLine(item)
        setLineForm({
            medicament: item.medicament,
            dosage: item.dosage === '—' ? '' : item.dosage,
            posologie: item.posologie === '—' ? '' : item.posologie,
            frequence: item.frequence === '—' ? '' : item.frequence,
            duree: item.duree === '—' ? '' : item.duree,
        })
        setLineFormError('')
        setLineDialogOpen(true)
    }

    async function handleSaveLine(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        const cleanMedicament = lineForm.medicament.trim()
        if (!cleanMedicament) {
            setLineFormError('Le nom du médicament est obligatoire.')
            return
        }

        const linePayload = {
            medicament: cleanMedicament,
            posologie: encodeDosageAndPosologie(lineForm.dosage, lineForm.posologie),
            instructions: lineForm.frequence.trim(),
            dureeTraitement: lineForm.duree.trim(),
        }

        // Si la prescription existe déjà en base, on synchronise directement la ligne via l'endpoint dédié
        if (activePrescription) {
            setIsSavingLine(true)
            setLineFormError('')
            try {
                const updated =
                    editingLine && editingLine.backendId != null
                        ? await updatePrescriptionLine(
                              activePrescription.id,
                              editingLine.backendId,
                              linePayload,
                          )
                        : await addPrescriptionLine(activePrescription.id, linePayload)

                setPrescriptions((current) =>
                    current.map((item) => (item.id === updated.id ? updated : item)),
                )
                selectPrescriptionIntoState(updated)
                setLineDialogOpen(false)
            } catch (error) {
                setLineFormError(errorMessage(error))
            } finally {
                setIsSavingLine(false)
            }
            return
        }

        // Sinon, la prescription est encore en cours de rédaction locale avant le premier enregistrement
        if (editingLine) {
            setLines((current) =>
                current.map((item) =>
                    item.localId === editingLine.localId
                        ? {
                              ...item,
                              medicament: cleanMedicament,
                              dosage: lineForm.dosage.trim() || '—',
                              posologie: lineForm.posologie.trim() || '—',
                              frequence: lineForm.frequence.trim() || '—',
                              duree: lineForm.duree.trim() || '—',
                          }
                        : item,
                ),
            )
        } else {
            setLines((current) => [
                ...current,
                {
                    localId: `draft-${Date.now()}-${current.length}`,
                    backendId: null,
                    medicament: cleanMedicament,
                    dosage: lineForm.dosage.trim() || '—',
                    posologie: lineForm.posologie.trim() || '—',
                    frequence: lineForm.frequence.trim() || '—',
                    duree: lineForm.duree.trim() || '—',
                },
            ])
        }
        setLineDialogOpen(false)
    }

    async function handleRemoveLine(item: LocalLineItem) {
        if (activePrescription && item.backendId != null) {
            setActionError('')
            try {
                const updated = await deletePrescriptionLine(
                    activePrescription.id,
                    item.backendId,
                )
                setPrescriptions((current) =>
                    current.map((p) => (p.id === updated.id ? updated : p)),
                )
                selectPrescriptionIntoState(updated)
            } catch (error) {
                setActionError(errorMessage(error))
            }
            return
        }
        setLines((current) => current.filter((line) => line.localId !== item.localId))
    }

    async function persistDraft(): Promise<Prescription | null> {
        if (!selectedConsultationId) {
            setActionError(
                'Veuillez sélectionner une consultation en cours avant d’enregistrer une prescription.',
            )
            return null
        }

        setIsSavingDraft(true)
        setActionError('')
        setStatusMessage('')
        try {
            let saved: Prescription
            if (!activePrescription) {
                saved = await createPrescription(selectedConsultationId, {
                    instructionsGenerales: instructionsGenerales.trim(),
                    lignes: lines.map((line) => ({
                        medicament: line.medicament,
                        posologie: encodeDosageAndPosologie(
                            line.dosage === '—' ? '' : line.dosage,
                            line.posologie === '—' ? '' : line.posologie,
                        ),
                        instructions: line.frequence === '—' ? '' : line.frequence,
                        dureeTraitement: line.duree === '—' ? '' : line.duree,
                    })),
                })
                setPrescriptions((current) => [saved, ...current])
            } else {
                saved = await updatePrescription(activePrescription.id, {
                    instructionsGenerales: instructionsGenerales.trim(),
                })
                setPrescriptions((current) =>
                    current.map((item) => (item.id === saved.id ? saved : item)),
                )
            }
            selectPrescriptionIntoState(saved)
            setStatusMessage('Le brouillon de la prescription a été enregistré.')
            return saved
        } catch (error) {
            setActionError(errorMessage(error))
            return null
        } finally {
            setIsSavingDraft(false)
        }
    }

    async function handleValidatePrescription() {
        if (lines.length === 0) {
            setActionError(
                "Une prescription doit comporter au minimum une ligne de médicament avant d'être validée (RG17).",
            )
            return
        }

        setIsValidating(true)
        setActionError('')
        setStatusMessage('')
        try {
            const draft = await persistDraft()
            if (!draft) return

            const validated = await validatePrescription(draft.id)
            setPrescriptions((current) =>
                current.map((item) => (item.id === validated.id ? validated : item)),
            )
            selectPrescriptionIntoState(validated)
            setStatusMessage(
                "La prescription a été validée avec succès. L'ordonnance officielle PDF est prête.",
            )
        } catch (error) {
            setActionError(errorMessage(error))
        } finally {
            setIsValidating(false)
        }
    }

    return (
        <div className="space-y-6">
            {/* En-tête conforme à la Maquette 2 affiché immédiatement */}
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-[#183b50]">
                        {isLoading || (!activeConsultation && !activePrescription)
                            ? 'Prescriptions'
                            : activePrescription
                              ? `Prescription #${activePrescription.id} — ${patientName}`
                              : `Nouvelle prescription — ${patientName}`}
                    </h1>
                    <p className="mt-1.5 text-sm text-[#78909c]">
                        Rédiger l&apos;ordonnance médicale officielle suite à la consultation.
                    </p>
                </div>
                {!isLoading && !loadError && (
                    <span
                        className={`inline-flex items-center rounded-full px-4 py-1.5 text-xs font-bold ${
                            currentStatus === 'VALIDEE'
                                ? 'bg-[#dcfce7] text-[#15803d]'
                                : currentStatus === 'ANNULEE'
                                  ? 'bg-red-50 text-red-700'
                                  : 'bg-[#fef3c7] text-[#d97706]'
                        }`}
                    >
                        Statut :{' '}
                        {currentStatus === 'VALIDEE'
                            ? 'Validée'
                            : currentStatus === 'ANNULEE'
                              ? 'Annulée'
                              : 'Brouillon'}
                    </span>
                )}
            </div>

            {isLoading ? (
                <div
                    className="space-y-5"
                    aria-busy="true"
                    aria-label="Chargement de la prescription"
                >
                    <Skeleton className="h-14" />
                    <div className="grid gap-6 xl:grid-cols-[1.65fr_1fr]">
                        <Skeleton className="h-96" />
                        <Skeleton className="h-80" />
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
                    {/* Barre de sélection rapide de la consultation / ordonnance existante */}
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e7eef0] bg-white px-5 py-3.5 shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                        <div className="flex flex-wrap items-center gap-3">
                            <Label
                                htmlFor="prescription-consultation-select"
                                className="text-xs font-bold text-[#183b50]"
                            >
                                Consultation associée :
                            </Label>
                            {consultations.length > 0 ? (
                                <NativeSelect
                                    id="prescription-consultation-select"
                                    value={selectedConsultationId ?? ''}
                                    onChange={(event) => {
                                        const id = Number(event.target.value)
                                        setActionError('')
                                        setStatusMessage('')
                                        selectConsultationIntoState(id, prescriptions)
                                    }}
                                    className="h-9 w-auto min-w-[270px] text-xs font-semibold"
                                >
                                    {consultations.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.prenomPatient} {c.nomPatient} —{' '}
                                            {formatDateFr(c.dateHeure)} (
                                            {c.statut === 'EN_COURS' ? 'En cours' : 'Clôturée'})
                                        </option>
                                    ))}
                                </NativeSelect>
                            ) : (
                                <span className="text-xs text-[#78909c]">
                                    Aucune consultation en cours
                                </span>
                            )}
                        </div>

                        <Button
                            variant="outline"
                            onClick={() => router.push('/medecin/consultations')}
                        >
                            <ArrowLeft size={14} aria-hidden="true" />
                            Aller aux consultations
                        </Button>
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

                    {/* Grille principale à 2 colonnes conforme à la Maquette 2 */}
            <div className="grid gap-6 xl:grid-cols-[1.65fr_1fr]">
                {/* Colonne gauche */}
                <div className="space-y-6">
                    {/* Carte Informations générales */}
                    <section className="rounded-2xl border border-[#e7eef0] bg-white p-6 shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                        <h2 className="text-sm font-bold text-[#183b50]">
                            Informations générales
                        </h2>
                        <div className="mt-4 grid gap-5 sm:grid-cols-3">
                            <div>
                                <p className="text-[11px] font-bold uppercase tracking-wider text-[#90a3ae]">
                                    Patient
                                </p>
                                <p className="mt-1 text-sm font-bold text-[#183b50]">
                                    {patientName}
                                </p>
                                <p className="mt-0.5 text-xs text-[#78909c]">{patientSubline}</p>
                            </div>
                            <div>
                                <p className="text-[11px] font-bold uppercase tracking-wider text-[#90a3ae]">
                                    Consultation du
                                </p>
                                <p className="mt-1 text-sm font-bold text-[#183b50]">
                                    {consultationDateLabel}
                                </p>
                                <p className="mt-0.5 text-xs text-[#78909c]">
                                    Motif : {consultationMotif}
                                </p>
                            </div>
                            <div>
                                <p className="text-[11px] font-bold uppercase tracking-wider text-[#90a3ae]">
                                    Médecin
                                </p>
                                <p className="mt-1 text-sm font-bold text-[#183b50]">
                                    {doctorName}
                                </p>
                                <p className="mt-0.5 text-xs text-[#78909c]">{doctorSubline}</p>
                            </div>
                        </div>
                    </section>

                    {/* Carte Lignes de prescription */}
                    <section className="rounded-2xl border border-[#e7eef0] bg-white p-6 shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                        <div className="mb-4 flex items-center justify-between gap-4">
                            <h2 className="text-sm font-bold text-[#183b50]">
                                Lignes de prescription
                            </h2>
                            <span className="text-xs font-medium text-[#78909c]">
                                {lines.length} médicament{lines.length > 1 ? 's' : ''} saisi
                                {lines.length > 1 ? 's' : ''}
                            </span>
                        </div>

                        <div className="overflow-x-auto rounded-xl border border-[#edf2f4]">
                            <table className="w-full min-w-[560px] border-collapse text-left text-xs">
                                <thead>
                                    <tr className="border-b border-[#edf2f4] bg-[#f8fbfc] font-bold text-[#5f7a86]">
                                        <th className="px-4 py-3">Médicament</th>
                                        <th className="px-3 py-3">Dosage</th>
                                        <th className="px-3 py-3">Posologie</th>
                                        <th className="px-3 py-3">Fréquence</th>
                                        <th className="px-3 py-3">Durée</th>
                                        {isEditable && (
                                            <th className="px-3 py-3 text-right">Actions</th>
                                        )}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#edf2f4]">
                                    {lines.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={isEditable ? 6 : 5}
                                                className="px-4 py-7 text-center text-xs text-[#90a3ae]"
                                            >
                                                Aucun médicament ajouté. Cliquez sur « + Ajouter un
                                                médicament » ci-dessous pour rédiger l&apos;ordonnance.
                                            </td>
                                        </tr>
                                    ) : (
                                        lines.map((line) => (
                                            <tr
                                                key={line.localId}
                                                className="transition-colors hover:bg-[#fcfdfe]"
                                            >
                                                <td className="px-4 py-3.5 font-bold text-[#183b50]">
                                                    {line.medicament}
                                                </td>
                                                <td className="px-3 py-3.5 text-[#5f7a86]">
                                                    {line.dosage}
                                                </td>
                                                <td className="px-3 py-3.5 text-[#5f7a86]">
                                                    {line.posologie}
                                                </td>
                                                <td className="px-3 py-3.5 text-[#5f7a86]">
                                                    {line.frequence}
                                                </td>
                                                <td className="px-3 py-3.5 font-bold text-[#007acc]">
                                                    {line.duree}
                                                </td>
                                                {isEditable && (
                                                    <td className="px-3 py-3.5 text-right">
                                                        <div className="inline-flex items-center gap-1.5">
                                                            <button
                                                                type="button"
                                                                aria-label={`Modifier ${line.medicament}`}
                                                                onClick={() =>
                                                                    openEditLineModal(line)
                                                                }
                                                                className="rounded-lg p-1.5 text-[#5f7a86] transition hover:bg-[#f0f9ff] hover:text-[#007acc]"
                                                            >
                                                                <Pencil size={13} />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                aria-label={`Supprimer ${line.medicament}`}
                                                                onClick={() =>
                                                                    void handleRemoveLine(line)
                                                                }
                                                                className="rounded-lg p-1.5 text-[#78909c] transition hover:bg-red-50 hover:text-red-600"
                                                            >
                                                                <Trash2 size={13} />
                                                            </button>
                                                        </div>
                                                    </td>
                                                )}
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {isEditable && (
                            <button
                                type="button"
                                onClick={openAddLineModal}
                                className="mt-4 flex w-full items-center gap-2 rounded-xl border border-dashed border-[#007acc] bg-[#f8fcff] px-4 py-3 text-xs font-semibold text-[#007acc] transition hover:bg-[#eaf6ff]"
                            >
                                <Plus size={15} aria-hidden="true" /> Ajouter un médicament
                            </button>
                        )}
                    </section>

                    <p className="text-xs text-[#90a3ae]">
                        © 2026 MédiCab. Tous droits réservés.
                    </p>
                </div>

                {/* Colonne droite */}
                <div className="space-y-4">
                    <section className="rounded-2xl border border-[#e7eef0] bg-white p-6 shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                        <h2 className="text-sm font-bold text-[#183b50]">
                            Recommandations générales
                        </h2>
                        <textarea
                            rows={6}
                            disabled={!isEditable}
                            value={instructionsGenerales}
                            onChange={(event) =>
                                setInstructionsGenerales(event.target.value)
                            }
                            placeholder="À prendre de préférence au milieu des repas. Bien boire de l'eau tout au long de la journée. Repos complet recommandé pendant 48 heures."
                            className="mt-3 w-full rounded-xl border border-[#d9e4e7] bg-[#f8fbfc] p-3.5 text-xs leading-relaxed text-[#183b50] outline-none transition-colors placeholder:text-[#8299a1] focus-visible:border-[#007acc] focus-visible:ring-3 focus-visible:ring-[#007acc]/15 disabled:cursor-not-allowed disabled:opacity-60"
                        />
                        <p className="mt-2.5 text-[11px] text-[#90a3ae]">
                            Ces mentions apparaîtront au bas de l&apos;ordonnance imprimée.
                        </p>
                    </section>

                    {isEditable && (
                        <>
                            <button
                                type="button"
                                disabled={isValidating || isSavingDraft || !selectedConsultationId}
                                onClick={() => void handleValidatePrescription()}
                                className="flex w-full items-center justify-center rounded-xl bg-[#007acc] px-5 py-3 text-xs font-semibold text-white shadow-[0_6px_16px_rgba(0,122,204,0.2)] transition hover:bg-[#0266ad] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {isValidating
                                    ? 'Validation en cours…'
                                    : 'Valider la prescription'}
                            </button>

                            <button
                                type="button"
                                disabled={isSavingDraft || isValidating || !selectedConsultationId}
                                onClick={() => void persistDraft()}
                                className="flex w-full items-center justify-center rounded-xl border border-[#e7eef0] bg-white px-5 py-3 text-xs font-semibold text-[#183b50] shadow-2xs transition hover:border-[#007acc] hover:text-[#007acc] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {isSavingDraft
                                    ? 'Enregistrement…'
                                    : 'Enregistrer le brouillon'}
                            </button>
                        </>
                    )}

                    {activePrescription?.statut === 'VALIDEE' && (
                        <a
                            href={getPrescriptionPdfUrl(activePrescription.id)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#007acc] px-5 py-3 text-xs font-semibold text-white shadow-[0_6px_16px_rgba(0,122,204,0.2)] transition hover:bg-[#0266ad]"
                        >
                            <FileDown size={15} aria-hidden="true" />
                            Télécharger l&apos;ordonnance PDF
                        </a>
                    )}
                </div>
            </div>
                </>
            )}

            {/* Modale d'ajout / modification d'un médicament */}
            <Dialog
                open={lineDialogOpen}
                onOpenChange={(open) => !isSavingLine && setLineDialogOpen(open)}
            >
                <DialogContent>
                    <form onSubmit={handleSaveLine} noValidate>
                        <DialogHeader>
                            <DialogTitle>
                                {editingLine
                                    ? 'Modifier le médicament'
                                    : 'Ajouter un médicament'}
                            </DialogTitle>
                            <DialogDescription>
                                Renseignez le médicament, son dosage, sa posologie, sa fréquence et
                                la durée du traitement.
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-4">
                            <div>
                                <p className="mb-1.5 text-xs font-semibold text-[#5f7a86]">
                                    Suggestions rapides :
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                    {QUICK_MEDICATIONS.map((preset) => (
                                        <button
                                            key={preset.medicament}
                                            type="button"
                                            onClick={() => setLineForm(preset)}
                                            className="rounded-lg border border-[#e7eef0] bg-[#f8fbfc] px-2.5 py-1 text-[11px] font-medium text-[#183b50] transition hover:border-[#007acc] hover:text-[#007acc]"
                                        >
                                            + {preset.medicament}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="line-med">Médicament *</Label>
                                <Input
                                    id="line-med"
                                    type="text"
                                    value={lineForm.medicament}
                                    onChange={(event) =>
                                        setLineForm((cur) => ({
                                            ...cur,
                                            medicament: event.target.value,
                                        }))
                                    }
                                    placeholder="Ex : Amoxicilline 500mg"
                                    required
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-1.5">
                                    <Label htmlFor="line-dosage">Dosage</Label>
                                    <Input
                                        id="line-dosage"
                                        type="text"
                                        value={lineForm.dosage}
                                        onChange={(event) =>
                                            setLineForm((cur) => ({
                                                ...cur,
                                                dosage: event.target.value,
                                            }))
                                        }
                                        placeholder="Ex : 1 comprimé"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="line-posologie">Posologie</Label>
                                    <Input
                                        id="line-posologie"
                                        type="text"
                                        value={lineForm.posologie}
                                        onChange={(event) =>
                                            setLineForm((cur) => ({
                                                ...cur,
                                                posologie: event.target.value,
                                            }))
                                        }
                                        placeholder="Ex : Voie orale"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-1.5">
                                    <Label htmlFor="line-frequence">Fréquence</Label>
                                    <Input
                                        id="line-frequence"
                                        type="text"
                                        value={lineForm.frequence}
                                        onChange={(event) =>
                                            setLineForm((cur) => ({
                                                ...cur,
                                                frequence: event.target.value,
                                            }))
                                        }
                                        placeholder="Ex : 3x / jour"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="line-duree">Durée</Label>
                                    <Input
                                        id="line-duree"
                                        type="text"
                                        value={lineForm.duree}
                                        onChange={(event) =>
                                            setLineForm((cur) => ({
                                                ...cur,
                                                duree: event.target.value,
                                            }))
                                        }
                                        placeholder="Ex : 7 jours"
                                    />
                                </div>
                            </div>

                            {lineFormError && <Alert>{lineFormError}</Alert>}
                        </div>

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                disabled={isSavingLine}
                                onClick={() => setLineDialogOpen(false)}
                            >
                                Annuler
                            </Button>
                            <Button type="submit" disabled={isSavingLine}>
                                {isSavingLine ? 'Ajout…' : 'Enregistrer'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    )
}
