'use client'

import Link from 'next/link'
import {useEffect, useMemo, useState} from 'react'
import {
    ArrowUpRight,
    CalendarDays,
    CheckCircle2,
    ChevronRight,
    CircleUserRound,
    FileText,
    Plus,
    RefreshCw,
    ShieldCheck,
    Stethoscope,
    Users,
    WalletCards,
} from 'lucide-react'
import {roleData} from '@/lib/permissions'
import type {AuthenticatedUser, UserRole} from '@/lib/auth'
import {listAdminUsers, type AdminUser} from '@/lib/admin-users'
import {
    formatCurrencyCfa,
    getFactureStatusMeta,
    listAllInvoices,
    type Facture,
} from '@/lib/factures'

function Card({children, className = ''}: {children: React.ReactNode; className?: string}) {
    return (
        <section className={`rounded-2xl border border-[#e7eef0] bg-white p-5 shadow-[0_4px_18px_rgba(30,76,95,0.03)] ${className}`}>
            {children}
        </section>
    )
}

function DashboardMetricCard({href, icon: Icon, label, value, detail, tone}: {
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

const roleLabels: Record<UserRole, string> = {
    admin: 'Administrateur',
    medecin: 'Médecin',
    secretariat: 'Secrétaire',
    patient: 'Patient',
}

function formatDate(value: string): string {
    const date = new Date(`${value.slice(0, 10)}T00:00:00`)
    if (Number.isNaN(date.getTime())) return 'Date indisponible'
    return new Intl.DateTimeFormat('fr-FR', {day: 'numeric', month: 'short', year: 'numeric'}).format(date)
}

function QuickLink({href, icon: Icon, title, description}: {
    href: string
    icon: typeof FileText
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

export function AdminOverviewDashboard({user}: {user: AuthenticatedUser | null}) {
    const [users, setUsers] = useState<AdminUser[]>([])
    const [invoices, setInvoices] = useState<Facture[]>([])
    const [usersError, setUsersError] = useState('')
    const [invoicesError, setInvoicesError] = useState('')
    const [isLoading, setIsLoading] = useState(true)
    const [reloadKey, setReloadKey] = useState(0)

    useEffect(() => {
        let mounted = true
        const controller = new AbortController()
        setIsLoading(true)
        setUsersError('')
        setInvoicesError('')

        Promise.allSettled([listAdminUsers(controller.signal), listAllInvoices()])
            .then(([usersResult, invoicesResult]) => {
                if (!mounted) return
                if (usersResult.status === 'fulfilled') setUsers(usersResult.value)
                else if (!(usersResult.reason instanceof DOMException && usersResult.reason.name === 'AbortError')) {
                    setUsersError(usersResult.reason instanceof Error
                        ? usersResult.reason.message
                        : 'Impossible de charger les comptes.')
                }
                if (invoicesResult.status === 'fulfilled') setInvoices(invoicesResult.value)
                else {
                    setInvoicesError(invoicesResult.reason instanceof Error
                        ? invoicesResult.reason.message
                        : 'Impossible de charger la facturation.')
                }
            })
            .finally(() => {
                if (mounted) setIsLoading(false)
            })

        return () => {
            mounted = false
            controller.abort()
        }
    }, [reloadKey])

    const metrics = useMemo(() => {
        const activeOfRole = (role: UserRole) => users.filter((item) => item.role === role && item.actif).length
        const openInvoices = invoices.filter((invoice) => invoice.statut !== 'PAYEE' && invoice.statut !== 'ANNULEE')
        return {
            patients: activeOfRole('patient'),
            doctors: activeOfRole('medecin'),
            team: users.filter((item) => item.actif && (item.role === 'admin' || item.role === 'secretariat')).length,
            inactive: users.filter((item) => !item.actif).length,
            openInvoices,
            balanceDue: openInvoices.reduce((total, invoice) => total + invoice.resteAPayer, 0),
        }
    }, [invoices, users])

    const inactiveUsers = useMemo(() => users.filter((item) => !item.actif).slice(0, 5), [users])
    const invoiceFollowUp = useMemo(() => metrics.openInvoices
        .slice()
        .sort((left, right) => right.dateEmission.localeCompare(left.dateEmission))
        .slice(0, 5), [metrics.openInvoices])
    const displayName = user?.nom?.trim().split(/\s+/)[0] || 'Administration'
    const today = new Intl.DateTimeFormat('fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    }).format(new Date())
    const isRefreshing = isLoading
    const retry = () => setReloadKey((key) => key + 1)

    return (
        <div className="space-y-6">
            <section className="relative isolate overflow-hidden rounded-[28px] bg-gradient-to-br from-[#073e50] via-[#0a7778] to-[#12a6a0] px-6 py-7 text-white shadow-[0_20px_55px_rgba(8,125,126,0.18)] sm:px-9 sm:py-9">
                <div className="absolute -right-14 -top-32 -z-10 h-80 w-80 rounded-full border border-white/15"/>
                <div className="absolute bottom-[-110px] right-[22%] -z-10 h-48 w-48 rounded-full bg-[#b4f0dc]/10 blur-2xl"/>
                <div className="flex flex-wrap items-start justify-between gap-5">
                    <div className="max-w-2xl">
                        <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white/85">
                            <ShieldCheck size={14} aria-hidden="true"/>
                            Administration du cabinet
                        </div>
                        <h1 className="mt-5 text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">
                            Bonjour {displayName}<span className="text-[#b8f1db">.</span>
                        </h1>
                        <p className="mt-3 text-sm capitalize leading-6 text-white/75 sm:text-base">
                            {today} · Suivez l’équipe, les comptes et la situation administrative.
                        </p>
                        <div className="mt-6 flex flex-wrap gap-3">
                            <Link href="/admin/utilisateurs/nouveau" className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#0a7778] shadow-sm transition hover:bg-[#e9fbf5]">
                                <Plus size={16} aria-hidden="true"/>
                                Créer un compte
                            </Link>
                            <Link href="/admin/utilisateurs" className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15">
                                <Users size={15} aria-hidden="true"/>
                                Gérer les comptes
                            </Link>
                        </div>
                    </div>
                    <button type="button" onClick={retry} disabled={isRefreshing} className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15 disabled:cursor-wait disabled:opacity-60">
                        <RefreshCw size={15} className={isRefreshing ? 'animate-spin' : ''} aria-hidden="true"/>
                        Actualiser
                    </button>
                </div>
            </section>

            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Résumé de l’administration">
                <DashboardMetricCard href="/admin/utilisateurs" icon={CircleUserRound} label="Patients actifs" value={isLoading ? '…' : usersError ? '—' : String(metrics.patients)} detail={usersError || 'Comptes patients activés'} tone="teal"/>
                <DashboardMetricCard href="/admin/utilisateurs" icon={Stethoscope} label="Médecins actifs" value={isLoading ? '…' : usersError ? '—' : String(metrics.doctors)} detail={usersError || 'Comptes médecins activés'} tone="blue"/>
                <DashboardMetricCard href="/admin/utilisateurs" icon={Users} label="Équipe administrative" value={isLoading ? '…' : usersError ? '—' : String(metrics.team)} detail={usersError || 'Administrateurs et secrétaires actifs'} tone="violet"/>
                <DashboardMetricCard href="/admin/facturation" icon={WalletCards} label="Factures à suivre" value={isLoading ? '…' : invoicesError ? '—' : String(metrics.openInvoices.length)} detail={isLoading ? 'Chargement…' : invoicesError || formatCurrencyCfa(metrics.balanceDue)} tone="rose"/>
            </section>

            {(usersError || invoicesError) && (
                <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                    <span>{[usersError, invoicesError].filter(Boolean).join(' ')}</span>
                    <button type="button" onClick={retry} className="font-semibold underline underline-offset-2">Réessayer</button>
                </div>
            )}

            <section className="grid gap-5 xl:grid-cols-2" aria-label="Éléments à suivre">
                <Card>
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="text-base font-bold text-[#183b50]">Comptes inactifs</h2>
                            <p className="mt-1 text-xs text-[#8299a1]">Activation en attente ou compte désactivé.</p>
                        </div>
                        <Link href="/admin/utilisateurs" className="inline-flex items-center gap-1 text-xs font-semibold text-[#0e8b8c] hover:underline">
                            Voir les comptes<ChevronRight size={14} aria-hidden="true"/>
                        </Link>
                    </div>
                    {isLoading ? (
                        <div className="space-y-3">{[0, 1, 2].map((item) => <div key={item} className="h-12 animate-pulse rounded-xl bg-[#f3f7f7]"/>)}</div>
                    ) : usersError ? (
                        <p className="rounded-xl bg-[#f7fafa] px-4 py-5 text-sm text-[#78909c]">Les comptes ne sont pas disponibles pour le moment.</p>
                    ) : inactiveUsers.length === 0 ? (
                        <div className="flex items-center gap-3 rounded-xl bg-emerald-50 px-4 py-4 text-sm text-emerald-800">
                            <CheckCircle2 size={18} aria-hidden="true"/>Tous les comptes sont actifs.
                        </div>
                    ) : (
                        <div className="divide-y divide-[#edf2f2]">
                            {inactiveUsers.map((account) => (
                                <div key={account.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                                    <div className="min-w-0">
                                        <p className="truncate text-sm font-semibold text-[#23465b]">{account.prenom} {account.nom}</p>
                                        <p className="truncate text-xs text-[#8299a1]">{roleLabels[account.role]} · {account.email}</p>
                                    </div>
                                    <Link href={`/admin/utilisateurs/${account.id}/modifier`} className="shrink-0 text-xs font-semibold text-[#0e8b8c] hover:underline">Examiner</Link>
                                </div>
                            ))}
                        </div>
                    )}
                </Card>

                <Card>
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="text-base font-bold text-[#183b50]">Factures à suivre</h2>
                            <p className="mt-1 text-xs text-[#8299a1]">Montants restants sur les factures non réglées.</p>
                        </div>
                        <span className="rounded-full bg-[#fff1e8] px-3 py-1 text-xs font-semibold text-[#d77652]">{invoicesError ? '—' : formatCurrencyCfa(metrics.balanceDue)}</span>
                    </div>
                    {isLoading ? (
                        <div className="space-y-3">{[0, 1, 2].map((item) => <div key={item} className="h-12 animate-pulse rounded-xl bg-[#f3f7f7]"/>)}</div>
                    ) : invoicesError ? (
                        <p className="rounded-xl bg-[#f7fafa] px-4 py-5 text-sm text-[#78909c]">Les factures ne sont pas disponibles pour le moment.</p>
                    ) : invoiceFollowUp.length === 0 ? (
                        <div className="flex items-center gap-3 rounded-xl bg-emerald-50 px-4 py-4 text-sm text-emerald-800">
                            <CheckCircle2 size={18} aria-hidden="true"/>Aucune facture n’est à suivre actuellement.
                        </div>
                    ) : (
                        <div className="divide-y divide-[#edf2f2]">
                            {invoiceFollowUp.map((invoice) => {
                                const status = getFactureStatusMeta(invoice.statut)
                                return (
                                    <div key={invoice.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                                        <div className="min-w-0">
                                            <p className="text-sm font-semibold text-[#23465b]">{invoice.patientPrenom} {invoice.patientNom}</p>
                                            <p className="text-xs text-[#8299a1]">{invoice.numeroFacture} · {formatDate(invoice.dateEmission)}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-sm font-bold text-[#23465b]">{formatCurrencyCfa(invoice.resteAPayer)}</p>
                                            <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${status.className}`}>{status.label}</span>
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    )}
                </Card>
            </section>

            <section>
                <div className="mb-4">
                    <p className="text-xs font-semibold uppercase tracking-[.12em] text-[#0e8b8c]">Accès rapide</p>
                    <h2 className="mt-1 text-lg font-bold text-[#183b50]">Actions d’administration</h2>
                </div>
                <Card className="grid gap-2 sm:grid-cols-2">
                    <QuickLink href="/admin/utilisateurs/nouveau" icon={Plus} title="Créer un compte" description="Patient, médecin ou équipe"/>
                    <QuickLink href="/admin/utilisateurs" icon={Users} title="Gérer les comptes" description="Modifier, réactiver ou désactiver"/>
                </Card>
            </section>
        </div>
    )
}
