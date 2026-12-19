'use client'

import {useEffect, useState} from 'react'
import {useRouter} from 'next/navigation'
import {
    ArrowLeft,
    ArrowRight,
    CalendarDays,
    ClipboardList,
    FileDown,
    FileText,
    FlaskConical,
    FolderOpen,
    Plus,
    Search,
    Stethoscope,
    UserRound,
} from 'lucide-react'

import {Alert} from '@/components/ui/alert'
import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'
import {Skeleton} from '@/components/ui/skeleton'
import type {AuthenticatedUser} from '@/lib/auth'
import {ApiError} from '@/lib/availability'
import {
    listConsultationsByPatient,
    listDoctorConfirmedAppointments,
    listDoctorConsultations,
    listDoctorPendingAppointments,
    startConsultation,
    type DoctorConfirmedAppointment,
    type DoctorConsultation,
    type PatientGenre,
} from '@/lib/consultations'
import {
    listExamsByPatient,
    resolveExamResultFileUrl,
    type ExamRequest,
} from '@/lib/examens'
import {
    decodeDosageAndPosologie,
    getPrescriptionPdfUrl,
    listPrescriptionsByPatient,
    type Prescription,
} from '@/lib/prescriptions'
import {showSuccessToast} from '@/lib/toast'

type DossierTab = 'informations' | 'consultations' | 'prescriptions' | 'examens' | 'documents'

type PatientSummary = {
    patientId: number
    nom: string
    prenom: string
    codePatient: string | null
    numeroDossier: string | null
    telephone: string | null
    email: string | null
    genre: PatientGenre | null
    dateNaissance: string | null
    consultationsCount: number
    lastActivityDate: string | null
    OngoingConsultationId: number | null
    startableAppointmentId: number | null
}

const AVATAR_TONES = [
    'bg-[#dff4f4] text-[#0e8b8c]',
    'bg-[#e4f6f4] text-[#087e80]',
    'bg-[#dcfce7] text-[#15803d]',
    'bg-[#fef3c7] text-[#b45309]',
]

const fullWeekdayDateFormatter = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
})

const shortDateFormatter = new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
})

function capitalize(value: string): string {
    return value ? value.charAt(0).toUpperCase() + value.slice(1) : value
}

function formatFullDate(isoDateTime: string | null | undefined): string {
    if (!isoDateTime) return '—'
    const parsed = new Date(isoDateTime)
    if (Number.isNaN(parsed.getTime())) return isoDateTime
    return capitalize(fullWeekdayDateFormatter.format(parsed))
}

function formatShortDate(isoDateTime: string | null | undefined): string {
    if (!isoDateTime) return '—'
    const parsed = new Date(isoDateTime)
    if (Number.isNaN(parsed.getTime())) return isoDateTime
    return shortDateFormatter.format(parsed)
}

function formatBirthAndAge(
    isoDate: string | null,
    genre: PatientGenre | null,
): string | null {
    if (!isoDate) return null
    const [year, month, day] = isoDate.split('-').map(Number)
    if (!year || !month || !day) return null
    const now = new Date()
    let age = now.getFullYear() - year
    const passed =
        now.getMonth() + 1 > month ||
        (now.getMonth() + 1 === month && now.getDate() >= day)
    if (!passed) age -= 1
    const prefix = genre === 'FEMININ' ? 'Née le' : 'Né le'
    const formatted = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`
    return `${prefix} ${formatted} (${Math.max(age, 0)} ans)`
}

function parseDiagnostics(raw: string | null): string[] {
    if (!raw) return []
    return raw
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
}

function formatConstantsLine(consultation: DoctorConsultation): string {
    const parts: string[] = []
    if (consultation.tension != null) {
        parts.push(`Tension : ${consultation.tension} mmHg`)
    }
    if (consultation.temperature != null) {
        parts.push(`Température : ${consultation.temperature}°C`)
    }
    if (consultation.poids != null) {
        parts.push(`Poids : ${consultation.poids} kg`)
    }
    return parts.length > 0 ? parts.join(' • ') : 'Non relevées'
}

function buildPatientsRoster(
    consultations: DoctorConsultation[],
    confirmedRdv: DoctorConfirmedAppointment[],
    pendingRdv: DoctorConfirmedAppointment[],
): PatientSummary[] {
    const map = new Map<number, PatientSummary>()
    const usedRdvIds = new Set(consultations.map((c) => c.rendezVousId))

    for (const c of consultations.filter((consultation) => consultation.statut === 'TERMINEE')) {
        const existing = map.get(c.patientId)
        const lastDate =
            !existing?.lastActivityDate || c.dateHeure > existing.lastActivityDate
                ? c.dateHeure
                : existing.lastActivityDate

        map.set(c.patientId, {
            patientId: c.patientId,
            nom: c.nomPatient,
            prenom: c.prenomPatient,
            codePatient: c.codePatient ?? existing?.codePatient ?? null,
            numeroDossier: c.numeroDossier || existing?.numeroDossier || null,
            telephone: c.telephonePatient ?? existing?.telephone ?? null,
            email: existing?.email ?? null,
            genre: c.genrePatient ?? existing?.genre ?? null,
            dateNaissance: c.dateNaissancePatient ?? existing?.dateNaissance ?? null,
            consultationsCount: (existing?.consultationsCount ?? 0) + 1,
            lastActivityDate: lastDate,
            OngoingConsultationId: existing?.OngoingConsultationId ?? null,
            startableAppointmentId: existing?.startableAppointmentId ?? null,
        })
    }

    for (const consultation of consultations) {
        const existing = map.get(consultation.patientId)
        if (!existing) continue

        const lastDate =
            !existing.lastActivityDate || consultation.dateHeure > existing.lastActivityDate
                ? consultation.dateHeure
                : existing.lastActivityDate
        map.set(consultation.patientId, {
            ...existing,
            lastActivityDate: lastDate,
            OngoingConsultationId:
                consultation.statut === 'EN_COURS'
                    ? consultation.id
                    : existing.OngoingConsultationId,
        })
    }

    for (const rdv of [...confirmedRdv, ...pendingRdv]) {
        const existing = map.get(rdv.patientId)
        if (!existing) continue

        const isStartable = rdv.statut === 'CONFIRME' && !usedRdvIds.has(rdv.id)
        const startableId = existing.startableAppointmentId ?? (isStartable ? rdv.id : null)
        const lastDate =
            !existing.lastActivityDate || rdv.dateHeure > existing.lastActivityDate
                ? rdv.dateHeure
                : existing.lastActivityDate

        map.set(rdv.patientId, {
            ...existing,
            codePatient: rdv.codePatient ?? existing.codePatient,
            telephone: rdv.telephonePatient ?? existing.telephone,
            email: rdv.emailPatient ?? existing.email,
            genre: rdv.genrePatient ?? existing.genre,
            dateNaissance: rdv.dateNaissancePatient ?? existing.dateNaissance,
            lastActivityDate: lastDate,
            startableAppointmentId: startableId,
        })
    }

    return [...map.values()].sort((a, b) =>
        `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, 'fr'),
    )
}

function errorMessage(error: unknown): string {
    return error instanceof ApiError
        ? error.message
        : 'Une erreur est survenue. Veuillez réessayer.'
}

export function DoctorPatients({
    initialPatientId,
    user,
}: {
    initialPatientId?: number | null
    user: AuthenticatedUser | null
}) {
    const router = useRouter()

    const [patients, setPatients] = useState<PatientSummary[]>([])
    const [isLoadingRoster, setIsLoadingRoster] = useState(true)
    const [rosterError, setRosterError] = useState('')
    const [searchQuery, setSearchQuery] = useState('')

    const [selectedPatientId, setSelectedPatientId] = useState<number | null>(
        initialPatientId ?? null,
    )
    const [activeTab, setActiveTab] = useState<DossierTab>('consultations')

    // Données du dossier médical chargées paresseusement par onglet (zéro overfetching)
    const [loadedPatientConsultationsId, setLoadedPatientConsultationsId] = useState<
        number | null
    >(null)
    const [patientConsultations, setPatientConsultations] = useState<
        DoctorConsultation[]
    >([])
    const [isLoadingConsultations, setIsLoadingConsultations] = useState(false)

    const [loadedPatientPrescriptionsId, setLoadedPatientPrescriptionsId] = useState<
        number | null
    >(null)
    const [patientPrescriptions, setPatientPrescriptions] = useState<Prescription[]>([])
    const [isLoadingPrescriptions, setIsLoadingPrescriptions] = useState(false)

    const [loadedPatientExamsId, setLoadedPatientExamsId] = useState<number | null>(null)
    const [patientExams, setPatientExams] = useState<ExamRequest[]>([])
    const [isLoadingExams, setIsLoadingExams] = useState(false)

    const [tabError, setTabError] = useState('')
    const [isStartingConsultation, setIsStartingConsultation] = useState(false)

    async function loadRoster() {
        setIsLoadingRoster(true)
        setRosterError('')
        try {
            const [consultations, confirmedRdv, pendingRdv] = await Promise.all([
                listDoctorConsultations(),
                listDoctorConfirmedAppointments(),
                listDoctorPendingAppointments(),
            ])
            const roster = buildPatientsRoster(
                consultations.filter((item) => item != null),
                confirmedRdv.filter((item) => item != null),
                pendingRdv.filter((item) => item != null),
            )
            setPatients(roster)
        } catch (error) {
            setRosterError(errorMessage(error))
        } finally {
            setIsLoadingRoster(false)
        }
    }

    useEffect(() => {
        void loadRoster()
    }, [])

    async function ensureConsultationsLoaded(patientId: number) {
        if (loadedPatientConsultationsId === patientId) return
        setIsLoadingConsultations(true)
        setTabError('')
        try {
            const list = await listConsultationsByPatient(patientId)
            setPatientConsultations(list.filter((item) => item != null))
            setLoadedPatientConsultationsId(patientId)
        } catch (error) {
            setTabError(errorMessage(error))
        } finally {
            setIsLoadingConsultations(false)
        }
    }

    async function ensurePrescriptionsLoaded(patientId: number) {
        if (loadedPatientPrescriptionsId === patientId) return
        setIsLoadingPrescriptions(true)
        setTabError('')
        try {
            const list = await listPrescriptionsByPatient(patientId)
            setPatientPrescriptions(list.filter((item) => item != null))
            setLoadedPatientPrescriptionsId(patientId)
        } catch (error) {
            setTabError(errorMessage(error))
        } finally {
            setIsLoadingPrescriptions(false)
        }
    }

    async function ensureExamsLoaded(patientId: number) {
        if (loadedPatientExamsId === patientId) return
        setIsLoadingExams(true)
        setTabError('')
        try {
            const list = await listExamsByPatient(patientId)
            setPatientExams(list.filter((item) => item != null))
            setLoadedPatientExamsId(patientId)
        } catch (error) {
            setTabError(errorMessage(error))
        } finally {
            setIsLoadingExams(false)
        }
    }

    useEffect(() => {
        if (selectedPatientId == null) return
        if (activeTab === 'consultations') {
            void ensureConsultationsLoaded(selectedPatientId)
        } else if (activeTab === 'prescriptions') {
            void ensurePrescriptionsLoaded(selectedPatientId)
        } else if (activeTab === 'examens') {
            void ensureExamsLoaded(selectedPatientId)
        } else if (activeTab === 'documents') {
            void Promise.all([
                ensurePrescriptionsLoaded(selectedPatientId),
                ensureExamsLoaded(selectedPatientId),
            ])
        }
    }, [selectedPatientId, activeTab])

    function openPatientDossier(patientId: number) {
        setTabError('')
        setActiveTab('consultations')
        setSelectedPatientId(patientId)
    }

    function backToPatientsList() {
        setSelectedPatientId(null)
        setTabError('')
    }

    async function handleNewConsultation(patient: PatientSummary) {
        if (patient.OngoingConsultationId != null) {
            router.push(
                `/medecin/consultations?consultationId=${patient.OngoingConsultationId}`,
            )
            return
        }
        if (patient.startableAppointmentId != null) {
            setIsStartingConsultation(true)
            setTabError('')
            try {
                const created = await startConsultation(patient.startableAppointmentId)
                showSuccessToast('La consultation a été démarrée.')
                router.push(`/medecin/consultations?consultationId=${created.id}`)
            } catch (error) {
                if (error instanceof ApiError && error.status === 409) {
                    try {
                        const existingConsultations = await listDoctorConsultations()
                        const existing = existingConsultations.find(
                            (consultation) =>
                                consultation.rendezVousId === patient.startableAppointmentId,
                        )
                        if (existing) {
                            router.push(`/medecin/consultations?consultationId=${existing.id}`)
                            return
                        }
                    } catch (recoveryError) {
                        setTabError(errorMessage(recoveryError))
                        return
                    }
                }
                setTabError(errorMessage(error))
            } finally {
                setIsStartingConsultation(false)
            }
            return
        }
        router.push('/medecin/consultations')
    }

    const selectedPatient =
        !isLoadingRoster && !rosterError
            ? (patients.find((p) => p.patientId === selectedPatientId) ?? null)
            : null

    const query = searchQuery.trim().toLowerCase()
    const filteredPatients = query
        ? patients.filter((p) => {
              const haystack = [
                  p.prenom,
                  p.nom,
                  p.codePatient ?? '',
                  p.numeroDossier ?? '',
                  p.telephone ?? '',
              ]
                  .join(' ')
                  .toLowerCase()
              return haystack.includes(query)
          })
        : patients

    // ====================================================================
    // VUE 1 : Liste des patients pris en charge par le médecin
    // ====================================================================
    if (!selectedPatient) {
        return (
            <div className="space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight text-[#183b50]">
                            Mes patients
                        </h1>
                        <p className="mt-1.5 text-sm text-[#78909c]">
                            Accédez aux dossiers médicaux, consultations, ordonnances et examens de
                            vos patients suivis.
                        </p>
                    </div>
                    {!isLoadingRoster && !rosterError && (
                        <span className="inline-flex items-center rounded-full bg-[#e4f6f4] px-3.5 py-1.5 text-xs font-bold text-[#0e8b8c]">
                            {patients.length} patient{patients.length > 1 ? 's' : ''} pris en
                            charge
                        </span>
                    )}
                </div>

                {isLoadingRoster ? (
                    <div
                        className="space-y-5"
                        aria-busy="true"
                        aria-label="Chargement des patients"
                    >
                        <Skeleton className="h-10 max-w-md" />
                        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                            <Skeleton className="h-56" />
                            <Skeleton className="h-56" />
                            <Skeleton className="h-56" />
                        </div>
                    </div>
                ) : rosterError ? (
                    <Alert>
                        <p>{rosterError}</p>
                        <Button
                            variant="outline"
                            className="mt-3"
                            onClick={() => void loadRoster()}
                        >
                            Réessayer
                        </Button>
                    </Alert>
                ) : (
                    <>
                        <div className="relative max-w-md">
                            <Search
                                size={16}
                                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#90a3ae]"
                                aria-hidden="true"
                            />
                            <Input
                                type="search"
                                value={searchQuery}
                                onChange={(event) => setSearchQuery(event.target.value)}
                                placeholder="Rechercher par nom, n° de dossier ou code patient…"
                                className="pl-10"
                            />
                        </div>

                        {filteredPatients.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[#d9e4e7] bg-white p-10 text-center shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                        <UserRound className="mx-auto text-[#8299a1]" size={34} aria-hidden="true" />
                        <h2 className="mt-3 text-base font-bold text-[#183b50]">
                            {patients.length === 0
                                ? 'Aucun patient pris en charge pour le moment'
                                : 'Aucun patient ne correspond à votre recherche'}
                        </h2>
                        <p className="mt-1 text-sm text-[#78909c]">
                            {patients.length === 0
                                ? 'Un patient apparaîtra ici après une consultation terminée avec vous.'
                                : 'Essayez un autre nom, prénom ou numéro de dossier.'}
                        </p>
                    </div>
                ) : (
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                        {filteredPatients.map((patient, index) => {
                            const initials =
                                `${patient.prenom.charAt(0)}${patient.nom.charAt(0)}`.toUpperCase()
                            const avatarTone = AVATAR_TONES[index % AVATAR_TONES.length]
                            const birthLine = formatBirthAndAge(
                                patient.dateNaissance,
                                patient.genre,
                            )

                            return (
                                <article
                                    key={patient.patientId}
                                    className="flex flex-col justify-between rounded-2xl border border-[#e7eef0] bg-white p-5 shadow-[0_4px_18px_rgba(30,76,95,0.03)] transition hover:border-[#cce8e7] hover:shadow-md"
                                >
                                    <div>
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="flex items-center gap-3.5">
                                                <div
                                                    className={`flex size-12 shrink-0 items-center justify-center rounded-full text-sm font-bold ${avatarTone}`}
                                                    aria-hidden="true"
                                                >
                                                    {initials}
                                                </div>
                                                <div>
                                                    <h2 className="text-sm font-bold text-[#183b50]">
                                                        {patient.prenom} {patient.nom}
                                                    </h2>
                                                    <p className="mt-0.5 text-xs text-[#78909c]">
                                                        {birthLine ?? 'Âge non renseigné'}
                                                    </p>
                                                </div>
                                            </div>
                                            {patient.OngoingConsultationId != null && (
                                                <span className="rounded-full bg-[#fef3c7] px-2.5 py-0.5 text-[11px] font-bold text-[#d97706]">
                                                    En cours
                                                </span>
                                            )}
                                        </div>

                                        <dl className="mt-4 space-y-1.5 border-t border-[#edf2f4] pt-3.5 text-xs text-[#5f7a86]">
                                            <div className="flex justify-between gap-2">
                                                <dt className="text-[#8299a1]">Dossier :</dt>
                                                <dd className="font-semibold text-[#183b50]">
                                                    {patient.numeroDossier
                                                        ? `#${patient.numeroDossier}`
                                                        : patient.codePatient ?? 'En attente'}
                                                </dd>
                                            </div>
                                            <div className="flex justify-between gap-2">
                                                <dt className="text-[#8299a1]">Consultations :</dt>
                                                <dd className="font-semibold text-[#183b50]">
                                                    {patient.consultationsCount}
                                                </dd>
                                            </div>
                                            {patient.lastActivityDate && (
                                                <div className="flex justify-between gap-2">
                                                    <dt className="text-[#8299a1]">Dernier suivi :</dt>
                                                    <dd className="font-medium text-[#5f7a86]">
                                                        {formatShortDate(patient.lastActivityDate)}
                                                    </dd>
                                                </div>
                                            )}
                                        </dl>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => openPatientDossier(patient.patientId)}
                                        className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0e8b8c] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#0a7778]"
                                    >
                                        Ouvrir le dossier médical{' '}
                                        <ArrowRight size={14} aria-hidden="true" />
                                    </button>
                                </article>
                            )
                        })}
                    </div>
                )}
                    </>
                )}
            </div>
        )
    }

    // ====================================================================
    // VUE 2 : Dossier médical — {Prénom} {Nom} (conforme à la maquette)
    // ====================================================================
    const dossierNumero =
        selectedPatient.numeroDossier ??
        patientConsultations[0]?.numeroDossier ??
        null

    const subtitleParts = [
        formatBirthAndAge(selectedPatient.dateNaissance, selectedPatient.genre),
        dossierNumero ? `Dossier #${dossierNumero}` : null,
        selectedPatient.codePatient ? `Code patient : ${selectedPatient.codePatient}` : null,
        selectedPatient.telephone ? `Tél : ${selectedPatient.telephone}` : null,
    ].filter((part): part is string => Boolean(part))

    const doctorDisplayName = user?.nom ? `Dr. ${user.nom}` : 'Médecin traitant'

    const validatedPrescriptionsWithPdf = patientPrescriptions.filter(
        (p) => p.statut === 'VALIDEE',
    )
    const examsWithFiles = patientExams.filter(
        (exam) =>
            resolveExamResultFileUrl(exam.id, exam.resultat?.fichierJointUrl) !== null,
    )

    const tabs: {key: DossierTab; label: string}[] = [
        {key: 'informations', label: 'Informations'},
        {key: 'consultations', label: 'Consultations'},
        {key: 'prescriptions', label: 'Prescriptions'},
        {key: 'examens', label: 'Examens'},
        {key: 'documents', label: 'Documents'},
    ]

    return (
        <div className="space-y-6">
            <div>
                <button
                    type="button"
                    onClick={backToPatientsList}
                    className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0e8b8c] hover:underline"
                >
                    <ArrowLeft size={14} aria-hidden="true" /> Retour à mes patients
                </button>

                {/* En-tête du dossier médical fidèle à la maquette */}
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight text-[#183b50]">
                            Dossier médical — {selectedPatient.prenom} {selectedPatient.nom}
                        </h1>
                        <p className="mt-1.5 text-xs text-[#78909c]">
                            {subtitleParts.length > 0
                                ? subtitleParts.join(' • ')
                                : 'Patient suivi au cabinet'}
                        </p>
                    </div>

                    <button
                        type="button"
                        disabled={isStartingConsultation}
                        onClick={() => void handleNewConsultation(selectedPatient)}
                        className="inline-flex items-center gap-2 rounded-xl bg-[#0e8b8c] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_6px_16px_rgba(14,139,140,0.18)] transition hover:bg-[#0a7778] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        <Plus size={15} aria-hidden="true" />
                        {isStartingConsultation
                            ? 'Ouverture…'
                            : selectedPatient.OngoingConsultationId != null
                              ? 'Reprendre la consultation'
                              : 'Nouvelle consultation'}
                    </button>
                </div>
            </div>

            {/* Barre des 5 onglets (Informations | Consultations | Prescriptions | Examens | Documents) */}
            <div className="flex flex-wrap gap-6 border-b border-[#e7eef0]">
                {tabs.map((tab) => {
                    const isActive = activeTab === tab.key
                    return (
                        <button
                            key={tab.key}
                            type="button"
                            onClick={() => {
                                setTabError('')
                                setActiveTab(tab.key)
                            }}
                            className={`pb-3 text-xs font-semibold transition-colors ${
                                isActive
                                    ? 'border-b-2 border-[#0e8b8c] text-[#0e8b8c]'
                                    : 'text-[#78909c] hover:text-[#183b50]'
                            }`}
                        >
                            {tab.label}
                        </button>
                    )
                })}
            </div>

            {tabError && <Alert>{tabError}</Alert>}

            {/* ONGLET 1 : INFORMATIONS */}
            {activeTab === 'informations' && (
                <section className="rounded-2xl border border-[#e7eef0] bg-white p-6 shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                    <h2 className="text-sm font-bold text-[#183b50]">
                        Informations administratives &amp; médicales
                    </h2>
                    <dl className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                        <div>
                            <dt className="text-[11px] font-bold uppercase tracking-wider text-[#90a3ae]">
                                Identité complète
                            </dt>
                            <dd className="mt-1 text-sm font-bold text-[#183b50]">
                                {selectedPatient.prenom} {selectedPatient.nom}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-[11px] font-bold uppercase tracking-wider text-[#90a3ae]">
                                Date de naissance
                            </dt>
                            <dd className="mt-1 text-sm font-semibold text-[#23465b]">
                                {formatBirthAndAge(
                                    selectedPatient.dateNaissance,
                                    selectedPatient.genre,
                                ) ?? 'Non renseignée'}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-[11px] font-bold uppercase tracking-wider text-[#90a3ae]">
                                Genre
                            </dt>
                            <dd className="mt-1 text-sm font-semibold text-[#23465b]">
                                {selectedPatient.genre === 'FEMININ'
                                    ? 'Féminin'
                                    : selectedPatient.genre === 'MASCULIN'
                                      ? 'Masculin'
                                      : 'Non renseigné'}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-[11px] font-bold uppercase tracking-wider text-[#90a3ae]">
                                Numéro de dossier médical
                            </dt>
                            <dd className="mt-1 text-sm font-bold text-[#0e8b8c]">
                                {dossierNumero ? `#${dossierNumero}` : 'Créé à la 1re consultation'}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-[11px] font-bold uppercase tracking-wider text-[#90a3ae]">
                                Code patient
                            </dt>
                            <dd className="mt-1 text-sm font-semibold text-[#23465b]">
                                {selectedPatient.codePatient ?? '—'}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-[11px] font-bold uppercase tracking-wider text-[#90a3ae]">
                                Téléphone / Email
                            </dt>
                            <dd className="mt-1 text-sm font-semibold text-[#23465b]">
                                {[selectedPatient.telephone, selectedPatient.email]
                                    .filter(Boolean)
                                    .join(' • ') || 'Non renseigné'}
                            </dd>
                        </div>
                    </dl>
                </section>
            )}

            {/* ONGLET 2 : CONSULTATIONS (fidèle à la maquette fournie) */}
            {activeTab === 'consultations' && (
                <div className="space-y-4">
                    <h2 className="text-sm font-bold text-[#183b50]">
                        Historique des consultations
                    </h2>

                    {isLoadingConsultations ? (
                        <div className="space-y-3">
                            <Skeleton className="h-32" />
                            <Skeleton className="h-32" />
                        </div>
                    ) : patientConsultations.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-[#d9e4e7] bg-white p-10 text-center">
                            <Stethoscope
                                className="mx-auto text-[#8299a1]"
                                size={30}
                                aria-hidden="true"
                            />
                            <p className="mt-3 text-sm font-bold text-[#183b50]">
                                Aucune consultation enregistrée pour ce patient
                            </p>
                            <p className="mt-1 text-xs text-[#78909c]">
                                Démarrez une nouvelle consultation depuis un rendez-vous confirmé.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {patientConsultations.map((consultation) => {
                                const diagnostics = parseDiagnostics(consultation.diagnostic)
                                const statusBadge =
                                    consultation.statut === 'TERMINEE'
                                        ? {
                                              label: 'Terminé',
                                              className: 'bg-[#dcfce7] text-[#15803d]',
                                          }
                                        : consultation.statut === 'EN_COURS'
                                          ? {
                                                label: 'En cours',
                                                className: 'bg-[#fef3c7] text-[#d97706]',
                                            }
                                          : {
                                                label: 'Annulé',
                                                className: 'bg-red-50 text-red-700',
                                            }

                                return (
                                    <article
                                        key={consultation.id}
                                        className="rounded-2xl border border-[#e7eef0] bg-white p-6 shadow-[0_4px_18px_rgba(30,76,95,0.03)]"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-3">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <h3 className="text-sm font-bold text-[#183b50]">
                                                    {formatFullDate(consultation.dateHeure)}
                                                </h3>
                                                <span className="text-xs text-[#78909c]">
                                                    • {doctorDisplayName}
                                                </span>
                                            </div>

                                            <div className="flex items-center gap-2.5">
                                                {consultation.statut === 'EN_COURS' && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            router.push(
                                                                `/medecin/consultations?consultationId=${consultation.id}`,
                                                            )
                                                        }
                                                        className="text-xs font-semibold text-[#0e8b8c] hover:underline"
                                                    >
                                                        Ouvrir la séance →
                                                    </button>
                                                )}
                                                <span
                                                    className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${statusBadge.className}`}
                                                >
                                                    {statusBadge.label}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="mt-4 grid gap-6 md:grid-cols-[1.45fr_1fr_1fr]">
                                            <div>
                                                <p className="text-[10px] font-bold uppercase tracking-wider text-[#90a3ae]">
                                                    Motif de consultation
                                                </p>
                                                <p className="mt-1.5 text-xs leading-relaxed text-[#23465b]">
                                                    {consultation.motif || 'Non précisé'}
                                                </p>
                                                {consultation.observations && (
                                                    <p className="mt-1.5 text-xs leading-relaxed text-[#78909c]">
                                                        {consultation.observations}
                                                    </p>
                                                )}
                                            </div>

                                            <div>
                                                <p className="text-[10px] font-bold uppercase tracking-wider text-[#90a3ae]">
                                                    Diagnostics retenus
                                                </p>
                                                <div className="mt-2 flex flex-wrap gap-1.5">
                                                    {diagnostics.length === 0 ? (
                                                        <span className="text-xs text-[#90a3ae]">
                                                            Aucun diagnostic retenu
                                                        </span>
                                                    ) : (
                                                        diagnostics.map((diag) => (
                                                            <span
                                                                key={diag}
                                                                className="inline-flex rounded-full bg-[#e4f6f4] px-3 py-1 text-xs font-semibold text-[#0e8b8c]"
                                                            >
                                                                {diag}
                                                            </span>
                                                        ))
                                                    )}
                                                </div>
                                            </div>

                                            <div>
                                                <p className="text-[10px] font-bold uppercase tracking-wider text-[#90a3ae]">
                                                    Constantes
                                                </p>
                                                <p className="mt-1.5 text-xs text-[#5f7a86]">
                                                    {formatConstantsLine(consultation)}
                                                </p>
                                            </div>
                                        </div>
                                    </article>
                                )
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* ONGLET 3 : PRESCRIPTIONS */}
            {activeTab === 'prescriptions' && (
                <div className="space-y-4">
                    <h2 className="text-sm font-bold text-[#183b50]">
                        Historique des prescriptions
                    </h2>

                    {isLoadingPrescriptions ? (
                        <div className="space-y-3">
                            <Skeleton className="h-28" />
                            <Skeleton className="h-28" />
                        </div>
                    ) : patientPrescriptions.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-[#d9e4e7] bg-white p-10 text-center">
                            <ClipboardList
                                className="mx-auto text-[#8299a1]"
                                size={30}
                                aria-hidden="true"
                            />
                            <p className="mt-3 text-sm font-bold text-[#183b50]">
                                Aucune ordonnance enregistrée pour ce patient
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {patientPrescriptions.map((prescription) => (
                                <article
                                    key={prescription.id}
                                    className="rounded-2xl border border-[#e7eef0] bg-white p-6 shadow-[0_4px_18px_rgba(30,76,95,0.03)]"
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div>
                                            <h3 className="text-sm font-bold text-[#183b50]">
                                                Ordonnance #{prescription.id} •{' '}
                                                {formatFullDate(prescription.dateEmission)}
                                            </h3>
                                            <p className="mt-0.5 text-xs text-[#78909c]">
                                                Dr. {prescription.prenomMedecin}{' '}
                                                {prescription.nomMedecin}
                                            </p>
                                        </div>

                                        <div className="flex items-center gap-2.5">
                                            <span
                                                className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                                                    prescription.statut === 'VALIDEE'
                                                        ? 'bg-[#dcfce7] text-[#15803d]'
                                                        : prescription.statut === 'BROUILLON'
                                                          ? 'bg-[#fef3c7] text-[#d97706]'
                                                          : 'bg-red-50 text-red-700'
                                                }`}
                                            >
                                                {prescription.statut === 'VALIDEE'
                                                    ? 'Validée'
                                                    : prescription.statut === 'BROUILLON'
                                                      ? 'Brouillon'
                                                      : 'Annulée'}
                                            </span>
                                            {prescription.statut === 'VALIDEE' && (
                                                <a
                                                    href={getPrescriptionPdfUrl(prescription.id)}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#cce8e7] bg-[#eff8f7] px-3 py-1.5 text-xs font-semibold text-[#0e8b8c] transition hover:bg-[#e4f6f4]"
                                                >
                                                    <FileDown size={13} aria-hidden="true" /> PDF
                                                </a>
                                            )}
                                        </div>
                                    </div>

                                    {prescription.lignes.length > 0 && (
                                        <ul className="mt-4 divide-y divide-[#edf2f4] rounded-xl border border-[#edf2f4] bg-[#f8fbfc] px-4">
                                            {prescription.lignes.map((line) => {
                                                const decoded = decodeDosageAndPosologie(
                                                    line.posologie,
                                                )
                                                return (
                                                    <li
                                                        key={line.id}
                                                        className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                                                    >
                                                        <span className="font-bold text-[#183b50]">
                                                            {line.medicament}
                                                        </span>
                                                        <span className="text-[#5f7a86]">
                                                            {decoded.dosage} • {decoded.posologie}
                                                            {line.instructions
                                                                ? ` • ${line.instructions}`
                                                                : ''}
                                                        </span>
                                                        <span className="font-bold text-[#0e8b8c]">
                                                            {line.dureeTraitement || '—'}
                                                        </span>
                                                    </li>
                                                )
                                            })}
                                        </ul>
                                    )}
                                </article>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* ONGLET 4 : EXAMENS */}
            {activeTab === 'examens' && (
                <div className="space-y-4">
                    <div className="flex items-center justify-between gap-3">
                        <h2 className="text-sm font-bold text-[#183b50]">
                            Examens complémentaires &amp; analyses
                        </h2>
                        <Button
                            variant="outline"
                            onClick={() => router.push('/medecin/examens')}
                        >
                            Gérer les demandes d&apos;examens
                        </Button>
                    </div>

                    {isLoadingExams ? (
                        <div className="space-y-3">
                            <Skeleton className="h-28" />
                            <Skeleton className="h-28" />
                        </div>
                    ) : patientExams.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-[#d9e4e7] bg-white p-10 text-center">
                            <FlaskConical
                                className="mx-auto text-[#8299a1]"
                                size={30}
                                aria-hidden="true"
                            />
                            <p className="mt-3 text-sm font-bold text-[#183b50]">
                                Aucun examen prescrit pour ce patient
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {patientExams.map((exam) => {
                                const fileUrl = resolveExamResultFileUrl(
                                    exam.id,
                                    exam.resultat?.fichierJointUrl,
                                )
                                return (
                                    <article
                                        key={exam.id}
                                        className="rounded-2xl border border-[#e7eef0] bg-white p-6 shadow-[0_4px_18px_rgba(30,76,95,0.03)]"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-3">
                                            <div>
                                                <h3 className="text-sm font-bold text-[#183b50]">
                                                    {exam.typeExamen}
                                                </h3>
                                                <p className="mt-0.5 text-xs text-[#78909c]">
                                                    Demandé le {formatFullDate(exam.dateDemande)} •
                                                    Dr. {exam.prenomMedecin} {exam.nomMedecin}
                                                </p>
                                            </div>
                                            <span
                                                className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                                                    exam.statut === 'TERMINE'
                                                        ? 'bg-[#dcfce7] text-[#15803d]'
                                                        : exam.statut === 'EN_COURS'
                                                          ? 'bg-[#e4f6f4] text-[#0e8b8c]'
                                                          : exam.statut === 'EN_ATTENTE'
                                                            ? 'bg-[#fef3c7] text-[#d97706]'
                                                            : 'bg-red-50 text-red-700'
                                                }`}
                                            >
                                                {exam.statut === 'TERMINE'
                                                    ? exam.resultat?.valide
                                                        ? 'Résultat validé'
                                                        : 'Résultat saisi'
                                                    : exam.statut === 'EN_COURS'
                                                      ? 'En cours'
                                                      : exam.statut === 'EN_ATTENTE'
                                                        ? 'En attente'
                                                        : 'Annulé'}
                                            </span>
                                        </div>

                                        {exam.consignes && (
                                            <p className="mt-3 text-xs text-[#5f7a86]">
                                                <strong className="text-[#183b50]">
                                                    Consignes :
                                                </strong>{' '}
                                                {exam.consignes}
                                            </p>
                                        )}

                                        {exam.resultat && (
                                            <div className="mt-4 rounded-xl border border-[#edf2f4] bg-[#f8fbfc] p-4 text-xs">
                                                <div className="grid gap-4 sm:grid-cols-2">
                                                    <div>
                                                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#90a3ae]">
                                                            Compte rendu
                                                        </p>
                                                        <p className="mt-1 text-[#183b50]">
                                                            {exam.resultat.compteRendu}
                                                        </p>
                                                    </div>
                                                    <div>
                                                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#90a3ae]">
                                                            Valeurs d&apos;analyse
                                                        </p>
                                                        <p className="mt-1 text-[#183b50]">
                                                            {exam.resultat.valeursAnalyse}
                                                        </p>
                                                    </div>
                                                </div>
                                                {fileUrl && (
                                                    <div className="mt-3 border-t border-[#e7eef0] pt-3">
                                                        <a
                                                            href={fileUrl}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="inline-flex items-center gap-1.5 font-semibold text-[#0e8b8c] hover:underline"
                                                        >
                                                            <FileDown size={13} aria-hidden="true" />
                                                            Consulter la pièce jointe du résultat
                                                        </a>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </article>
                                )
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* ONGLET 5 : DOCUMENTS */}
            {activeTab === 'documents' && (
                <div className="space-y-4">
                    <h2 className="text-sm font-bold text-[#183b50]">
                        Documents médicaux du dossier
                    </h2>

                    {isLoadingPrescriptions || isLoadingExams ? (
                        <Skeleton className="h-36" />
                    ) : validatedPrescriptionsWithPdf.length === 0 &&
                      examsWithFiles.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-[#d9e4e7] bg-white p-10 text-center">
                            <FolderOpen
                                className="mx-auto text-[#8299a1]"
                                size={30}
                                aria-hidden="true"
                            />
                            <p className="mt-3 text-sm font-bold text-[#183b50]">
                                Aucun document disponible
                            </p>
                            <p className="mt-1 text-xs text-[#78909c]">
                                Les ordonnances PDF validées et les pièces jointes de résultats
                                d&apos;examens apparaissent automatiquement ici.
                            </p>
                        </div>
                    ) : (
                        <div className="divide-y divide-[#edf2f4] rounded-2xl border border-[#e7eef0] bg-white shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                            {validatedPrescriptionsWithPdf.map((prescription) => (
                                <div
                                    key={`presc-${prescription.id}`}
                                    className="flex flex-wrap items-center justify-between gap-4 px-6 py-4"
                                >
                                    <div className="flex items-center gap-3">
                                        <div className="flex size-10 items-center justify-center rounded-xl bg-[#e4f6f4] text-[#0e8b8c]">
                                            <FileText size={18} aria-hidden="true" />
                                        </div>
                                        <div>
                                            <p className="text-sm font-bold text-[#183b50]">
                                                Ordonnance médicale #{prescription.id}
                                            </p>
                                            <p className="text-xs text-[#78909c]">
                                                Émise le {formatShortDate(prescription.dateEmission)}
                                            </p>
                                        </div>
                                    </div>
                                    <a
                                        href={getPrescriptionPdfUrl(prescription.id)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#cce8e7] bg-[#eff8f7] px-3.5 py-2 text-xs font-semibold text-[#0e8b8c] transition hover:bg-[#e4f6f4]"
                                    >
                                        <FileDown size={14} aria-hidden="true" /> Télécharger PDF
                                    </a>
                                </div>
                            ))}

                            {examsWithFiles.map((exam) => {
                                const url = resolveExamResultFileUrl(
                                    exam.id,
                                    exam.resultat?.fichierJointUrl,
                                )
                                if (!url) return null
                                return (
                                    <div
                                        key={`exam-${exam.id}`}
                                        className="flex flex-wrap items-center justify-between gap-4 px-6 py-4"
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className="flex size-10 items-center justify-center rounded-xl bg-[#dcfce7] text-[#15803d]">
                                                <CalendarDays size={18} aria-hidden="true" />
                                            </div>
                                            <div>
                                                <p className="text-sm font-bold text-[#183b50]">
                                                    Résultat — {exam.typeExamen}
                                                </p>
                                                <p className="text-xs text-[#78909c]">
                                                    Enregistré le{' '}
                                                    {formatShortDate(exam.resultat?.dateResultat)}
                                                </p>
                                            </div>
                                        </div>
                                        <a
                                            href={url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#cce8e7] bg-[#eff8f7] px-3.5 py-2 text-xs font-semibold text-[#0e8b8c] transition hover:bg-[#e4f6f4]"
                                        >
                                            <FileDown size={14} aria-hidden="true" /> Ouvrir le
                                            fichier
                                        </a>
                                    </div>
                                )
                            })}
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}
