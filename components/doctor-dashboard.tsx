'use client'

import {useEffect, useState} from 'react'
import {useRouter} from 'next/navigation'
import {
    CalendarDays,
    ChevronRight,
    FolderOpen,
    Microscope,
    Stethoscope,
    Users,
} from 'lucide-react'

import {Alert} from '@/components/ui/alert'
import {Button} from '@/components/ui/button'
import {Skeleton} from '@/components/ui/skeleton'
import type {AuthenticatedUser} from '@/lib/auth'
import {ApiError, toHourMinute} from '@/lib/availability'
import {
    listDoctorConfirmedAppointments,
    listDoctorConsultations,
    listDoctorPendingAppointments,
    listDoctorTodayPlanning,
    type DoctorConfirmedAppointment,
    type DoctorConsultation,
} from '@/lib/consultations'
import {listDoctorExams, type ExamRequest} from '@/lib/examens'

const AVATAR_TONES = [
    'bg-[#fee2e2] text-[#b91c1c]',
    'bg-[#ede9fe] text-[#6d28d9]',
    'bg-[#e0f2fe] text-[#0369a1]',
    'bg-[#fef3c7] text-[#b45309]',
]

const headerDayFormatter = new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
})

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

function formatTodayBadge(now: Date): string {
    const parts = headerDayFormatter.format(now).split(' ')
    if (parts.length >= 2) {
        return `Aujourd'hui, ${parts[0]} ${capitalize(parts.slice(1).join(' '))}`
    }
    return `Aujourd'hui, ${headerDayFormatter.format(now)}`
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
        return {label: 'En cours', className: 'bg-[#e0f2fe] text-[#007acc]'}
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
    const [allDoctorRdv, setAllDoctorRdv] = useState<DoctorConfirmedAppointment[]>([])

    const [isLoading, setIsLoading] = useState(true)
    const [loadError, setLoadError] = useState('')

    async function loadDashboard() {
        setIsLoading(true)
        setLoadError('')
        const todayIso = toIsoDate(new Date())
        try {
            const [
                loadedTodayPlanning,
                loadedConsultations,
                loadedPendingExams,
                loadedConfirmedRdv,
                loadedPendingRdv,
            ] = await Promise.all([
                listDoctorTodayPlanning(todayIso),
                listDoctorConsultations(),
                listDoctorExams('EN_ATTENTE'),
                listDoctorConfirmedAppointments(),
                listDoctorPendingAppointments(),
            ])

            setTodayAppointments(
                loadedTodayPlanning.filter(
                    (item) => item != null && item.statut !== 'ANNULE',
                ),
            )
            setConsultations(loadedConsultations.filter((item) => item != null))
            setPendingExams(loadedPendingExams.filter((item) => item != null))
            setAllDoctorRdv([
                ...loadedConfirmedRdv.filter((item) => item != null),
                ...loadedPendingRdv.filter((item) => item != null),
            ])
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

    // KPI 1 : Consultations réalisées / ouvertes ce mois-ci (hors annulées)
    const consultationsThisMonthCount = consultations.filter((c) => {
        if (c.statut === 'ANNULEE') return false
        const d = new Date(c.dateHeure)
        return d.getFullYear() === currentYear && d.getMonth() === currentMonth
    }).length

    // KPI 2 : Examens en attente
    const pendingExamsCount = pendingExams.length

    // KPI 3 : Patients distincts suivis par le médecin connecté
    const uniquePatientIds = new Set<number>()
    for (const c of consultations) uniquePatientIds.add(c.patientId)
    for (const rdv of allDoctorRdv) uniquePatientIds.add(rdv.patientId)
    for (const rdv of todayAppointments) uniquePatientIds.add(rdv.patientId)
    const followedPatientsCount = uniquePatientIds.size

    // Correspondance RDV -> Consultation EN_COURS pour le badge "En cours"
    const ongoingConsultationByRdvId = new Map<number, number>()
    for (const c of consultations) {
        if (c.statut === 'EN_COURS') {
            ongoingConsultationByRdvId.set(c.rendezVousId, c.id)
        }
    }

    // Derniers dossiers consultés (4 patients distincts les plus récents)
    const seenPatients = new Set<number>()
    const recentConsultedPatients: DoctorConsultation[] = []
    for (const c of consultations) {
        if (!seenPatients.has(c.patientId)) {
            seenPatients.add(c.patientId)
            recentConsultedPatients.push(c)
            if (recentConsultedPatients.length >= 4) break
        }
    }

    const doctorWelcomeName = user?.nom ? `Dr. ${user.nom}` : 'Docteur'

    return (
        <div className="space-y-6">
            {/* En-tête conforme à la maquette */}
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-[#183b50]">
                        Tableau de bord
                    </h1>
                    <p className="mt-1.5 text-xs text-[#78909c]">
                        Ravi de vous revoir, {doctorWelcomeName} • Médecine générale
                    </p>
                </div>

                <button
                    type="button"
                    onClick={() => router.push('/medecin/planning')}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#e7eef0] bg-white px-3.5 py-2 text-xs font-semibold text-[#183b50] shadow-2xs transition hover:border-[#007acc] hover:text-[#007acc]"
                >
                    <CalendarDays size={14} className="text-[#5f7a86]" aria-hidden="true" />
                    {formatTodayBadge(now)}
                </button>
            </div>

            {isLoading ? (
                <div
                    className="space-y-6"
                    aria-busy="true"
                    aria-label="Chargement du tableau de bord médecin"
                >
                    <div className="grid gap-4 sm:grid-cols-3">
                        <Skeleton className="h-24" />
                        <Skeleton className="h-24" />
                        <Skeleton className="h-24" />
                    </div>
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
                        onClick={() => void loadDashboard()}
                    >
                        Réessayer
                    </Button>
                </Alert>
            ) : (
                <>
                    {/* 3 Cartes KPI horizontales fidèles à la maquette */}
                    <div className="grid gap-4 sm:grid-cols-3">
                        <button
                            type="button"
                            onClick={() => router.push('/medecin/consultations')}
                            className="flex items-center gap-4 rounded-2xl border border-[#e7eef0] bg-white p-5 text-left shadow-[0_4px_18px_rgba(30,76,95,0.03)] transition hover:border-[#b9d9eb] hover:shadow-md"
                        >
                            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#e0f2fe] text-[#007acc]">
                                <Stethoscope size={21} aria-hidden="true" />
                            </div>
                            <div>
                                <p className="text-xs font-medium text-[#78909c]">
                                    Consultations ce mois
                                </p>
                                <p className="mt-1 text-2xl font-extrabold text-[#183b50]">
                                    {consultationsThisMonthCount}
                                </p>
                            </div>
                        </button>

                        <button
                            type="button"
                            onClick={() => router.push('/medecin/examens')}
                            className="flex items-center gap-4 rounded-2xl border border-[#e7eef0] bg-white p-5 text-left shadow-[0_4px_18px_rgba(30,76,95,0.03)] transition hover:border-[#b9d9eb] hover:shadow-md"
                        >
                            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#fff1e8] text-[#e9864c]">
                                <Microscope size={21} aria-hidden="true" />
                            </div>
                            <div>
                                <p className="text-xs font-medium text-[#78909c]">
                                    Examens en attente
                                </p>
                                <p className="mt-1 text-2xl font-extrabold text-[#183b50]">
                                    {pendingExamsCount}
                                </p>
                            </div>
                        </button>

                        <button
                            type="button"
                            onClick={() => router.push('/medecin/patients')}
                            className="flex items-center gap-4 rounded-2xl border border-[#e7eef0] bg-white p-5 text-left shadow-[0_4px_18px_rgba(30,76,95,0.03)] transition hover:border-[#b9d9eb] hover:shadow-md"
                        >
                            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#dcfce7] text-[#15803d]">
                                <Users size={21} aria-hidden="true" />
                            </div>
                            <div>
                                <p className="text-xs font-medium text-[#78909c]">
                                    Patients suivis
                                </p>
                                <p className="mt-1 text-2xl font-extrabold text-[#183b50]">
                                    {followedPatientsCount}
                                </p>
                            </div>
                        </button>
                    </div>

                    {/* Grille principale : Rendez-vous du jour (gauche) & Derniers dossiers consultés (droite) */}
                    <div className="grid gap-6 xl:grid-cols-[1.65fr_1fr]">
                        {/* Carte gauche : Rendez-vous du jour */}
                        <section className="rounded-2xl border border-[#e7eef0] bg-white p-6 shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                            <div className="mb-5 flex items-center justify-between gap-3">
                                <h2 className="text-sm font-bold text-[#183b50]">
                                    Rendez-vous du jour
                                </h2>
                                <button
                                    type="button"
                                    onClick={() => router.push('/medecin/planning')}
                                    className="text-xs font-semibold text-[#007acc] hover:underline"
                                >
                                    Voir l&apos;agenda complet
                                </button>
                            </div>

                            {todayAppointments.length === 0 ? (
                                <div className="rounded-xl border border-dashed border-[#d9e4e7] bg-[#f8fbfc] p-10 text-center">
                                    <CalendarDays
                                        className="mx-auto text-[#8299a1]"
                                        size={28}
                                        aria-hidden="true"
                                    />
                                    <p className="mt-3 text-sm font-bold text-[#183b50]">
                                        Aucun rendez-vous prévu aujourd&apos;hui
                                    </p>
                                    <p className="mt-1 text-xs text-[#78909c]">
                                        Consultez votre planning hebdomadaire pour gérer vos
                                        disponibilités.
                                    </p>
                                </div>
                            ) : (
                                <div className="space-y-2.5">
                                    {todayAppointments.map((appointment) => {
                                        const timeStr = appointment.dateHeure.includes('T')
                                            ? toHourMinute(
                                                  appointment.dateHeure.split('T')[1] ?? '',
                                              )
                                            : '—'
                                        const ongoingId = ongoingConsultationByRdvId.get(
                                            appointment.id,
                                        )
                                        const badge = getTodayAppointmentBadge(
                                            appointment,
                                            ongoingConsultationByRdvId,
                                        )

                                        return (
                                            <button
                                                key={appointment.id}
                                                type="button"
                                                onClick={() => {
                                                    if (ongoingId != null) {
                                                        router.push(
                                                            `/medecin/consultations?consultationId=${ongoingId}`,
                                                        )
                                                    } else if (
                                                        appointment.statut === 'CONFIRME'
                                                    ) {
                                                        router.push('/medecin/consultations')
                                                    } else {
                                                        router.push(
                                                            `/medecin/patients?patientId=${appointment.patientId}`,
                                                        )
                                                    }
                                                }}
                                                className="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-[#edf2f4] bg-[#fcfdfe] px-4 py-3.5 text-left transition hover:border-[#b9d9eb] hover:bg-[#f0f9ff]"
                                            >
                                                <div className="flex min-w-0 flex-1 items-center gap-5">
                                                    <span className="w-12 shrink-0 text-xs font-bold text-[#007acc]">
                                                        {timeStr}
                                                    </span>
                                                    <span className="w-40 shrink-0 truncate text-xs font-bold text-[#183b50]">
                                                        {appointment.prenomPatient}{' '}
                                                        {appointment.nomPatient}
                                                    </span>
                                                    <span className="min-w-0 flex-1 truncate text-xs text-[#78909c]">
                                                        {appointment.motif ||
                                                            'Consultation médicale'}
                                                    </span>
                                                </div>

                                                <span
                                                    className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold ${badge.className}`}
                                                >
                                                    {badge.label}
                                                </span>
                                            </button>
                                        )
                                    })}
                                </div>
                            )}
                        </section>

                        {/* Carte droite : Derniers dossiers consultés */}
                        <section className="rounded-2xl border border-[#e7eef0] bg-white p-6 shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                            <div className="mb-5 flex items-center justify-between gap-3">
                                <h2 className="text-sm font-bold text-[#183b50]">
                                    Derniers dossiers consultés
                                </h2>
                            </div>

                            {recentConsultedPatients.length === 0 ? (
                                <div className="rounded-xl border border-dashed border-[#d9e4e7] bg-[#f8fbfc] p-8 text-center">
                                    <FolderOpen
                                        className="mx-auto text-[#8299a1]"
                                        size={28}
                                        aria-hidden="true"
                                    />
                                    <p className="mt-3 text-sm font-bold text-[#183b50]">
                                        Aucun dossier consulté récemment
                                    </p>
                                    <p className="mt-1 text-xs text-[#78909c]">
                                        Les patients vus en consultation apparaîtront ici.
                                    </p>
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {recentConsultedPatients.map((consultation, index) => {
                                        const initials =
                                            `${consultation.prenomPatient.charAt(0)}${consultation.nomPatient.charAt(0)}`.toUpperCase()
                                        const avatarTone =
                                            AVATAR_TONES[index % AVATAR_TONES.length]
                                        const ageLabel = computeAgeLabel(
                                            consultation.dateNaissancePatient,
                                        )
                                        const visitLabel = `Visite : ${formatRelativeVisit(consultation.dateHeure, now)}`
                                        const detailLine = ageLabel
                                            ? `${ageLabel} • ${visitLabel}`
                                            : visitLabel

                                        return (
                                            <button
                                                key={consultation.patientId}
                                                type="button"
                                                onClick={() =>
                                                    router.push(
                                                        `/medecin/patients?patientId=${consultation.patientId}`,
                                                    )
                                                }
                                                className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#edf2f4] bg-[#f8fbfc] px-4 py-3 text-left transition hover:border-[#b9d9eb] hover:bg-[#f0f9ff]"
                                            >
                                                <div className="flex min-w-0 items-center gap-3.5">
                                                    <div
                                                        className={`flex size-10 shrink-0 items-center justify-center rounded-full text-xs font-bold ${avatarTone}`}
                                                        aria-hidden="true"
                                                    >
                                                        {initials}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="truncate text-xs font-bold text-[#183b50]">
                                                            {consultation.prenomPatient}{' '}
                                                            {consultation.nomPatient}
                                                        </p>
                                                        <p className="mt-0.5 truncate text-[11px] text-[#78909c]">
                                                            {detailLine}
                                                        </p>
                                                    </div>
                                                </div>
                                                <ChevronRight
                                                    size={15}
                                                    className="shrink-0 text-[#90a3ae]"
                                                    aria-hidden="true"
                                                />
                                            </button>
                                        )
                                    })}
                                </div>
                            )}
                        </section>
                    </div>
                </>
            )}
        </div>
    )
}
