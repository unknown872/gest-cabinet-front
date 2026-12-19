'use client'

import {useEffect, useState} from 'react'
import {useRouter} from 'next/navigation'
import {
    ArrowUpRight,
    CalendarDays,
    CheckCircle2,
    ChevronRight,
    FileText,
    FolderOpen,
    Microscope,
    RefreshCw,
    Stethoscope,
    Users,
} from 'lucide-react'

import {Alert} from '@/components/ui/alert'
import {Button} from '@/components/ui/button'
import {Skeleton} from '@/components/ui/skeleton'
import type {AuthenticatedUser} from '@/lib/auth'
import {ApiError, toHourMinute} from '@/lib/availability'
import {
    listDoctorConsultations,
    listDoctorTodayPlanning,
    type DoctorConfirmedAppointment,
    type DoctorConsultation,
} from '@/lib/consultations'
import {listDoctorExams, type ExamRequest} from '@/lib/examens'

const AVATAR_TONES = [
    'bg-[#fee2e2] text-[#b91c1c]',
    'bg-[#ede9fe] text-[#6d28d9]',
    'bg-[#e4f6f4] text-[#087e80]',
    'bg-[#fef3c7] text-[#b45309]',
]

const shortVisitDateFormatter = new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
})

function capitalize(value: string): string {
    return value ? value.charAt(0).toUpperCase() + value.slice(1) : value
}

function toIsoDate(date: Date): string {
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${date.getFullYear()}-${month}-${day}`
}

function computeAgeLabel(birthDateIso: string | null): string | null {
    if (!birthDateIso) return null
    const [year, month, day] = birthDateIso.split('-').map(Number)
    if (!year || !month || !day) return null
    const now = new Date()
    let age = now.getFullYear() - year
    const passed =
        now.getMonth() + 1 > month ||
        (now.getMonth() + 1 === month && now.getDate() >= day)
    if (!passed) age -= 1
    return `${Math.max(age, 0)} ans`
}

function formatRelativeVisit(isoDateTime: string, now: Date): string {
    const visitDate = new Date(isoDateTime)
    if (Number.isNaN(visitDate.getTime())) return isoDateTime

    const timePart = isoDateTime.includes('T')
        ? toHourMinute(isoDateTime.split('T')[1] ?? '')
        : `${String(visitDate.getHours()).padStart(2, '0')}:${String(visitDate.getMinutes()).padStart(2, '0')}`

    const todayIso = toIsoDate(now)
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
    const yesterdayIso = toIsoDate(yesterday)
    const visitIso = toIsoDate(visitDate)

    if (visitIso === todayIso) {
        return `Aujourd'hui, ${timePart}`
    }
    if (visitIso === yesterdayIso) {
        return `Hier, ${timePart}`
    }
    const dayMonth = shortVisitDateFormatter
        .format(visitDate)
        .replace('.', '')
        .split(' ')
        .map((token, idx) => (idx === 1 ? capitalize(token) : token))
        .join(' ')
    return `${dayMonth}, ${timePart}`
}

function getTodayAppointmentBadge(
    appointment: DoctorConfirmedAppointment,
    ongoingConsultationByRdvId: Map<number, number>,
): {label: string; className: string} {
    if (ongoingConsultationByRdvId.has(appointment.id)) {
        return {label: 'En cours', className: 'bg-[#e4f6f4] text-[#0e8b8c]'}
    }
    switch (appointment.statut) {
        case 'CONFIRME':
            return {label: 'Confirmé', className: 'bg-[#dcfce7] text-[#15803d]'}
        case 'PLANIFIE':
            return {label: 'En attente', className: 'bg-[#fef3c7] text-[#d97706]'}
        case 'HONORE_PRESENT':
            return {label: 'Terminé', className: 'bg-[#dcfce7] text-[#15803d]'}
        case 'ABSENT':
            return {label: 'Absent', className: 'bg-red-50 text-red-700'}
        case 'ANNULE':
            return {label: 'Annulé', className: 'bg-[#f1f5f9] text-[#64748b]'}
    }
}

function errorMessage(error: unknown): string {
    return error instanceof ApiError
        ? error.message
        : 'Impossible de charger les indicateurs du tableau de bord.'
}

export function DoctorDashboard({user}: {user?: AuthenticatedUser | null}) {
    const router = useRouter()

    const [todayAppointments, setTodayAppointments] = useState<
        DoctorConfirmedAppointment[]
    >([])
    const [consultations, setConsultations] = useState<DoctorConsultation[]>([])
    const [pendingExams, setPendingExams] = useState<ExamRequest[]>([])

    const [isLoading, setIsLoading] = useState(true)
    const [loadError, setLoadError] = useState('')

    async function loadDashboard() {
        setIsLoading(true)
        setLoadError('')
        const todayIso = toIsoDate(new Date())
        try {
            const [loadedTodayPlanning, loadedConsultations, loadedPendingExams] = await Promise.all([
                listDoctorTodayPlanning(todayIso),
                listDoctorConsultations(),
                listDoctorExams('EN_ATTENTE'),
            ])

            setTodayAppointments(
                loadedTodayPlanning.filter(
                    (item) => item != null && item.statut !== 'ANNULE',
                ),
            )
            setConsultations(loadedConsultations.filter((item) => item != null))
            setPendingExams(loadedPendingExams.filter((item) => item != null))
        } catch (error) {
            setLoadError(errorMessage(error))
        } finally {
            setIsLoading(false)
        }
    }

    useEffect(() => {
        void loadDashboard()
    }, [])

    const now = new Date()
    const currentYear = now.getFullYear()
    const currentMonth = now.getMonth()

    const completedConsultations = consultations
        .filter((consultation) => consultation.statut === 'TERMINEE')
        .sort((left, right) => right.dateHeure.localeCompare(left.dateHeure))

    // KPI : consultations terminées ce mois-ci
    const consultationsThisMonthCount = completedConsultations.filter((c) => {
        const d = new Date(c.dateHeure)
        return d.getFullYear() === currentYear && d.getMonth() === currentMonth
    }).length

    const pendingExamsCount = pendingExams.length

    const followedPatientsCount = new Set(
        completedConsultations.map((consultation) => consultation.patientId),
    ).size

    // Correspondance RDV -> Consultation EN_COURS pour le badge "En cours"
    const ongoingConsultationByRdvId = new Map<number, number>()
    for (const c of consultations) {
        if (c.statut === 'EN_COURS') {
            ongoingConsultationByRdvId.set(c.rendezVousId, c.id)
        }
    }

    const seenPatients = new Set<number>()
    const recentConsultedPatients: DoctorConsultation[] = []
    for (const c of completedConsultations) {
        if (!seenPatients.has(c.patientId)) {
            seenPatients.add(c.patientId)
            recentConsultedPatients.push(c)
            if (recentConsultedPatients.length >= 4) break
        }
    }

    const doctorWelcomeName = user?.nom?.trim() ? `Dr. ${user.nom.trim()}` : 'Docteur'
    const fullToday = capitalize(
        new Intl.DateTimeFormat('fr-FR', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
        }).format(now),
    )
    const quickLinks = [
        {
            title: 'Planning',
            description: 'Organiser les rendez-vous',
            href: '/medecin/planning',
            icon: CalendarDays,
        },
        {
            title: 'Consultations',
            description: 'Consulter ou démarrer une séance',
            href: '/medecin/consultations',
            icon: Stethoscope,
        },
        {
            title: 'Patients',
            description: 'Accéder aux dossiers suivis',
            href: '/medecin/patients',
            icon: Users,
        },
        {
            title: 'Prescriptions',
            description: 'Gérer les ordonnances',
            href: '/medecin/prescriptions',
            icon: FileText,
        },
    ]

    return (
        <div className="space-y-6">
            <section className="relative isolate overflow-hidden rounded-[28px] bg-gradient-to-br from-[#073e50] via-[#0a7778] to-[#12a6a0] px-6 py-7 text-white shadow-[0_20px_55px_rgba(8,125,126,0.18)] sm:px-9 sm:py-9">
                <div className="absolute -right-14 -top-32 -z-10 h-80 w-80 rounded-full border border-white/15" />
                <div className="absolute -right-2 -top-20 -z-10 h-56 w-56 rounded-full border border-white/10" />
                <div className="absolute bottom-[-110px] right-[22%] -z-10 h-48 w-48 rounded-full bg-[#b4f0dc]/10 blur-2xl" />
                <div className="flex flex-wrap items-start justify-between gap-5">
                    <div className="max-w-2xl">
                        <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white/85">
                            <Stethoscope size={14} aria-hidden="true" />
                            Espace médical du praticien
                        </div>
                        <h1 className="mt-5 text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">
                            Bonjour {doctorWelcomeName}
                            <span className="text-[#b8f1db]">.</span>
                        </h1>
                        <p className="mt-3 text-sm capitalize leading-6 text-white/75 sm:text-base">
                            {fullToday} · Retrouvez votre activité, vos rendez-vous et les dossiers à
                            traiter.
                        </p>
                        <div className="mt-6 flex flex-wrap gap-3">
                            <button
                                type="button"
                                onClick={() => router.push('/medecin/consultations')}
                                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#0a7778] shadow-sm transition hover:bg-[#e9fbf5]"
                            >
                                <Stethoscope size={16} aria-hidden="true" />
                                Ouvrir les consultations
                            </button>
                            <button
                                type="button"
                                onClick={() => router.push('/medecin/planning')}
                                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15"
                            >
                                <CalendarDays size={15} aria-hidden="true" />
                                Voir le planning
                            </button>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => void loadDashboard()}
                        disabled={isLoading}
                        className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15 disabled:cursor-wait disabled:opacity-60"
                    >
                        <RefreshCw
                            size={15}
                            className={isLoading ? 'animate-spin' : ''}
                            aria-hidden="true"
                        />
                        Actualiser
                    </button>
                </div>
            </section>

            {isLoading ? (
                <div
                    className="space-y-6"
                    aria-busy="true"
                    aria-label="Chargement du tableau de bord médecin"
                >
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <Skeleton className="h-36" />
                        <Skeleton className="h-36" />
                        <Skeleton className="h-36" />
                        <Skeleton className="h-36" />
                    </div>
                    <div className="grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
                        <Skeleton className="h-[28rem]" />
                        <Skeleton className="h-[28rem]" />
                    </div>
                </div>
            ) : loadError ? (
                <Alert>
                    <p>{loadError}</p>
                    <Button
                        variant="outline"
                        className="mt-3"
                        onClick={() => void loadDashboard()}
                    >
                        Réessayer
                    </Button>
                </Alert>
            ) : (
                <>
                    <section
                        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
                        aria-label="Résumé de l'activité médicale"
                    >
                        {[
                            {
                                label: 'Rendez-vous aujourd’hui',
                                value: String(todayAppointments.length),
                                detail: 'Tous les statuts sauf annulés',
                                icon: CalendarDays,
                                tone: 'bg-[#e7f7f4] text-[#0e8b8c]',
                                href: '/medecin/planning',
                            },
                            {
                                label: 'Patients suivis',
                                value: String(followedPatientsCount),
                                detail: 'Avec au moins une consultation terminée',
                                icon: Users,
                                tone: 'bg-[#edf3ff] text-[#5576bd]',
                                href: '/medecin/patients',
                            },
                            {
                                label: 'Consultations ce mois',
                                value: String(consultationsThisMonthCount),
                                detail: 'Séances terminées',
                                icon: Stethoscope,
                                tone: 'bg-[#f3efff] text-[#8063c8]',
                                href: '/medecin/consultations',
                            },
                            {
                                label: 'Examens à traiter',
                                value: String(pendingExamsCount),
                                detail: 'En attente de résultat',
                                icon: Microscope,
                                tone: 'bg-[#fff0ee] text-[#c96c61]',
                                href: '/medecin/examens',
                            },
                        ].map(({label, value, detail, icon: Icon, tone, href}) => (
                            <button
                                key={label}
                                type="button"
                                onClick={() => router.push(href)}
                                className="group rounded-2xl border border-[#e7eef0] bg-white p-4 text-left transition hover:-translate-y-0.5 hover:border-[#cbe5e1] hover:shadow-[0_10px_28px_rgba(30,76,95,0.07)] sm:p-5"
                            >
                                <div className="flex items-start justify-between gap-3">
                                    <span
                                        className={`flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}
                                    >
                                        <Icon size={18} aria-hidden="true" />
                                    </span>
                                    <ArrowUpRight
                                        size={16}
                                        className="text-[#a5b8bd] transition group-hover:text-[#0e8b8c]"
                                        aria-hidden="true"
                                    />
                                </div>
                                <p className="mt-4 text-xs font-medium text-[#8299a1]">{label}</p>
                                <p className="mt-1 text-2xl font-bold text-[#183b50]">{value}</p>
                                <p className="mt-1 text-xs text-[#8299a1]">{detail}</p>
                            </button>
                        ))}
                    </section>

                    <section className="grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
                        <section className="overflow-hidden rounded-2xl border border-[#e7eef0] bg-white shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#edf2f2] px-5 py-4 sm:px-6">
                                <div>
                                    <p className="text-xs font-semibold uppercase tracking-[.12em] text-[#0e8b8c]">
                                        Aujourd&apos;hui
                                    </p>
                                    <h2 className="mt-1 text-lg font-bold text-[#183b50]">
                                        Planning du jour
                                    </h2>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => router.push('/medecin/planning')}
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0e8b8c] hover:underline"
                                >
                                    Planning complet <ArrowUpRight size={14} aria-hidden="true" />
                                </button>
                            </div>
                            <div className="overflow-x-auto px-5 py-2 sm:px-6">
                                <table className="w-full min-w-[600px] text-left text-sm">
                                    <thead>
                                        <tr className="border-b border-[#edf2f2] text-xs text-[#92a6ad]">
                                            <th className="py-3 font-medium">Heure</th>
                                            <th className="py-3 font-medium">Patient</th>
                                            <th className="py-3 font-medium">Motif</th>
                                            <th className="py-3 font-medium">Statut</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {todayAppointments.length === 0 ? (
                                            <tr>
                                                <td
                                                    colSpan={4}
                                                    className="py-12 text-center text-sm text-[#78909c]"
                                                >
                                                    <CalendarDays
                                                        className="mx-auto text-[#8299a1]"
                                                        size={28}
                                                        aria-hidden="true"
                                                    />
                                                    <p className="mt-3 font-semibold text-[#45616e]">
                                                        Aucun rendez-vous prévu aujourd&apos;hui
                                                    </p>
                                                    <p className="mt-1 text-xs">
                                                        Consultez votre planning pour gérer vos
                                                        disponibilités.
                                                    </p>
                                                </td>
                                            </tr>
                                        ) : (
                                            [...todayAppointments]
                                                .sort((left, right) =>
                                                    left.dateHeure.localeCompare(right.dateHeure),
                                                )
                                                .map((appointment) => {
                                                    const time = appointment.dateHeure.includes('T')
                                                        ? toHourMinute(
                                                              appointment.dateHeure.split('T')[1] ??
                                                                  '',
                                                          )
                                                        : '—'
                                                    const ongoingId =
                                                        ongoingConsultationByRdvId.get(
                                                            appointment.id,
                                                        )
                                                    const badge = getTodayAppointmentBadge(
                                                        appointment,
                                                        ongoingConsultationByRdvId,
                                                    )

                                                    return (
                                                        <tr
                                                            key={appointment.id}
                                                            className="border-b border-[#f0f4f4] last:border-0"
                                                        >
                                                            <td className="py-3 font-semibold text-[#0e8b8c]">
                                                                {time}
                                                            </td>
                                                            <td className="py-3 font-semibold text-[#23465b]">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        if (ongoingId != null) {
                                                                            router.push(
                                                                                `/medecin/consultations?consultationId=${ongoingId}`,
                                                                            )
                                                                        } else if (
                                                                            appointment.statut ===
                                                                            'CONFIRME'
                                                                        ) {
                                                                            router.push(
                                                                                '/medecin/consultations',
                                                                            )
                                                                        } else {
                                                                            router.push(
                                                                                '/medecin/planning',
                                                                            )
                                                                        }
                                                                    }}
                                                                    className="text-left hover:text-[#0e8b8c] hover:underline"
                                                                >
                                                                    {appointment.prenomPatient}{' '}
                                                                    {appointment.nomPatient}
                                                                </button>
                                                            </td>
                                                            <td className="max-w-48 truncate py-3 text-xs text-[#78909c]">
                                                                {appointment.motif ||
                                                                    'Consultation médicale'}
                                                            </td>
                                                            <td className="py-3">
                                                                <span
                                                                    className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${badge.className}`}
                                                                >
                                                                    {badge.label}
                                                                </span>
                                                            </td>
                                                        </tr>
                                                    )
                                                })
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </section>

                        <section className="rounded-2xl border border-[#e7eef0] bg-white p-5 shadow-[0_4px_18px_rgba(30,76,95,0.03)] sm:p-6">
                            <div className="mb-4 flex items-center justify-between gap-3">
                                <div>
                                    <p className="text-xs font-semibold uppercase tracking-[.12em] text-[#d77652]">
                                        À traiter
                                    </p>
                                    <h2 className="mt-1 text-lg font-bold text-[#183b50]">
                                        Examens en attente
                                    </h2>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => router.push('/medecin/examens')}
                                    aria-label="Gérer les examens"
                                    className="rounded-lg border border-[#dce9e9] p-2 text-[#0e8b8c] transition hover:bg-[#f1faf8]"
                                >
                                    <ArrowUpRight size={16} aria-hidden="true" />
                                </button>
                            </div>
                            {pendingExams.length === 0 ? (
                                <div className="rounded-xl bg-[#f7fafb] p-7 text-center">
                                    <CheckCircle2
                                        className="mx-auto text-[#0e8b8c]"
                                        size={25}
                                        aria-hidden="true"
                                    />
                                    <p className="mt-2 text-sm font-semibold text-[#45616e]">
                                        Tout est à jour
                                    </p>
                                    <p className="mt-1 text-xs text-[#8299a1]">
                                        Aucun examen en attente de traitement.
                                    </p>
                                </div>
                            ) : (
                                <div className="divide-y divide-[#edf2f2]">
                                    {pendingExams.slice(0, 5).map((exam) => (
                                        <button
                                            key={exam.id}
                                            type="button"
                                            onClick={() => router.push('/medecin/examens')}
                                            className="flex w-full items-center gap-3 py-3 text-left transition hover:bg-[#f8fbfc]"
                                        >
                                            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#fff1e8] text-[#d77652]">
                                                <Microscope size={16} aria-hidden="true" />
                                            </span>
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate text-sm font-semibold text-[#23465b]">
                                                    {exam.typeExamen}
                                                </span>
                                                <span className="mt-0.5 block truncate text-xs text-[#8299a1]">
                                                    {[exam.prenomPatient, exam.nomPatient]
                                                        .filter(Boolean)
                                                        .join(' ') || 'Patient'}
                                                    {' · '}
                                                    {formatRelativeVisit(exam.dateDemande, now)}
                                                </span>
                                            </span>
                                            <ChevronRight
                                                size={16}
                                                className="shrink-0 text-[#a5b8bd]"
                                                aria-hidden="true"
                                            />
                                        </button>
                                    ))}
                                </div>
                            )}
                            {pendingExams.length > 5 && (
                                <button
                                    type="button"
                                    onClick={() => router.push('/medecin/examens')}
                                    className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#0e8b8c] hover:underline"
                                >
                                    Voir les {pendingExams.length - 5} autres examens
                                    <ChevronRight size={14} aria-hidden="true" />
                                </button>
                            )}
                        </section>
                    </section>

                    <section className="grid gap-5 xl:grid-cols-[1fr_1fr]">
                        <section className="rounded-2xl border border-[#e7eef0] bg-white p-5 shadow-[0_4px_18px_rgba(30,76,95,0.03)] sm:p-6">
                            <div className="mb-4 flex items-center justify-between gap-3">
                                <div>
                                    <p className="text-xs font-semibold uppercase tracking-[.12em] text-[#0e8b8c]">
                                        Suivi médical
                                    </p>
                                    <h2 className="mt-1 text-lg font-bold text-[#183b50]">
                                        Patients récemment vus
                                    </h2>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => router.push('/medecin/patients')}
                                    className="text-xs font-semibold text-[#0e8b8c] hover:underline"
                                >
                                    Tous les patients
                                </button>
                            </div>
                            {recentConsultedPatients.length === 0 ? (
                                <div className="rounded-xl border border-dashed border-[#d9e4e7] bg-[#f8fbfc] p-8 text-center">
                                    <FolderOpen
                                        className="mx-auto text-[#8299a1]"
                                        size={28}
                                        aria-hidden="true"
                                    />
                                    <p className="mt-3 text-sm font-bold text-[#183b50]">
                                        Aucun patient suivi pour le moment
                                    </p>
                                    <p className="mt-1 text-xs text-[#78909c]">
                                        Les patients apparaîtront après une consultation terminée.
                                    </p>
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    {recentConsultedPatients.map((consultation, index) => {
                                        const initials =
                                            `${consultation.prenomPatient.charAt(0)}${consultation.nomPatient.charAt(0)}`.toUpperCase()
                                        const avatarTone =
                                            AVATAR_TONES[index % AVATAR_TONES.length]
                                        const ageLabel = computeAgeLabel(
                                            consultation.dateNaissancePatient,
                                        )

                                        return (
                                            <button
                                                key={consultation.patientId}
                                                type="button"
                                                onClick={() =>
                                                    router.push(
                                                        `/medecin/patients?patientId=${consultation.patientId}`,
                                                    )
                                                }
                                                className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#edf2f4] bg-[#fcfdfe] px-3.5 py-3 text-left transition hover:border-[#cce8e7] hover:bg-[#eff8f7]"
                                            >
                                                <span className="flex min-w-0 items-center gap-3">
                                                    <span
                                                        className={`flex size-10 shrink-0 items-center justify-center rounded-full text-xs font-bold ${avatarTone}`}
                                                        aria-hidden="true"
                                                    >
                                                        {initials}
                                                    </span>
                                                    <span className="min-w-0">
                                                        <span className="block truncate text-sm font-semibold text-[#23465b]">
                                                            {consultation.prenomPatient}{' '}
                                                            {consultation.nomPatient}
                                                        </span>
                                                        <span className="mt-0.5 block truncate text-xs text-[#8299a1]">
                                                            {ageLabel ? `${ageLabel} · ` : ''}
                                                            Dernière visite :{' '}
                                                            {formatRelativeVisit(
                                                                consultation.dateHeure,
                                                                now,
                                                            )}
                                                        </span>
                                                    </span>
                                                </span>
                                                <ChevronRight
                                                    size={16}
                                                    className="shrink-0 text-[#a5b8bd]"
                                                    aria-hidden="true"
                                                />
                                            </button>
                                        )
                                    })}
                                </div>
                            )}
                        </section>

                        <section className="rounded-2xl border border-[#e7eef0] bg-white p-5 shadow-[0_4px_18px_rgba(30,76,95,0.03)] sm:p-6">
                            <div className="mb-4">
                                <p className="text-xs font-semibold uppercase tracking-[.12em] text-[#0e8b8c]">
                                    Accès rapide
                                </p>
                                <h2 className="mt-1 text-lg font-bold text-[#183b50]">
                                    Outils du médecin
                                </h2>
                            </div>
                            <div className="grid gap-2 sm:grid-cols-2">
                                {quickLinks.map(({title, description, href, icon: Icon}) => (
                                    <button
                                        key={href}
                                        type="button"
                                        onClick={() => router.push(href)}
                                        className="group flex items-center gap-3 rounded-xl p-3 text-left transition hover:bg-[#f2f9f8]"
                                    >
                                        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#e9f8f6] text-[#0e8b8c]">
                                            <Icon size={17} aria-hidden="true" />
                                        </span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block text-sm font-semibold text-[#23465b]">
                                                {title}
                                            </span>
                                            <span className="mt-0.5 block truncate text-xs text-[#8299a1]">
                                                {description}
                                            </span>
                                        </span>
                                        <ChevronRight
                                            size={16}
                                            className="text-[#a5b8bd] transition group-hover:translate-x-0.5 group-hover:text-[#0e8b8c]"
                                            aria-hidden="true"
                                        />
                                    </button>
                                ))}
                            </div>
                        </section>
                    </section>
                </>
            )}
        </div>
    )
}
