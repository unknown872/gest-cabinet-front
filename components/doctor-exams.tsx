'use client'

import {useEffect, useState, type FormEvent} from 'react'
import {useRouter} from 'next/navigation'
import {
    ArrowLeft,
    CheckCircle2,
    FileDown,
    FileUp,
    FlaskConical,
    Pencil,
    Play,
    Plus,
    XCircle,
} from 'lucide-react'

import {Alert} from '@/components/ui/alert'
import {
    AlertDialog,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog'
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
import {ApiError} from '@/lib/availability'
import {
    listDoctorConsultations,
    type DoctorConsultation,
} from '@/lib/consultations'
import {
    cancelExamRequest,
    changeExamStatus,
    createExamRequest,
    getExamSlipPdfUrl,
    listDoctorExams,
    resolveExamResultFileUrl,
    submitExamResult,
    updateExamRequest,
    validateExamResult,
    type ExamRequest,
    type ExamStatus,
} from '@/lib/examens'

type StatusFilter = 'ALL' | ExamStatus

const QUICK_EXAM_TYPES = [
    'Numération Formule Sanguine (NFS)',
    'Bilan glycémique & HbA1c',
    'Bilan lipidique complet',
    'Radiographie thoracique',
    'Électrocardiogramme (ECG)',
    'ECBU (Examen cytobactériologique des urines)',
]

const ALLOWED_EXTENSIONS = new Set(['pdf', 'jpg', 'jpeg', 'png'])

const dateTimeFormatter = new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
})

function formatDateTimeFr(isoDateTime: string | null | undefined): string {
    if (!isoDateTime) return '—'
    const parsed = new Date(isoDateTime)
    if (Number.isNaN(parsed.getTime())) return isoDateTime
    return dateTimeFormatter.format(parsed)
}

function getExamStatusBadge(exam: ExamRequest): {label: string; className: string} {
    switch (exam.statut) {
        case 'EN_ATTENTE':
            return {label: 'En attente', className: 'bg-[#fef3c7] text-[#d97706]'}
        case 'EN_COURS':
            return {label: 'En cours', className: 'bg-[#e0f2fe] text-[#007acc]'}
        case 'TERMINE':
            return exam.resultat?.valide
                ? {
                      label: 'Résultat validé',
                      className: 'bg-[#dcfce7] text-[#15803d]',
                  }
                : {
                      label: 'Résultat à valider',
                      className: 'bg-[#fef3c7] text-[#b45309]',
                  }
        case 'ANNULE':
            return {label: 'Annulé', className: 'bg-red-50 text-red-700'}
    }
}

function errorMessage(error: unknown): string {
    return error instanceof ApiError
        ? error.message
        : 'Une erreur est survenue. Veuillez réessayer.'
}

export function DoctorExams({
    initialConsultationId,
}: {
    initialConsultationId?: number | null
}) {
    const router = useRouter()

    const [consultations, setConsultations] = useState<DoctorConsultation[]>([])
    const [exams, setExams] = useState<ExamRequest[]>([])

    const [selectedConsultationId, setSelectedConsultationId] = useState<number | null>(
        initialConsultationId ?? null,
    )
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')

    const [isLoading, setIsLoading] = useState(true)
    const [loadError, setLoadError] = useState('')
    const [actionError, setActionError] = useState('')
    const [statusMessage, setStatusMessage] = useState('')

    // Formulaire de création / édition d'une demande d'examen
    const [requestDialogOpen, setRequestDialogOpen] = useState(false)
    const [editingExam, setEditingExam] = useState<ExamRequest | null>(null)
    const [typeExamen, setTypeExamen] = useState('')
    const [consignes, setConsignes] = useState('')
    const [requestFormError, setRequestFormError] = useState('')
    const [isSavingRequest, setIsSavingRequest] = useState(false)

    // Modale de saisie / mise à jour du résultat d'examen (multipart/form-data)
    const [resultTarget, setResultTarget] = useState<ExamRequest | null>(null)
    const [compteRendu, setCompteRendu] = useState('')
    const [valeursAnalyse, setValeursAnalyse] = useState('')
    const [selectedFile, setSelectedFile] = useState<File | null>(null)
    const [resultFormError, setResultFormError] = useState('')
    const [isSavingResult, setIsSavingResult] = useState(false)

    // Modale de confirmation d'annulation
    const [toCancel, setToCancel] = useState<ExamRequest | null>(null)
    const [cancelError, setCancelError] = useState('')
    const [isCancelling, setIsCancelling] = useState(false)

    // Action unitaire (changement de statut / validation résultat)
    const [busyExamId, setBusyExamId] = useState<number | null>(null)

    async function loadInitialData() {
        setIsLoading(true)
        setLoadError('')
        try {
            const [loadedConsultations, loadedExams] = await Promise.all([
                listDoctorConsultations(),
                listDoctorExams(),
            ])
            const validConsultations = loadedConsultations.filter((item) => item != null)
            const validExams = loadedExams.filter((item) => item != null)

            setConsultations(validConsultations)
            setExams(validExams)

            const ongoingConsultations = validConsultations.filter(
                (c) => c.statut === 'EN_COURS',
            )
            const target =
                (initialConsultationId != null
                    ? validConsultations.find((c) => c.id === initialConsultationId)
                    : null) ??
                ongoingConsultations[0] ??
                validConsultations[0] ??
                null

            if (target) {
                setSelectedConsultationId(target.id)
                // Si l'utilisateur vient de cliquer sur "Demander un examen" depuis une consultation EN_COURS, pré-ouvrir ou faciliter la création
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

    const selectedConsultation =
        consultations.find((c) => c.id === selectedConsultationId) ?? null
    const canPrescribeExam = selectedConsultation?.statut === 'EN_COURS'

    const pendingSlipExamsCount = selectedConsultation
        ? exams.filter(
              (exam) =>
                  exam.consultationId === selectedConsultation.id &&
                  exam.statut === 'EN_ATTENTE',
          ).length
        : 0

    const filteredExams = exams
        .filter((exam) => (statusFilter === 'ALL' ? true : exam.statut === statusFilter))
        .sort((a, b) => b.dateDemande.localeCompare(a.dateDemande))

    function openNewRequestModal() {
        setEditingExam(null)
        setTypeExamen('')
        setConsignes('')
        setRequestFormError('')
        setRequestDialogOpen(true)
    }

    function openEditRequestModal(exam: ExamRequest) {
        setEditingExam(exam)
        setTypeExamen(exam.typeExamen)
        setConsignes(exam.consignes ?? '')
        setRequestFormError('')
        setRequestDialogOpen(true)
    }

    async function handleSubmitRequest(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        const cleanType = typeExamen.trim()
        if (!cleanType) {
            setRequestFormError("Le type d'examen est obligatoire.")
            return
        }

        if (!editingExam && !selectedConsultationId) {
            setRequestFormError(
                'Veuillez sélectionner une consultation en cours pour prescrire un examen.',
            )
            return
        }

        setIsSavingRequest(true)
        setRequestFormError('')
        setActionError('')
        setStatusMessage('')
        try {
            if (editingExam) {
                const updated = await updateExamRequest(editingExam.id, {
                    typeExamen: cleanType,
                    consignes: consignes.trim(),
                })
                setExams((current) =>
                    current.map((item) => (item.id === updated.id ? updated : item)),
                )
                setStatusMessage("La demande d'examen a été modifiée.")
            } else if (selectedConsultationId != null) {
                const created = await createExamRequest(selectedConsultationId, {
                    typeExamen: cleanType,
                    consignes: consignes.trim(),
                })
                setExams((current) => [created, ...current])
                setStatusMessage(
                    "La demande d'examen a été enregistrée. Vous pouvez télécharger le bon PDF.",
                )
            }
            setRequestDialogOpen(false)
        } catch (error) {
            setRequestFormError(errorMessage(error))
        } finally {
            setIsSavingRequest(false)
        }
    }

    function openResultModal(exam: ExamRequest) {
        setResultTarget(exam)
        setCompteRendu(exam.resultat?.compteRendu ?? '')
        setValeursAnalyse(exam.resultat?.valeursAnalyse ?? '')
        setSelectedFile(null)
        setResultFormError('')
    }

    async function handleSubmitResult(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (!resultTarget) return

        if (!compteRendu.trim() || !valeursAnalyse.trim()) {
            setResultFormError(
                "Le compte rendu et les valeurs d'analyse sont tous deux obligatoires.",
            )
            return
        }

        if (selectedFile) {
            const ext = selectedFile.name.split('.').pop()?.toLowerCase() ?? ''
            if (!ALLOWED_EXTENSIONS.has(ext)) {
                setResultFormError(
                    'Format de fichier non autorisé. Formats acceptés : PDF, JPEG, PNG.',
                )
                return
            }
        }

        setIsSavingResult(true)
        setResultFormError('')
        setActionError('')
        setStatusMessage('')
        try {
            const updated = await submitExamResult(resultTarget.id, {
                compteRendu: compteRendu.trim(),
                valeursAnalyse: valeursAnalyse.trim(),
                file: selectedFile,
            })
            setExams((current) =>
                current.map((item) => (item.id === updated.id ? updated : item)),
            )
            setResultTarget(null)
            setStatusMessage(
                'Les résultats de l’examen ont été enregistrés. Validez-les pour les rendre visibles au patient.',
            )
        } catch (error) {
            setResultFormError(errorMessage(error))
        } finally {
            setIsSavingResult(false)
        }
    }

    async function handleMarkInProgress(exam: ExamRequest) {
        setBusyExamId(exam.id)
        setActionError('')
        setStatusMessage('')
        try {
            const updated = await changeExamStatus(exam.id, 'EN_COURS')
            setExams((current) =>
                current.map((item) => (item.id === updated.id ? updated : item)),
            )
            setStatusMessage(`L'examen « ${updated.typeExamen} » est passé en cours.`)
        } catch (error) {
            setActionError(errorMessage(error))
        } finally {
            setBusyExamId(null)
        }
    }

    async function handleValidateResult(exam: ExamRequest) {
        setBusyExamId(exam.id)
        setActionError('')
        setStatusMessage('')
        try {
            const updated = await validateExamResult(exam.id)
            setExams((current) =>
                current.map((item) => (item.id === updated.id ? updated : item)),
            )
            setStatusMessage(
                `Le résultat de « ${updated.typeExamen} » est désormais validé et consultable par le patient.`,
            )
        } catch (error) {
            setActionError(errorMessage(error))
        } finally {
            setBusyExamId(null)
        }
    }

    async function handleConfirmCancel() {
        if (!toCancel) return
        setIsCancelling(true)
        setCancelError('')
        try {
            const updated = await cancelExamRequest(toCancel.id)
            setExams((current) =>
                current.map((item) => (item.id === updated.id ? updated : item)),
            )
            setToCancel(null)
            setStatusMessage("La demande d'examen a été annulée.")
        } catch (error) {
            setCancelError(errorMessage(error))
        } finally {
            setIsCancelling(false)
        }
    }

    const filterTabs: {key: StatusFilter; label: string; count: number}[] = [
        {key: 'ALL', label: 'Tous', count: exams.length},
        {
            key: 'EN_ATTENTE',
            label: 'En attente',
            count: exams.filter((e) => e.statut === 'EN_ATTENTE').length,
        },
        {
            key: 'EN_COURS',
            label: 'En cours',
            count: exams.filter((e) => e.statut === 'EN_COURS').length,
        },
        {
            key: 'TERMINE',
            label: 'Terminés',
            count: exams.filter((e) => e.statut === 'TERMINE').length,
        },
        {
            key: 'ANNULE',
            label: 'Annulés',
            count: exams.filter((e) => e.statut === 'ANNULE').length,
        },
    ]

    return (
        <div className="space-y-6">
            {/* En-tête principal affiché immédiatement */}
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-[#183b50]">
                        Demandes d&apos;examens &amp; Résultats
                    </h1>
                    <p className="mt-1.5 text-sm text-[#78909c]">
                        Prescrivez des examens complémentaires, téléchargez les bons PDF et
                        validez les comptes rendus d&apos;analyses.
                    </p>
                </div>

                <button
                    type="button"
                    disabled={isLoading || !canPrescribeExam}
                    onClick={openNewRequestModal}
                    title={
                        canPrescribeExam
                            ? undefined
                            : 'Sélectionnez une consultation au statut EN_COURS pour prescrire un examen.'
                    }
                    className="inline-flex items-center gap-2 rounded-xl bg-[#007acc] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_6px_16px_rgba(0,122,204,0.2)] transition hover:bg-[#0266ad] disabled:cursor-not-allowed disabled:opacity-50"
                >
                    <Plus size={15} aria-hidden="true" /> Nouvelle demande d&apos;examen
                </button>
            </div>

            {isLoading ? (
                <div
                    className="space-y-4"
                    aria-busy="true"
                    aria-label="Chargement des examens"
                >
                    <Skeleton className="h-14" />
                    <Skeleton className="h-10" />
                    <Skeleton className="h-72" />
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
                    {/* Barre de liaison avec la consultation active & bon PDF */}
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e7eef0] bg-white px-5 py-3.5 shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                        <div className="flex flex-wrap items-center gap-3">
                            <Label
                                htmlFor="exam-consultation-select"
                                className="text-xs font-bold text-[#183b50]"
                            >
                                Consultation associée :
                            </Label>
                            {consultations.length > 0 ? (
                                <NativeSelect
                                    id="exam-consultation-select"
                                    value={selectedConsultationId ?? ''}
                                    onChange={(event) => {
                                        setSelectedConsultationId(Number(event.target.value))
                                        setActionError('')
                                    }}
                                    className="h-9 w-auto min-w-[270px] text-xs font-semibold"
                                >
                                    {consultations.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.prenomPatient} {c.nomPatient} — #{c.numeroDossier} (
                                            {c.statut === 'EN_COURS'
                                                ? 'En cours'
                                                : c.statut === 'TERMINEE'
                                                  ? 'Clôturée'
                                                  : 'Annulée'}
                                            )
                                        </option>
                                    ))}
                                </NativeSelect>
                            ) : (
                                <span className="text-xs text-[#78909c]">
                                    Aucune consultation disponible
                                </span>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                            {selectedConsultation && pendingSlipExamsCount > 0 && (
                                <a
                                    href={getExamSlipPdfUrl(selectedConsultation.id)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#b9d9eb] bg-[#f0f9ff] px-3.5 py-2 text-xs font-semibold text-[#007acc] transition hover:bg-[#dff0ff]"
                                >
                                    <FileDown size={14} aria-hidden="true" />
                                    Bon d&apos;examens PDF ({pendingSlipExamsCount})
                                </a>
                            )}
                            <Button
                                variant="outline"
                                onClick={() =>
                                    router.push(
                                        selectedConsultation
                                            ? `/medecin/consultations?consultationId=${selectedConsultation.id}`
                                            : '/medecin/consultations',
                                    )
                                }
                            >
                                <ArrowLeft size={14} aria-hidden="true" /> Retour à la consultation
                            </Button>
                        </div>
                    </div>

                    {!canPrescribeExam && (
                <div className="rounded-xl border border-dashed border-[#cbe4e2] bg-[#f4fbfa] px-4 py-3 text-xs text-[#23465b]">
                    Pour prescrire un nouvel examen, sélectionnez une consultation au statut{' '}
                    <strong>En cours</strong> ci-dessus (ou démarrez-en une depuis{' '}
                    <button
                        type="button"
                        onClick={() => router.push('/medecin/consultations')}
                        className="font-bold text-[#007acc] underline"
                    >
                        Consultations
                    </button>
                    ).
                </div>
            )}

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

            {/* Onglets de filtre par statut */}
            <div className="flex flex-wrap gap-6 border-b border-[#e7eef0]">
                {filterTabs.map((tab) => (
                    <button
                        key={tab.key}
                        type="button"
                        onClick={() => setStatusFilter(tab.key)}
                        className={`pb-3 text-xs font-semibold transition-colors ${
                            statusFilter === tab.key
                                ? 'border-b-2 border-[#007acc] text-[#007acc]'
                                : 'text-[#78909c] hover:text-[#183b50]'
                        }`}
                    >
                        {tab.label} ({tab.count})
                    </button>
                ))}
            </div>

            {/* Liste des demandes d'examens */}
            {filteredExams.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#d9e4e7] bg-white p-10 text-center shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                    <FlaskConical
                        className="mx-auto text-[#8299a1]"
                        size={34}
                        aria-hidden="true"
                    />
                    <h2 className="mt-3 text-base font-bold text-[#183b50]">
                        Aucune demande d&apos;examen dans cet onglet
                    </h2>
                    <p className="mt-1 text-sm text-[#78909c]">
                        Cliquez sur « + Nouvelle demande d&apos;examen » lors d&apos;une
                        consultation en cours.
                    </p>
                </div>
            ) : (
                <div className="space-y-4">
                    {filteredExams.map((exam) => {
                        const badge = getExamStatusBadge(exam)
                        const isBusy = busyExamId === exam.id
                        const canEditOrCancel =
                            exam.statut === 'EN_ATTENTE' || exam.statut === 'EN_COURS'
                        const canEnterOrUpdateResult =
                            exam.statut !== 'ANNULE' && !exam.resultat?.valide
                        const canValidateResult =
                            exam.resultat != null && !exam.resultat.valide
                        const fileUrl = resolveExamResultFileUrl(
                            exam.id,
                            exam.resultat?.fichierJointUrl,
                        )

                        return (
                            <article
                                key={exam.id}
                                className="rounded-2xl border border-[#e7eef0] bg-white p-6 shadow-[0_4px_18px_rgba(30,76,95,0.03)]"
                            >
                                <div className="flex flex-wrap items-start justify-between gap-4">
                                    <div>
                                        <div className="flex flex-wrap items-center gap-2.5">
                                            <h2 className="text-base font-bold text-[#183b50]">
                                                {exam.typeExamen}
                                            </h2>
                                            <span
                                                className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${badge.className}`}
                                            >
                                                {badge.label}
                                            </span>
                                        </div>
                                        <p className="mt-1.5 text-xs text-[#5f7a86]">
                                            Patient :{' '}
                                            {exam.patientId != null ? (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        router.push(
                                                            `/medecin/patients?patientId=${exam.patientId}`,
                                                        )
                                                    }
                                                    className="font-bold text-[#007acc] hover:underline"
                                                >
                                                    {exam.prenomPatient} {exam.nomPatient}
                                                </button>
                                            ) : (
                                                <strong className="text-[#183b50]">
                                                    {exam.prenomPatient} {exam.nomPatient}
                                                </strong>
                                            )}
                                            {exam.numeroDossier
                                                ? ` • Dossier #${exam.numeroDossier}`
                                                : ''}{' '}
                                            • Demandé le {formatDateTimeFr(exam.dateDemande)}
                                        </p>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2">
                                        {exam.statut === 'EN_ATTENTE' && (
                                            <Button
                                                variant="outline"
                                                disabled={isBusy}
                                                onClick={() => void handleMarkInProgress(exam)}
                                            >
                                                <Play size={13} aria-hidden="true" /> Marquer en
                                                cours
                                            </Button>
                                        )}

                                        {canEnterOrUpdateResult && (
                                            <Button
                                                variant="outline"
                                                disabled={isBusy}
                                                onClick={() => openResultModal(exam)}
                                            >
                                                <FileUp size={13} aria-hidden="true" />
                                                {exam.resultat
                                                    ? 'Modifier le résultat'
                                                    : 'Saisir le résultat'}
                                            </Button>
                                        )}

                                        {canValidateResult && (
                                            <button
                                                type="button"
                                                disabled={isBusy}
                                                onClick={() => void handleValidateResult(exam)}
                                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#16a34a] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#15803d] disabled:opacity-50"
                                            >
                                                <CheckCircle2 size={14} aria-hidden="true" />
                                                Valider le résultat
                                            </button>
                                        )}

                                        {canEditOrCancel && (
                                            <>
                                                <button
                                                    type="button"
                                                    aria-label={`Modifier ${exam.typeExamen}`}
                                                    disabled={isBusy}
                                                    onClick={() => openEditRequestModal(exam)}
                                                    className="rounded-lg border border-[#d8e3e8] p-2 text-[#5f7a86] transition hover:border-[#007acc] hover:text-[#007acc]"
                                                >
                                                    <Pencil size={13} />
                                                </button>
                                                <button
                                                    type="button"
                                                    aria-label={`Annuler ${exam.typeExamen}`}
                                                    disabled={isBusy}
                                                    onClick={() => {
                                                        setCancelError('')
                                                        setToCancel(exam)
                                                    }}
                                                    className="rounded-lg border border-[#f3d1d1] p-2 text-[#dc2626] transition hover:bg-red-50"
                                                >
                                                    <XCircle size={13} />
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </div>

                                {exam.consignes && (
                                    <p className="mt-3 text-xs text-[#5f7a86]">
                                        <strong className="font-semibold text-[#183b50]">
                                            Consignes cliniques :
                                        </strong>{' '}
                                        {exam.consignes}
                                    </p>
                                )}

                                {exam.resultat && (
                                    <div className="mt-4 rounded-xl border border-[#edf2f4] bg-[#f8fbfc] p-4">
                                        <div className="grid gap-4 sm:grid-cols-2">
                                            <div>
                                                <p className="text-[10px] font-bold uppercase tracking-wider text-[#90a3ae]">
                                                    Compte rendu d&apos;examen
                                                </p>
                                                <p className="mt-1 text-xs leading-relaxed text-[#183b50]">
                                                    {exam.resultat.compteRendu}
                                                </p>
                                            </div>
                                            <div>
                                                <p className="text-[10px] font-bold uppercase tracking-wider text-[#90a3ae]">
                                                    Valeurs d&apos;analyse
                                                </p>
                                                <p className="mt-1 text-xs leading-relaxed text-[#183b50]">
                                                    {exam.resultat.valeursAnalyse}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#e7eef0] pt-3 text-xs text-[#78909c]">
                                            <span>
                                                Résultat saisi le{' '}
                                                {formatDateTimeFr(exam.resultat.dateResultat)}
                                                {exam.resultat.valide &&
                                                exam.resultat.dateValidation
                                                    ? ` • Validé le ${formatDateTimeFr(exam.resultat.dateValidation)}`
                                                    : ' • En attente de validation médecin (invisible côté patient)'}
                                            </span>
                                            {fileUrl && (
                                                <a
                                                    href={fileUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1.5 font-semibold text-[#007acc] hover:underline"
                                                >
                                                    <FileDown size={14} aria-hidden="true" />
                                                    Consulter le fichier joint
                                                </a>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </article>
                        )
                    })}
                </div>
            )}
                </>
            )}

            {/* Modale Création / Modification d'une demande d'examen */}
            <Dialog
                open={requestDialogOpen}
                onOpenChange={(open) => !isSavingRequest && setRequestDialogOpen(open)}
            >
                <DialogContent>
                    <form onSubmit={handleSubmitRequest} noValidate>
                        <DialogHeader>
                            <DialogTitle>
                                {editingExam
                                    ? "Modifier la demande d'examen"
                                    : "Nouvelle demande d'examen"}
                            </DialogTitle>
                            <DialogDescription>
                                {selectedConsultation && !editingExam
                                    ? `Patient : ${selectedConsultation.prenomPatient} ${selectedConsultation.nomPatient} (Dossier #${selectedConsultation.numeroDossier})`
                                    : "Précisez la nature de l'examen complémentaire et les consignes éventuelles."}
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-4">
                            <div>
                                <p className="mb-1.5 text-xs font-semibold text-[#5f7a86]">
                                    Examens fréquents :
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                    {QUICK_EXAM_TYPES.map((preset) => (
                                        <button
                                            key={preset}
                                            type="button"
                                            onClick={() => setTypeExamen(preset)}
                                            className="rounded-lg border border-[#e7eef0] bg-[#f8fbfc] px-2.5 py-1 text-[11px] font-medium text-[#183b50] transition hover:border-[#007acc] hover:text-[#007acc]"
                                        >
                                            + {preset}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="exam-type">Type d&apos;examen *</Label>
                                <Input
                                    id="exam-type"
                                    type="text"
                                    value={typeExamen}
                                    onChange={(event) => setTypeExamen(event.target.value)}
                                    placeholder="Ex : Radiographie thoracique face/profil"
                                    required
                                />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="exam-consignes">
                                    Consignes pour le patient / laboratoire (optionnel)
                                </Label>
                                <textarea
                                    id="exam-consignes"
                                    rows={3}
                                    value={consignes}
                                    onChange={(event) => setConsignes(event.target.value)}
                                    placeholder="Ex : À jeun depuis 12 heures, apporter les anciens clichés..."
                                    className="w-full rounded-xl border border-[#d9e4e7] bg-white p-3 text-sm text-[#183b50] outline-none transition-colors placeholder:text-[#8299a1] focus-visible:border-[#007acc] focus-visible:ring-3 focus-visible:ring-[#007acc]/15"
                                />
                            </div>

                            {requestFormError && <Alert>{requestFormError}</Alert>}
                        </div>

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                disabled={isSavingRequest}
                                onClick={() => setRequestDialogOpen(false)}
                            >
                                Annuler
                            </Button>
                            <Button type="submit" disabled={isSavingRequest}>
                                {isSavingRequest ? 'Enregistrement…' : 'Enregistrer la demande'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Modale Saisie / Modification du résultat d'examen avec upload fichier */}
            <Dialog
                open={resultTarget !== null}
                onOpenChange={(open) => !open && !isSavingResult && setResultTarget(null)}
            >
                <DialogContent className="max-w-lg">
                    <form onSubmit={handleSubmitResult} noValidate>
                        <DialogHeader>
                            <DialogTitle>
                                Résultat d&apos;examen — {resultTarget?.typeExamen}
                            </DialogTitle>
                            <DialogDescription>
                                Saisissez le compte rendu médical, les valeurs d&apos;analyse et
                                joignez le document du laboratoire (PDF, JPEG ou PNG).
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-4">
                            <div className="space-y-1.5">
                                <Label htmlFor="result-cr">Compte rendu *</Label>
                                <textarea
                                    id="result-cr"
                                    rows={3}
                                    value={compteRendu}
                                    onChange={(event) => setCompteRendu(event.target.value)}
                                    placeholder="Conclusion et interprétation clinique..."
                                    required
                                    className="w-full rounded-xl border border-[#d9e4e7] bg-white p-3 text-sm text-[#183b50] outline-none transition-colors placeholder:text-[#8299a1] focus-visible:border-[#007acc] focus-visible:ring-3 focus-visible:ring-[#007acc]/15"
                                />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="result-valeurs">Valeurs d&apos;analyse *</Label>
                                <textarea
                                    id="result-valeurs"
                                    rows={3}
                                    value={valeursAnalyse}
                                    onChange={(event) => setValeursAnalyse(event.target.value)}
                                    placeholder="Ex : Hémoglobine : 13.8 g/dL • Leucocytes : 7 200 /mm³ • CRP : 4 mg/L"
                                    required
                                    className="w-full rounded-xl border border-[#d9e4e7] bg-white p-3 text-sm text-[#183b50] outline-none transition-colors placeholder:text-[#8299a1] focus-visible:border-[#007acc] focus-visible:ring-3 focus-visible:ring-[#007acc]/15"
                                />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="result-file">
                                    Pièce jointe (PDF, JPEG, PNG — optionnel)
                                </Label>
                                <Input
                                    id="result-file"
                                    type="file"
                                    accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                                    onChange={(event) =>
                                        setSelectedFile(event.target.files?.[0] ?? null)
                                    }
                                    className="py-1.5 text-xs"
                                />
                            </div>

                            {resultFormError && <Alert>{resultFormError}</Alert>}
                        </div>

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                disabled={isSavingResult}
                                onClick={() => setResultTarget(null)}
                            >
                                Annuler
                            </Button>
                            <Button type="submit" disabled={isSavingResult}>
                                {isSavingResult ? 'Enregistrement…' : 'Enregistrer le résultat'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Confirmation d'annulation */}
            <AlertDialog
                open={toCancel !== null}
                onOpenChange={(open) => !open && !isCancelling && setToCancel(null)}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            Annuler cette demande d&apos;examen ?
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {toCancel
                                ? `L'examen « ${toCancel.typeExamen} » pour ${toCancel.prenomPatient} ${toCancel.nomPatient} passera au statut Annulé.`
                                : ''}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    {cancelError && <Alert>{cancelError}</Alert>}
                    <AlertDialogFooter>
                        <Button
                            variant="outline"
                            disabled={isCancelling}
                            onClick={() => setToCancel(null)}
                        >
                            Retour
                        </Button>
                        <Button
                            className="bg-red-600 text-white hover:bg-red-700"
                            disabled={isCancelling}
                            onClick={() => void handleConfirmCancel()}
                        >
                            {isCancelling ? 'Annulation…' : "Confirmer l'annulation"}
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}
