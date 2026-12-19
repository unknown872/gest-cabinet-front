'use client'

import {useRouter} from 'next/navigation'
import Link from 'next/link'
import {
    Activity,
    ArrowUpRight,
    CalendarDays,
    CheckCircle2,
    ChevronRight,
    Clock3,
    FileHeart,
    FlaskConical,
    HeartPulse,
    Pill,
    Plus,
    RefreshCw,
    ShieldAlert,
    Sparkles,
    Users,
} from 'lucide-react'
import {useCallback, useEffect, useMemo, useState, type ReactNode} from 'react'
import type {AuthenticatedUser, UserRole} from '@/lib/auth'
import {DashboardLayout, PermissionAction} from '@/components/dashboard-layout'
import {Skeleton} from '@/components/ui/skeleton'
import {DoctorDashboard} from '@/components/doctor-dashboard'
import {roleData, type DashboardPermission} from '@/lib/permissions'
import {ApiError} from '@/lib/availability'
import {listMyAppointments, type PatientAppointment} from '@/lib/appointments-patient'
import {listMyConsultations, type PatientConsultation} from '@/lib/consultations'
import {getMyMedicalRecord, type MedicalRecord} from '@/lib/dossier-medical'
import {listMyExams} from '@/lib/examens'
import {listMyPrescriptions, type Prescription} from '@/lib/prescriptions'
import {showSuccessToast} from '@/lib/toast'
import {
    changeAppointmentStatus,
    formatAppointmentDateTime,
    getAppointmentStatusClasses,
    getAppointmentStatusLabel,
    listAllAppointments,
    listAppointmentsForDay,
    type Appointment,
} from '@/lib/appointments'

type ListRow = [label: string, title: string, description: string]

function Card({children, className = ''}: {children: ReactNode; className?: string}) {
    return (
        <section className={`rounded-2xl border border-[#e7eef0] bg-white p-5 shadow-[0_4px_18px_rgba(30,76,95,0.03)] ${className}`}>
            {children}
        </section>
    )
}

function SectionTitle({title, action, role, permission}: {
    title: string
    action?: string
    role: UserRole
    permission?: DashboardPermission
}) {
    return (
        <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-[#183b50]">{title}</h2>
            {action && permission && (
                <PermissionAction
                    role={role}
                    permission={permission}
                    className="text-xs font-semibold text-[#0e8b8c] hover:underline"
                >
                    {action}
                </PermissionAction>
            )}
        </div>
    )
}

function Stat({label, value, note, tone = 'teal'}: {
    label: string
    value: string
    note?: string
    tone?: 'teal' | 'orange' | 'blue'
}) {
    const colors = {
        teal: 'bg-[#e4f6f4] text-[#0e8b8c]',
        orange: 'bg-[#fff1e8] text-[#e9864c]',
        blue: 'bg-[#e4f6f4] text-[#0e8b8c]',
    }

    return (
        <Card>
            <div className={`mb-4 flex h-10 w-10 items-center justify-center rounded-xl ${colors[tone]}`}>
                <Activity size={19}/>
            </div>
            <p className="text-sm text-[#7c949d]">{label}</p>
            <p className="mt-1 text-2xl font-bold text-[#183b50]">{value}</p>
            {note && <p className="mt-1 text-xs text-[#829aa3]">{note}</p>}
        </Card>
    )
}

function formatPatientDate(value: string, options: Intl.DateTimeFormatOptions = {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
}): string {
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return 'Date à confirmer'
    return new Intl.DateTimeFormat('fr-FR', options).format(date)
}

function isAppointmentUpcoming(appointment: PatientAppointment): boolean {
    return appointment.statut !== 'ANNULE'
        && appointment.statut !== 'HONORE_PRESENT'
        && appointment.statut !== 'ABSENT'
        && new Date(appointment.dateHeure).getTime() >= Date.now()
}

function isPrescriptionActive(prescription: Prescription): boolean {
    if (!prescription.dateExpiration) return true
    const today = new Date()
    const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    return prescription.dateExpiration.slice(0, 10) >= todayIso
}

function patientLoadError(error: unknown): string {
    return error instanceof ApiError
        ? error.message
        : 'Impossible de charger cette information pour le moment.'
}

function PatientDashboard({user}: {user: AuthenticatedUser | null}) {
    const router = useRouter()
    const [appointments, setAppointments] = useState<PatientAppointment[]>([])
    const [consultations, setConsultations] = useState<PatientConsultation[]>([])
    const [prescriptions, setPrescriptions] = useState<Prescription[]>([])
    const [record, setRecord] = useState<MedicalRecord | null>(null)
    const [examsCount, setExamsCount] = useState<number | null>(null)
    const [errors, setErrors] = useState<Record<string, string>>({})
    const [loading, setLoading] = useState(true)

    const loadDashboardData = useCallback(async () => {
        setLoading(true)
        const [appointmentsResult, consultationsResult, prescriptionsResult, recordResult, examsResult] =
            await Promise.allSettled([
                listMyAppointments(),
                listMyConsultations(),
                listMyPrescriptions(),
                getMyMedicalRecord(),
                listMyExams(),
            ])

        const nextErrors: Record<string, string> = {}
        if (appointmentsResult.status === 'fulfilled') setAppointments(appointmentsResult.value)
        else nextErrors.appointments = patientLoadError(appointmentsResult.reason)

        if (consultationsResult.status === 'fulfilled') setConsultations(consultationsResult.value)
        else nextErrors.consultations = patientLoadError(consultationsResult.reason)

        if (prescriptionsResult.status === 'fulfilled') setPrescriptions(prescriptionsResult.value)
        else nextErrors.prescriptions = patientLoadError(prescriptionsResult.reason)

        if (recordResult.status === 'fulfilled') setRecord(recordResult.value)
        else nextErrors.record = patientLoadError(recordResult.reason)

        if (examsResult.status === 'fulfilled') setExamsCount(examsResult.value.length)
        else nextErrors.exams = patientLoadError(examsResult.reason)

        setErrors(nextErrors)
        setLoading(false)
    }, [])

    useEffect(() => {
        void loadDashboardData()
    }, [loadDashboardData])

    const nextAppointment = useMemo(() => appointments
        .filter(isAppointmentUpcoming)
        .sort((left, right) => left.dateHeure.localeCompare(right.dateHeure))[0] ?? null, [appointments])
    const activePrescriptions = prescriptions.filter(isPrescriptionActive).length
    const completedConsultations = consultations.filter((consultation) => consultation.statut === 'TERMINEE')
    const latestConsultation = completedConsultations[0] ?? null
    const displayName = user?.nom?.trim().split(/\s+/)[0] || 'Patient'
    const hasErrors = Object.keys(errors).length > 0

    return (
        <div className="space-y-6">
            <section className="relative isolate overflow-hidden rounded-[28px] bg-gradient-to-br from-[#073e50] via-[#0a7778] to-[#12a6a0] px-6 py-7 text-white shadow-[0_20px_55px_rgba(8,125,126,0.18)] sm:px-9 sm:py-9">
                <div className="absolute -right-14 -top-32 -z-10 h-80 w-80 rounded-full border-[1px] border-white/15"/>
                <div className="absolute -right-2 -top-20 -z-10 h-56 w-56 rounded-full border border-white/10"/>
                <div className="absolute bottom-[-110px] right-[22%] -z-10 h-48 w-48 rounded-full bg-[#b4f0dc]/10 blur-2xl"/>
                <div className="flex flex-wrap items-start justify-between gap-5">
                    <div className="max-w-2xl">
                        <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white/85">
                            Votre espace santé, en un coup d&apos;œil
                        </div>
                        <h1 className="mt-5 text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">
                            Bonjour {displayName}<span className="text-[#b8f1db]">.</span>
                        </h1>
                        <p className="mt-3 max-w-xl text-sm leading-6 text-white/75 sm:text-base">
                            Retrouvez vos rendez-vous, vos examens et les informations essentielles de votre suivi médical.
                        </p>
                        <div className="mt-6 flex flex-wrap gap-3">
                            <button
                                type="button"
                                onClick={() => router.push('/patient/rendez-vous')}
                                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#0a7778] shadow-sm transition hover:bg-[#e9fbf5]"
                            >
                                <Plus size={16} aria-hidden="true"/>
                                Prendre rendez-vous
                            </button>
                            <button
                                type="button"
                                onClick={() => void loadDashboardData()}
                                disabled={loading}
                                aria-label="Actualiser le tableau de bord"
                                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15 disabled:opacity-60"
                            >
                                <RefreshCw size={15} className={loading ? 'animate-spin' : ''} aria-hidden="true"/>
                                Actualiser
                            </button>
                        </div>
                    </div>
                    <div className="hidden min-w-48 rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm sm:block">
                        <p className="text-xs font-medium text-white/65">Aujourd&apos;hui</p>
                        <p className="mt-1 text-lg font-semibold capitalize">
                            {formatPatientDate(new Date().toISOString(), {weekday: 'long', day: 'numeric', month: 'long'})}
                        </p>
                        <div className="mt-4 flex items-center gap-2 text-xs text-[#c5f3e5]">
                            <HeartPulse size={15} aria-hidden="true"/>
                            Votre santé, à portée de main
                        </div>
                    </div>
                </div>
            </section>

            {hasErrors && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                    <span>Certaines informations n&apos;ont pas pu être actualisées. Les autres données restent disponibles.</span>
                    <button type="button" onClick={() => void loadDashboardData()} className="font-semibold underline underline-offset-2">
                        Réessayer
                    </button>
                </div>
            )}

            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Résumé de santé">
                <DashboardMetric
                    href="/patient/rendez-vous"
                    icon={CalendarDays}
                    label="Prochain rendez-vous"
                    value={loading ? '…' : errors.appointments ? '—' : nextAppointment ? formatPatientDate(nextAppointment.dateHeure, {day: 'numeric', month: 'short'}) : 'Aucun'}
                    detail={nextAppointment
                        ? `${nextAppointment.dateHeure.split('T')[1]?.slice(0, 5) ?? ''} • Dr. ${[nextAppointment.prenomMedecin, nextAppointment.nomMedecin].filter(Boolean).join(' ')}`
                        : errors.appointments ? errors.appointments : 'Planifiez votre prochaine visite'}
                    tone="teal"
                />
                <DashboardMetric
                    href="/patient/prescriptions"
                    icon={Pill}
                    label="Ordonnances actives"
                    value={loading ? '…' : errors.prescriptions ? '—' : String(activePrescriptions)}
                    detail={errors.prescriptions ?? 'Prescriptions validées'}
                    tone="blue"
                />
                <DashboardMetric
                    href="/patient/examens"
                    icon={FlaskConical}
                    label="Examens enregistrés"
                    value={loading ? '…' : errors.exams ? '—' : String(examsCount ?? 0)}
                    detail={errors.exams ?? 'Demandes et résultats'}
                    tone="violet"
                />
                <DashboardMetric
                    href="/patient/dossier"
                    icon={FileHeart}
                    label="Mon dossier médical"
                    value={loading ? '…' : errors.record ? '—' : record?.groupeSanguin?.trim() || 'À compléter'}
                    detail={record?.numeroDossier ? `Dossier ${record.numeroDossier}` : errors.record ?? 'Groupe sanguin'}
                    tone="rose"
                />
            </section>

            <section className="grid gap-5 xl:grid-cols-[1.25fr_.75fr]">
                <Card className="overflow-hidden p-0">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#edf2f2] px-5 py-4 sm:px-6">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-[.12em] text-[#0e8b8c]">À venir</p>
                            <h2 className="mt-1 text-lg font-bold text-[#183b50]">Votre prochain rendez-vous</h2>
                        </div>
                        <Link href="/patient/rendez-vous" className="inline-flex items-center gap-1 text-xs font-semibold text-[#0e8b8c] hover:underline">
                            Mes rendez-vous <ArrowUpRight size={14} aria-hidden="true"/>
                        </Link>
                    </div>
                    <div className="p-5 sm:p-6">
                        {loading ? (
                            <div className="space-y-3">
                                <Skeleton className="h-5 w-48"/>
                                <Skeleton className="h-4 w-64"/>
                            </div>
                        ) : errors.appointments ? (
                            <p className="text-sm text-[#9a5c23]">{errors.appointments}</p>
                        ) : nextAppointment ? (
                            <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                                <div className="flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-2xl bg-[#e9f8f6] text-[#0a7778]">
                                    <span className="text-xs font-bold uppercase">{formatPatientDate(nextAppointment.dateHeure, {month: 'short'})}</span>
                                    <span className="mt-0.5 text-3xl font-bold leading-none">{formatPatientDate(nextAppointment.dateHeure, {day: 'numeric'})}</span>
                                    <span className="mt-1 text-xs font-medium">{formatPatientDate(nextAppointment.dateHeure, {weekday: 'long'})}</span>
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="text-lg font-bold text-[#183b50]">
                                        Dr. {[nextAppointment.prenomMedecin, nextAppointment.nomMedecin].filter(Boolean).join(' ')}
                                    </p>
                                    <p className="mt-1 text-sm text-[#718894]">{nextAppointment.motif || 'Consultation médicale'}</p>
                                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs font-medium text-[#55717e]">
                                        <span className="inline-flex items-center gap-1.5"><Clock3 size={14} className="text-[#0e8b8c]" aria-hidden="true"/>{nextAppointment.dateHeure.split('T')[1]?.slice(0, 5) ?? 'Heure à confirmer'}</span>
                                        <span className={`rounded-full px-2.5 py-1 ${nextAppointment.statut === 'CONFIRME' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                                            {nextAppointment.statut === 'CONFIRME' ? 'Confirmé' : 'En attente de confirmation'}
                                        </span>
                                    </div>
                                </div>
                                <Link href="/patient/rendez-vous" aria-label="Voir le rendez-vous" className="self-end rounded-xl border border-[#dce9e9] p-2.5 text-[#0e8b8c] transition hover:bg-[#f1faf8] sm:self-center">
                                    <ChevronRight size={18} aria-hidden="true"/>
                                </Link>
                            </div>
                        ) : (
                            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
                                <div>
                                    <p className="font-semibold text-[#23465b]">Pas de rendez-vous à venir</p>
                                    <p className="mt-1 text-sm text-[#78909c]">Choisissez un créneau avec un médecin du cabinet.</p>
                                </div>
                                <Link href="/patient/rendez-vous" className="inline-flex items-center gap-2 rounded-xl bg-[#0a7778] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0a7778]">
                                    <Plus size={15} aria-hidden="true"/> Réserver
                                </Link>
                            </div>
                        )}
                    </div>
                </Card>

                <Card>
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-[.12em] text-[#0e8b8c]">Accès rapide</p>
                            <h2 className="mt-1 text-lg font-bold text-[#183b50]">Mes espaces santé</h2>
                        </div>
                    </div>
                    <div className="mt-4 space-y-2">
                        <QuickLink href="/patient/dossier" icon={FileHeart} title="Dossier médical" description="Antécédents, allergies et documents"/>
                        <QuickLink href="/patient/prescriptions" icon={Pill} title="Prescriptions" description="Traitements et ordonnances PDF"/>
                        <QuickLink href="/patient/examens" icon={FlaskConical} title="Examens" description="Suivi et résultats validés"/>
                    </div>
                </Card>
            </section>

            <section className="grid gap-5 lg:grid-cols-2">
                <Card>
                    <div className="mb-4 flex items-center justify-between gap-3">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-[.12em] text-[#0e8b8c]">Votre parcours</p>
                            <h2 className="mt-1 text-lg font-bold text-[#183b50]">Consultations récentes</h2>
                        </div>
                        <Link href="/patient/dossier" className="text-xs font-semibold text-[#0e8b8c] hover:underline">Voir le dossier</Link>
                    </div>
                    {loading ? (
                        <div className="space-y-3">
                            <Skeleton className="h-14 rounded-xl"/>
                            <Skeleton className="h-14 rounded-xl"/>
                        </div>
                    ) : errors.consultations ? (
                        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{errors.consultations}</p>
                    ) : latestConsultation ? (
                        <div className="space-y-3">
                            {completedConsultations.slice(0, 2).map((consultation) => (
                                <div key={consultation.id} className="flex items-start gap-3 rounded-xl bg-[#f7fafb] p-3.5">
                                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#0e8b8c]">
                                        <CheckCircle2 size={17} aria-hidden="true"/>
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-semibold text-[#23465b]">{consultation.motif || 'Consultation médicale'}</p>
                                        <p className="mt-1 text-xs text-[#78909c]">
                                            {formatPatientDate(consultation.dateHeure, {day: 'numeric', month: 'long', year: 'numeric'})}
                                            {consultation.prenomMedecin || consultation.nomMedecin ? ` • Dr. ${[consultation.prenomMedecin, consultation.nomMedecin].filter(Boolean).join(' ')}` : ''}
                                        </p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="rounded-xl bg-[#f7fafb] p-5 text-center">
                            <CalendarDays className="mx-auto text-[#8ba1a8]" size={22} aria-hidden="true"/>
                            <p className="mt-2 text-sm font-semibold text-[#45616e]">Votre historique apparaîtra ici</p>
                            <p className="mt-1 text-xs text-[#8299a1]">Les consultations terminées seront ajoutées automatiquement.</p>
                        </div>
                    )}
                </Card>

                <Card className="relative overflow-hidden">
                    <div className="absolute -right-12 -top-12 h-36 w-36 rounded-full bg-[#e8f7f3]"/>
                    <div className="relative">
                        <div className="flex items-center justify-between gap-3">
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-[.12em] text-[#0e8b8c]">À garder à jour</p>
                                <h2 className="mt-1 text-lg font-bold text-[#183b50]">Votre profil santé</h2>
                            </div>
                            <HeartPulse size={20} className="text-[#0e8b8c]" aria-hidden="true"/>
                        </div>
                        <div className="mt-4 rounded-xl border border-[#edf2f2] bg-white/80 p-4">
                            {record && !errors.record ? (
                                <>
                                    <div className="flex items-start gap-3">
                                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e9f8f6] text-[#0e8b8c]">
                                            <ShieldAlert size={17} aria-hidden="true"/>
                                        </div>
                                        <div>
                                            <p className="text-sm font-semibold text-[#23465b]">Allergies connues</p>
                                            <p className="mt-1 whitespace-pre-wrap text-sm text-[#718894]">{record.allergies?.trim() || 'Aucune information renseignée'}</p>
                                        </div>
                                    </div>
                                    <div className="mt-4 border-t border-[#edf2f2] pt-3">
                                        <p className="text-xs text-[#8299a1]">Traitements en cours</p>
                                        <p className="mt-1 whitespace-pre-wrap text-sm text-[#45616e]">{record.traitementsEnCours?.trim() || 'Aucune information renseignée'}</p>
                                    </div>
                                </>
                            ) : errors.record ? (
                                <p className="text-sm text-[#9a5c23]">{errors.record}</p>
                            ) : (
                                <p className="text-sm text-[#78909c]">Chargement des informations de votre dossier…</p>
                            )}
                        </div>
                        <Link href="/patient/dossier" className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0e8b8c] hover:underline">
                            Consulter mon dossier <ArrowUpRight size={15} aria-hidden="true"/>
                        </Link>
                    </div>
                </Card>
            </section>
        </div>
    )
}

function DashboardMetric({
    href,
    icon: Icon,
    label,
    value,
    detail,
    tone,
}: {
    href: string
    icon: typeof CalendarDays
    label: string
    value: string
    detail: string
    tone: 'teal' | 'blue' | 'violet' | 'rose'
}) {
    const tones = {
        teal: 'bg-[#e7f7f4] text-[#0e8b8c]',
        blue: 'bg-[#edf3ff] text-[#5576bd]',
        violet: 'bg-[#f3efff] text-[#8063c8]',
        rose: 'bg-[#fff0ee] text-[#c96c61]',
    }

    return (
        <Link href={href} className="group rounded-2xl border border-[#e7eef0] bg-white p-4 transition hover:-translate-y-0.5 hover:border-[#cbe5e1] hover:shadow-[0_10px_28px_rgba(30,76,95,0.07)] sm:p-5">
            <div className="flex items-start justify-between gap-3">
                <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${tones[tone]}`}>
                    <Icon size={18} aria-hidden="true"/>
                </span>
                <ArrowUpRight size={16} className="text-[#a5b8bd] transition group-hover:text-[#0e8b8c]" aria-hidden="true"/>
            </div>
            <p className="mt-4 text-xs font-medium text-[#8299a1]">{label}</p>
            <p className="mt-1 truncate text-xl font-bold text-[#183b50]">{value}</p>
            <p className="mt-1 truncate text-xs text-[#8299a1]">{detail}</p>
        </Link>
    )
}

function QuickLink({
    href,
    icon: Icon,
    title,
    description,
}: {
    href: string
    icon: typeof FileHeart
    title: string
    description: string
}) {
    return (
        <Link href={href} className="group flex items-center gap-3 rounded-xl p-3 transition hover:bg-[#f2f9f8]">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e9f8f6] text-[#0e8b8c]">
                <Icon size={17} aria-hidden="true"/>
            </span>
            <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-[#23465b]">{title}</span>
                <span className="mt-0.5 block truncate text-xs text-[#8299a1]">{description}</span>
            </span>
            <ChevronRight size={16} className="text-[#a5b8bd] transition group-hover:translate-x-0.5 group-hover:text-[#0e8b8c]" aria-hidden="true"/>
        </Link>
    )
}

function List({rows}: {rows: ListRow[]}) {
    return (
        <div className="divide-y divide-[#edf2f2]">
            {rows.map(([label, title, description]) => (
                <div key={label} className="flex items-center justify-between gap-4 py-3">
                    <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#92a6ad]">{label}</p>
                        <p className="mt-1 text-sm font-semibold text-[#23465b]">{title}</p>
                        <p className="mt-1 text-xs text-[#81979f]">{description}</p>
                    </div>
                    <ChevronRight size={16} className="text-[#abc0c5]"/>
                </div>
            ))}
        </div>
    )
}

function SecretariatDashboard({user}: {user: AuthenticatedUser | null}) {
    const [appointments, setAppointments] = useState<Appointment[]>([])
    const [isLoadingAppointments, setIsLoadingAppointments] = useState(true)
    const [appointmentsError, setAppointmentsError] = useState('')
    const [reloadKey, setReloadKey] = useState(0)
    const [allAppointments, setAllAppointments] = useState<Appointment[]>([])
    const [isLoadingConfirmations, setIsLoadingConfirmations] = useState(true)
    const [confirmationsError, setConfirmationsError] = useState('')
    const [confirmationsReloadKey, setConfirmationsReloadKey] = useState(0)
    const [updatingAppointmentId, setUpdatingAppointmentId] = useState<number | null>(null)
    const [appointmentActionErrors, setAppointmentActionErrors] = useState<Record<number, string>>({})

    useEffect(() => {
        const controller = new AbortController()
        const today = new Date()
        const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`

        setIsLoadingAppointments(true)
        setAppointmentsError('')
        listAppointmentsForDay(date, controller.signal)
            .then(setAppointments)
            .catch((error: unknown) => {
                if (!controller.signal.aborted) {
                    setAppointmentsError(error instanceof Error ? error.message : 'Impossible de charger le planning.')
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) setIsLoadingAppointments(false)
            })

        return () => controller.abort()
    }, [reloadKey])

    useEffect(() => {
        const controller = new AbortController()
        setIsLoadingConfirmations(true)
        setConfirmationsError('')
        listAllAppointments(controller.signal)
            .then(setAllAppointments)
            .catch((error: unknown) => {
                if (!controller.signal.aborted) {
                    setConfirmationsError(error instanceof Error ? error.message : 'Impossible de charger les rendez-vous à confirmer.')
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) setIsLoadingConfirmations(false)
            })

        return () => controller.abort()
    }, [confirmationsReloadKey])

    const pendingAppointments = allAppointments
        .filter(({statut}) => statut === 'PLANIFIE')
        .sort((left, right) => left.dateHeure.localeCompare(right.dateHeure))
    const confirmedAppointmentsCount = appointments.filter(({statut}) => statut === 'CONFIRME').length
    const appointmentsToConfirmCount = pendingAppointments.length
    const expectedPatientsCount = new Set(
        appointments
            .filter(({statut}) => statut === 'PLANIFIE' || statut === 'CONFIRME')
            .map(({patientId}) => patientId),
    ).size

    const handleAppointmentAction = async (appointmentId: number, action: 'confirm' | 'cancel') => {
        if (updatingAppointmentId !== null) return
        setUpdatingAppointmentId(appointmentId)
        setAppointmentActionErrors((errors) => {
            const nextErrors = {...errors}
            delete nextErrors[appointmentId]
            return nextErrors
        })

        try {
            const statut = await changeAppointmentStatus(appointmentId, action)
            const updateStatus = (items: Appointment[]) => items.map((appointment) =>
                appointment.id === appointmentId ? {...appointment, statut} : appointment)
            setAllAppointments(updateStatus)
            setAppointments(updateStatus)
            showSuccessToast(action === 'confirm'
                ? 'Le rendez-vous a été confirmé.'
                : 'Le rendez-vous a été annulé.')
        } catch (error) {
            setAppointmentActionErrors((errors) => ({
                ...errors,
                [appointmentId]: error instanceof Error
                    ? error.message
                    : 'Impossible de modifier le statut du rendez-vous.',
            }))
        } finally {
            setUpdatingAppointmentId(null)
        }
    }

    const today = new Date()
    const formattedToday = new Intl.DateTimeFormat('fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    }).format(today)
    const todayAppointments = [...appointments].sort((left, right) =>
        left.dateHeure.localeCompare(right.dateHeure),
    )
    const isRefreshing = isLoadingAppointments || isLoadingConfirmations
    const displayName = user?.nom?.trim().split(/\s+/)[0] || 'Secrétariat'

    return (
        <div className="space-y-6">
            <section className="relative isolate overflow-hidden rounded-[28px] bg-gradient-to-br from-[#073e50] via-[#0a7778] to-[#12a6a0] px-6 py-7 text-white shadow-[0_20px_55px_rgba(8,125,126,0.18)] sm:px-9 sm:py-9">
                <div className="absolute -right-14 -top-32 -z-10 h-80 w-80 rounded-full border border-white/15"/>
                <div className="absolute bottom-[-110px] right-[22%] -z-10 h-48 w-48 rounded-full bg-[#b4f0dc]/10 blur-2xl"/>
                <div className="flex flex-wrap items-start justify-between gap-5">
                    <div className="max-w-2xl">
                        <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white/85">
                            <CalendarDays size={14} aria-hidden="true"/>
                            Espace de coordination du cabinet
                        </div>
                        <h1 className="mt-5 text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">
                            Bonjour {displayName}<span className="text-[#b8f1db]">.</span>
                        </h1>
                        <p className="mt-3 text-sm capitalize leading-6 text-white/75 sm:text-base">
                            {formattedToday} · Retrouvez le planning et les demandes à traiter.
                        </p>
                        <div className="mt-6 flex flex-wrap gap-3">
                            <Link
                                href="/secretariat/rendez-vous"
                                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#0a7778] shadow-sm transition hover:bg-[#e9fbf5]"
                            >
                                <Plus size={16} aria-hidden="true"/>
                                Nouveau rendez-vous
                            </Link>
                            <Link
                                href="/secretariat/planning"
                                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15"
                            >
                                <CalendarDays size={15} aria-hidden="true"/>
                                Voir le planning
                            </Link>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => {
                            setReloadKey((key) => key + 1)
                            setConfirmationsReloadKey((key) => key + 1)
                        }}
                        disabled={isRefreshing}
                        className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15 disabled:cursor-wait disabled:opacity-60"
                    >
                        <RefreshCw size={15} className={isRefreshing ? 'animate-spin' : ''} aria-hidden="true"/>
                        Actualiser
                    </button>
                </div>
            </section>

            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Résumé de l'activité du jour">
                <DashboardMetric
                    href="/secretariat/planning"
                    icon={CalendarDays}
                    label="Rendez-vous aujourd'hui"
                    value={isLoadingAppointments ? '…' : appointmentsError ? '—' : String(appointments.length)}
                    detail={appointmentsError ?? 'Tous les statuts confondus'}
                    tone="teal"
                />
                <DashboardMetric
                    href="/secretariat/planning"
                    icon={Users}
                    label="Patients attendus"
                    value={isLoadingAppointments ? '…' : appointmentsError ? '—' : String(expectedPatientsCount)}
                    detail={appointmentsError ?? 'Rendez-vous planifiés ou confirmés'}
                    tone="blue"
                />
                <DashboardMetric
                    href="/secretariat/rendez-vous"
                    icon={Clock3}
                    label="À confirmer"
                    value={isLoadingConfirmations ? '…' : confirmationsError ? '—' : String(appointmentsToConfirmCount)}
                    detail={confirmationsError ?? 'Demandes en attente'}
                    tone="violet"
                />
                <DashboardMetric
                    href="/secretariat/rendez-vous"
                    icon={CheckCircle2}
                    label="Confirmés aujourd'hui"
                    value={isLoadingAppointments ? '…' : appointmentsError ? '—' : String(confirmedAppointmentsCount)}
                    detail={appointmentsError ?? 'Patients dont le créneau est confirmé'}
                    tone="rose"
                />
            </section>

            <section className="grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
                <Card className="overflow-hidden p-0">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#edf2f2] px-5 py-4 sm:px-6">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-[.12em] text-[#0e8b8c]">Aujourd'hui</p>
                            <h2 className="mt-1 text-lg font-bold text-[#183b50]">Planning du cabinet</h2>
                        </div>
                        <Link href="/secretariat/planning" className="inline-flex items-center gap-1 text-xs font-semibold text-[#0e8b8c] hover:underline">
                            Planning complet <ArrowUpRight size={14} aria-hidden="true"/>
                        </Link>
                    </div>
                    <div className="overflow-x-auto px-5 py-2 sm:px-6">
                        <table className="w-full min-w-[560px] text-left text-sm">
                            <thead>
                                <tr className="border-b border-[#edf2f2] text-xs text-[#92a6ad]">
                                    <th className="py-3 font-medium">Heure</th>
                                    <th className="py-3 font-medium">Patient</th>
                                    <th className="py-3 font-medium">Médecin</th>
                                    <th className="py-3 font-medium">Statut</th>
                                </tr>
                            </thead>
                            <tbody>
                                {isLoadingAppointments ? (
                                    <tr><td colSpan={4} className="py-8 text-center text-sm text-[#78909c]">Chargement du planning…</td></tr>
                                ) : appointmentsError ? (
                                    <tr>
                                        <td colSpan={4} className="py-6 text-center text-sm text-[#b4533c]">
                                            <p>{appointmentsError}</p>
                                            <button type="button" onClick={() => setReloadKey((key) => key + 1)} className="mt-2 font-semibold underline">
                                                Réessayer
                                            </button>
                                        </td>
                                    </tr>
                                ) : todayAppointments.length === 0 ? (
                                    <tr><td colSpan={4} className="py-8 text-center text-sm text-[#78909c]">Aucun rendez-vous prévu aujourd'hui.</td></tr>
                                ) : todayAppointments.slice(0, 8).map((appointment) => (
                                    <AppointmentRow key={appointment.id} appointment={appointment}/>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {!isLoadingAppointments && !appointmentsError && todayAppointments.length > 8 && (
                        <div className="border-t border-[#edf2f2] px-6 py-3">
                            <Link href="/secretariat/planning" className="text-xs font-semibold text-[#0e8b8c] hover:underline">
                                Voir les {todayAppointments.length - 8} autres rendez-vous
                            </Link>
                        </div>
                    )}
                </Card>

                <Card>
                    <div className="mb-4 flex items-center justify-between gap-3">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-[.12em] text-[#d77652]">À traiter</p>
                            <h2 className="mt-1 text-lg font-bold text-[#183b50]">Demandes de rendez-vous</h2>
                        </div>
                        <Link href="/secretariat/rendez-vous" aria-label="Gérer les rendez-vous" className="rounded-lg border border-[#dce9e9] p-2 text-[#0e8b8c] transition hover:bg-[#f1faf8]">
                            <ArrowUpRight size={16} aria-hidden="true"/>
                        </Link>
                    </div>
                    <div className="space-y-3">
                        {isLoadingConfirmations ? (
                            <p className="py-6 text-center text-sm text-[#78909c]">Chargement des demandes…</p>
                        ) : confirmationsError ? (
                            <div className="py-6 text-center text-sm text-[#b4533c]">
                                <p>{confirmationsError}</p>
                                <button type="button" onClick={() => setConfirmationsReloadKey((key) => key + 1)} className="mt-2 font-semibold underline">
                                    Réessayer
                                </button>
                            </div>
                        ) : pendingAppointments.length === 0 ? (
                            <div className="rounded-xl bg-[#f7fafb] p-6 text-center">
                                <CheckCircle2 className="mx-auto text-[#0e8b8c]" size={24} aria-hidden="true"/>
                                <p className="mt-2 text-sm font-semibold text-[#45616e]">Tout est à jour</p>
                                <p className="mt-1 text-xs text-[#8299a1]">Aucune demande en attente de confirmation.</p>
                            </div>
                        ) : pendingAppointments.slice(0, 4).map((appointment) => (
                            <div key={appointment.id} className="rounded-xl border border-[#edf2f2] p-3.5">
                                <div className="flex justify-between gap-3">
                                    <p className="text-sm font-semibold text-[#23465b]">
                                        {[appointment.prenomPatient, appointment.nomPatient].filter(Boolean).join(' ') || 'Patient inconnu'}
                                    </p>
                                    <span className="shrink-0 text-right text-[10px] text-[#9aadb3]">{formatAppointmentDateTime(appointment.dateHeure)}</span>
                                </div>
                                <p className="mt-1 text-xs text-[#81979f]">
                                    {[appointment.motif, appointment.prenomMedecin || appointment.nomMedecin
                                        ? `Dr. ${[appointment.prenomMedecin, appointment.nomMedecin].filter(Boolean).join(' ')}`
                                        : null].filter(Boolean).join(' • ')}
                                </p>
                                {appointmentActionErrors[appointment.id] && (
                                    <p role="alert" className="mt-2 text-xs text-[#b4533c]">{appointmentActionErrors[appointment.id]}</p>
                                )}
                                <div className="mt-3 flex gap-2">
                                    <PermissionAction
                                        role="secretariat"
                                        permission="appointments.manage"
                                        type="button"
                                        onClick={() => handleAppointmentAction(appointment.id, 'confirm')}
                                        disabled={updatingAppointmentId !== null}
                                        className="rounded-lg bg-[#e4f6f4] px-3 py-1.5 text-xs font-semibold text-[#0e8b8c] disabled:opacity-60"
                                    >
                                        {updatingAppointmentId === appointment.id ? 'Mise à jour…' : 'Confirmer'}
                                    </PermissionAction>
                                    <PermissionAction
                                        role="secretariat"
                                        permission="appointments.manage"
                                        type="button"
                                        onClick={() => handleAppointmentAction(appointment.id, 'cancel')}
                                        disabled={updatingAppointmentId !== null}
                                        className="rounded-lg bg-[#fff0e9] px-3 py-1.5 text-xs font-semibold text-[#d77652] disabled:opacity-60"
                                    >
                                        Annuler
                                    </PermissionAction>
                                </div>
                            </div>
                        ))}
                    </div>
                    {!isLoadingConfirmations && !confirmationsError && pendingAppointments.length > 4 && (
                        <Link href="/secretariat/rendez-vous" className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#0e8b8c] hover:underline">
                            Voir les {pendingAppointments.length - 4} autres demandes <ChevronRight size={14} aria-hidden="true"/>
                        </Link>
                    )}
                </Card>
            </section>

            <section>
                <div className="mb-4">
                    <p className="text-xs font-semibold uppercase tracking-[.12em] text-[#0e8b8c]">Accès rapide</p>
                    <h2 className="mt-1 text-lg font-bold text-[#183b50]">Outils du secrétariat</h2>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    <QuickLink href="/secretariat/planning" icon={CalendarDays} title="Planning hebdomadaire" description="Consulter l'organisation des consultations"/>
                    <QuickLink href="/secretariat/rendez-vous" icon={Plus} title="Gérer les rendez-vous" description="Créer, modifier et confirmer les créneaux"/>
                    <QuickLink href="/secretariat/patients" icon={Users} title="Espace patients" description="Accéder à la gestion des patients"/>
                </div>
            </section>
        </div>
    )
}

function AppointmentRow({appointment}: {appointment: Appointment}) {
    const time = appointment.dateHeure.includes('T') ? appointment.dateHeure.split('T')[1].slice(0, 5) : '—'
    const patientName = [appointment.prenomPatient, appointment.nomPatient].filter(Boolean).join(' ') || 'Patient inconnu'
    const doctorName = [appointment.prenomMedecin, appointment.nomMedecin].filter(Boolean).join(' ')

    return (
        <tr className="border-b border-[#f0f4f4] last:border-0">
            <td className="py-3 font-semibold text-[#0e8b8c]">{time}</td>
            <td className="py-3 font-semibold text-[#23465b]">{patientName}</td>
            <td className="py-3 text-xs text-[#78909c]">{doctorName ? `Dr. ${doctorName}` : '—'}</td>
            <td className="py-3">
                <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${getAppointmentStatusClasses(appointment.statut)}`}>
                    {getAppointmentStatusLabel(appointment.statut)}
                </span>
            </td>
        </tr>
    )
}

function AdminDashboard() {
    const consultationsByDoctor = [
        {name: 'Dr. Aminata Diallo', count: '124', percentage: 100},
        {name: 'Dr. Alassane Kanté', count: '98', percentage: 79},
        {name: 'Dr. Sara Diop', count: '45', percentage: 36},
        {name: 'Dr. Rokhya Fall', count: '30', percentage: 24},
        {name: 'Dr. Pape Sarr', count: '15', percentage: 12},
    ]
    const recentActivity = [
        {name: 'Marie Dupont (Secrétaire)', action: 'Création de compte patient pour Chantal Gauthier.', time: 'Il y a 10m'},
        {name: 'Dr. Aminata Diallo', action: 'Validation de la prescription pour Thomas Laurent.', time: 'Il y a 45m'},
        {name: 'Marie Dupont (Secrétaire)', action: 'Modification de la date du rdv de Lucas Mercier.', time: 'Il y a 2h'},
        {name: 'Système MédiCab', action: 'Sauvegarde automatique quotidienne effectuée avec succès.', time: 'Hier, 23:30'},
    ]

    return (
        <>
            <Intro role="admin"/>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Stat label="Patients enregistrés" value="1 247" note="+24 ce mois-ci"/>
                <Stat label="Nouveaux ce mois" value="38" note="Objectif : 40" tone="blue"/>
                <Stat label="Consultations ce mois" value="312" note="Stable vs Fév"/>
                <Stat label="Taux d'absence" value="4.2 %" note="-0.8 % vs l’an dernier" tone="orange"/>
            </div>

            <div className="mt-5 grid gap-5 xl:grid-cols-[.9fr_1.1fr]">
                <Card>
                    <SectionTitle role="admin" title="Consultations par médecin"/>
                    <div className="space-y-4">
                        {consultationsByDoctor.map(({name, count, percentage}) => (
                            <div key={name}>
                                <div className="mb-1 flex justify-between text-sm">
                                    <span className="text-[#536f7b]">{name}</span>
                                    <span className="font-bold text-[#23465b]">{count}</span>
                                </div>
                                <div className="h-2 rounded-full bg-[#edf4f3]">
                                    <div
                                        className="h-2 rounded-full bg-[#0e8b8c]"
                                        style={{width: `${percentage}%`}}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                </Card>

                <Card>
                    <SectionTitle
                        role="admin"
                        permission="audit.read"
                        title="Activité récente du cabinet"
                        action="Voir le journal"
                    />
                    <div className="space-y-4">
                        {recentActivity.map(({name, action, time}) => (
                            <div key={action} className="flex gap-3">
                                <div className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#0e8b8c]"/>
                                <div>
                                    <div className="flex flex-wrap gap-2 text-sm">
                                        <span className="font-semibold text-[#23465b]">{name}</span>
                                        <span className="text-xs text-[#9aadb3]">{time}</span>
                                    </div>
                                    <p className="mt-1 text-xs leading-5 text-[#78909c]">{action}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </Card>
            </div>

            <Card className="mt-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <p className="text-sm font-semibold text-[#23465b]">
                            Suivi des impayés : 480 000 FCFA en attente de règlement
                        </p>
                        <p className="mt-1 text-xs text-[#81979f]">
                            Concerne 8 dossiers distincts de tiers payant mutuelle à relancer.
                        </p>
                    </div>
                    <PermissionAction
                        role="admin"
                        permission="invoices.manage"
                        className="rounded-xl bg-[#0e8b8c] px-4 py-2.5 text-sm font-semibold text-white"
                    >
                        Relancer les mutuelles
                    </PermissionAction>
                </div>
            </Card>
        </>
    )
}

function Intro({role, user}: {role: UserRole; user?: AuthenticatedUser | null}) {
    const welcome = user?.nom ? `Bienvenue ${user.nom} • ` : ''

    return (
        <div className="mb-7">
            <h1 className="text-2xl font-bold tracking-tight text-[#183b50]">{roleData[role].title}</h1>
            <p className="mt-2 text-sm text-[#78909c]">{welcome}{roleData[role].intro}</p>
        </div>
    )
}

function DashboardContent({role, user}: {role: UserRole; user: AuthenticatedUser | null}) {
    switch (role) {
        case 'patient':
            return <PatientDashboard user={user}/>
        case 'medecin':
            return <DoctorDashboard user={user}/>
        case 'secretariat':
            return <SecretariatDashboard user={user}/>
        case 'admin':
            return <AdminDashboard/>
    }
}

export function MedicabDashboard({role, user}: {role: UserRole; user: AuthenticatedUser | null}) {
    return (
        <DashboardLayout role={role} user={user}>
            <DashboardContent role={role} user={user}/>
        </DashboardLayout>
    )
}
