'use client'

import {
    ChevronLeft,
    ChevronRight,
    CircleAlert,
    LoaderCircle,
    Plus,
    RotateCcw,
    Search,
    ShieldCheck,
    Stethoscope,
    UserRound,
    Users,
    X,
} from 'lucide-react'
import Link from 'next/link'
import {useEffect, useMemo, useState} from 'react'
import {
    AlertDialog,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
    AdminUserApiError,
    deactivateAdminUser,
    listAdminUsers,
    reactivateAdminUser,
    type AdminUser,
    type CreateAdminUserInput,
} from '@/lib/admin-users'
import type {UserRole} from '@/lib/auth'
import {showSuccessToast} from '@/lib/toast'

const USERS_PER_PAGE = 10

const ROLE_OPTIONS: {value: CreateAdminUserInput['role']; label: string; display: string}[] = [
    {value: 'PATIENT', label: 'Patient', display: 'Patient'},
    {value: 'ADMINISTRATEUR', label: 'Administrateur', display: 'Administrateur'},
    {value: 'MEDECIN', label: 'Médecin', display: 'Médecin'},
    {value: 'SECRETAIRE', label: 'Secrétaire', display: 'Secrétaire'},
]

const ROLE_LABELS: Record<UserRole, string> = {
    patient: 'Patient',
    admin: 'Administrateur',
    medecin: 'Médecin',
    secretariat: 'Secrétaire',
}

const ROLE_CODE_PREFIXES: Record<UserRole, string> = {
    patient: 'PAT',
    secretariat: 'SEC',
    medecin: 'MED',
    admin: 'ADM',
}

const ROLE_STYLES: Record<UserRole, string> = {
    patient: 'bg-[#e4f6f4] text-[#0e8b8c]',
    admin: 'bg-[#f0eafe] text-[#7352a3]',
    medecin: 'bg-[#e4f6f4] text-[#0e8b8c]',
    secretariat: 'bg-[#fff1e8] text-[#d77652]',
}

function displayName(user: AdminUser) {
    return `${user.prenom} ${user.nom}`.trim()
}

function displayCode(user: AdminUser) {
    if (user.code && !user.code.startsWith('USER-')) return user.code
    const suffix = user.code?.startsWith('USER-')
        ? user.code.slice('USER-'.length)
        : String(user.id).padStart(6, '0')
    return `${ROLE_CODE_PREFIXES[user.role]}-${suffix}`
}

const fieldClass = 'w-full rounded-xl border border-[#dce7e9] bg-white px-3.5 py-2.5 text-sm text-[#183b50] outline-none transition focus:border-[#0e8b8c] focus:ring-2 focus:ring-[#0e8b8c]/15'

export function AdminUsers() {
    const [users, setUsers] = useState<AdminUser[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [loadError, setLoadError] = useState('')
    const [reloadKey, setReloadKey] = useState(0)
    const [search, setSearch] = useState('')
    const [roleFilter, setRoleFilter] = useState<UserRole | ''>('')
    const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
    const [currentPage, setCurrentPage] = useState(1)
    const [userToDeactivate, setUserToDeactivate] = useState<AdminUser | null>(null)
    const [deactivationError, setDeactivationError] = useState('')
    const [isDeactivating, setIsDeactivating] = useState(false)
    const [reactivatingUserId, setReactivatingUserId] = useState<number | null>(null)
    const [actionErrors, setActionErrors] = useState<Record<number, string>>({})

    useEffect(() => {
        const controller = new AbortController()
        setIsLoading(true)
        setLoadError('')
        listAdminUsers(controller.signal)
            .then(setUsers)
            .catch((error: unknown) => {
                if (error instanceof DOMException && error.name === 'AbortError') return
                setLoadError(error instanceof AdminUserApiError
                    ? error.message
                    : 'Impossible de charger les utilisateurs.')
            })
            .finally(() => {
                if (!controller.signal.aborted) setIsLoading(false)
            })
        return () => controller.abort()
    }, [reloadKey])

    const filteredUsers = useMemo(() => {
        const normalizedSearch = search.trim().toLocaleLowerCase('fr')
        return users
            .filter((user) => roleFilter === '' || user.role === roleFilter)
            .filter((user) => statusFilter === 'all'
                || (statusFilter === 'active' ? user.actif : !user.actif))
            .filter((user) => !normalizedSearch || [
                displayCode(user),
                user.nom,
                user.prenom,
                user.email,
                user.telephone,
            ].join(' ').toLocaleLowerCase('fr').includes(normalizedSearch))
            .sort((left, right) => right.id - left.id)
    }, [users, search, roleFilter, statusFilter])

    const totalPages = Math.ceil(filteredUsers.length / USERS_PER_PAGE)
    const page = Math.min(currentPage, Math.max(totalPages, 1))
    const visibleUsers = filteredUsers.slice((page - 1) * USERS_PER_PAGE, page * USERS_PER_PAGE)
    const activeCount = users.filter((user) => user.actif).length

    async function handleDeactivate() {
        if (!userToDeactivate || isDeactivating) return
        setIsDeactivating(true)
        setDeactivationError('')
        try {
            await deactivateAdminUser(userToDeactivate.id)
            setUsers((current) => current.map((user) => user.id === userToDeactivate.id
                ? {...user, actif: false}
                : user))
            showSuccessToast('Le compte utilisateur a été désactivé.')
            setUserToDeactivate(null)
        } catch (error) {
            setDeactivationError(error instanceof AdminUserApiError
                ? error.message
                : 'Impossible de désactiver cet utilisateur.')
        } finally {
            setIsDeactivating(false)
        }
    }

    async function handleReactivate(user: AdminUser) {
        if (reactivatingUserId !== null) return
        setReactivatingUserId(user.id)
        setActionErrors((current) => ({...current, [user.id]: ''}))
        try {
            const reactivated = await reactivateAdminUser(user.id)
            setUsers((current) => current.map((item) => item.id === reactivated.id ? reactivated : item))
            showSuccessToast('Le compte utilisateur a été réactivé.')
        } catch (error) {
            setActionErrors((current) => ({
                ...current,
                [user.id]: error instanceof AdminUserApiError
                    ? error.message
                    : 'Impossible de réactiver cet utilisateur.',
            }))
        } finally {
            setReactivatingUserId(null)
        }
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-[#183b50]">Gestion des utilisateurs</h1>
                    <p className="mt-2 text-sm text-[#78909c]">Gérez les comptes patients, administrateurs, médecins et secrétaires.</p>
                </div>
                <Link
                    href="/admin/utilisateurs/nouveau"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0e8b8c] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0a7778]"
                >
                    <Plus size={17}/>
                    Ajouter un utilisateur
                </Link>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {ROLE_OPTIONS.map(({value, display}) => {
                    const roleKey = value === 'ADMINISTRATEUR' ? 'admin'
                        : value === 'MEDECIN' ? 'medecin'
                            : value === 'SECRETAIRE' ? 'secretariat' : 'patient'
                    const Icon = value === 'ADMINISTRATEUR' ? ShieldCheck
                        : value === 'MEDECIN' ? Stethoscope
                            : value === 'SECRETAIRE' ? Users : UserRound
                    const count = users.filter((user) => user.role === roleKey).length
                    return (
                        <section key={value} className="rounded-2xl border border-[#e7eef0] bg-white p-4 shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                            <div className="flex items-center justify-between">
                                <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${ROLE_STYLES[roleKey]}`}>
                                    <Icon size={18}/>
                                </span>
                                <span className="text-2xl font-bold text-[#183b50]">{count}</span>
                            </div>
                            <p className="mt-3 text-sm font-medium text-[#78909c]">{display}{display === 'Patient' ? 's' : 's'}</p>
                        </section>
                    )
                })}
            </div>

            <section className="overflow-hidden rounded-2xl border border-[#e7eef0] bg-white shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                <div className="flex flex-col gap-3 border-b border-[#edf2f2] p-4 md:flex-row md:items-center">
                    <label className="relative min-w-0 flex-1">
                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#91a5ac]"/>
                        <input
                            type="search"
                            value={search}
                            onChange={(event) => {
                                setSearch(event.target.value)
                                setCurrentPage(1)
                            }}
                            placeholder="Rechercher par nom, code, email ou téléphone"
                            aria-label="Rechercher des utilisateurs"
                            className={`${fieldClass} pl-9`}
                        />
                    </label>
                    <select
                        value={roleFilter}
                        onChange={(event) => {
                            setRoleFilter(event.target.value as UserRole | '')
                            setCurrentPage(1)
                        }}
                        aria-label="Filtrer par rôle"
                        className={`${fieldClass} md:w-48`}
                    >
                        <option value="">Tous les rôles</option>
                        {ROLE_OPTIONS.map(({value, display}) => (
                            <option key={value} value={value === 'ADMINISTRATEUR' ? 'admin'
                                : value === 'MEDECIN' ? 'medecin'
                                    : value === 'SECRETAIRE' ? 'secretariat' : 'patient'}>
                                {display}
                            </option>
                        ))}
                    </select>
                    <select
                        value={statusFilter}
                        onChange={(event) => {
                            setStatusFilter(event.target.value as typeof statusFilter)
                            setCurrentPage(1)
                        }}
                        aria-label="Filtrer par statut"
                        className={`${fieldClass} md:w-40`}
                    >
                        <option value="all">Tous les statuts</option>
                        <option value="active">Actifs ({activeCount})</option>
                        <option value="inactive">Désactivés</option>
                    </select>
                </div>

                {loadError && (
                    <div className="m-5 flex items-start gap-3 rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-700" role="alert">
                        <CircleAlert size={18} className="mt-0.5 shrink-0"/>
                        <div className="flex-1">{loadError}</div>
                        <button type="button" onClick={() => setReloadKey((key) => key + 1)} className="font-semibold underline">Réessayer</button>
                    </div>
                )}

                {isLoading ? (
                    <div className="p-12 text-center text-sm text-[#78909c]">Chargement des utilisateurs…</div>
                ) : !loadError && filteredUsers.length === 0 ? (
                    <div className="p-12 text-center">
                        <Users className="mx-auto mb-3 text-[#a2b2b7]" size={28}/>
                        <p className="font-semibold text-[#55717e]">Aucun utilisateur trouvé</p>
                        <p className="mt-1 text-sm text-[#91a5ac]">Essayez de modifier votre recherche ou vos filtres.</p>
                    </div>
                ) : !loadError && (
                    <>
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[820px] text-left text-sm">
                                <thead className="bg-[#f7fafb] text-xs uppercase tracking-wide text-[#8299a1]">
                                    <tr>
                                        <th className="px-5 py-3 font-semibold">Utilisateur</th>
                                        <th className="px-5 py-3 font-semibold">Code</th>
                                        <th className="px-5 py-3 font-semibold">Rôle</th>
                                        <th className="px-5 py-3 font-semibold">Contact</th>
                                        <th className="px-5 py-3 font-semibold">Statut</th>
                                        <th className="px-5 py-3 text-right font-semibold">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {visibleUsers.map((user) => (
                                        <tr key={user.id} className="border-t border-[#f0f4f4]">
                                            <td className="px-5 py-4">
                                                <p className="font-semibold text-[#23465b]">{displayName(user)}</p>
                                                <p className="mt-1 text-xs text-[#8299a1]">{user.email}</p>
                                            </td>
                                            <td className="px-5 py-4 text-xs text-[#78909c]">{displayCode(user)}</td>
                                            <td className="px-5 py-4">
                                                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${ROLE_STYLES[user.role]}`}>
                                                    {ROLE_LABELS[user.role]}
                                                </span>
                                            </td>
                                            <td className="px-5 py-4 text-[#55717e]">{user.telephone || '—'}</td>
                                            <td className="px-5 py-4">
                                                <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${user.actif ? 'text-[#27866b]' : user.activationPending ? 'text-[#9a6b22]' : 'text-[#9a6b55]'}`}>
                                                    <span className={`h-1.5 w-1.5 rounded-full ${user.actif ? 'bg-[#42a983]' : 'bg-[#c28a2b]'}`}/>
                                                    {user.actif ? 'Actif' : user.activationPending ? 'En attente d’activation' : 'Désactivé'}
                                                </span>
                                            </td>
                                            <td className="px-5 py-4 text-right">
                                                <div className="inline-flex items-center gap-2">
                                                    <Link
                                                        href={`/admin/utilisateurs/${user.id}/modifier`}
                                                        className="rounded-lg border border-[#dce7e9] px-3 py-1.5 text-xs font-semibold text-[#55717e] transition hover:bg-[#f7fafb]"
                                                    >
                                                        Modifier
                                                    </Link>
                                                    {user.actif ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setDeactivationError('')
                                                                setUserToDeactivate(user)
                                                            }}
                                                            className="rounded-lg border border-[#f1d9d2] px-3 py-1.5 text-xs font-semibold text-[#b76550] transition hover:bg-[#fff7f4]"
                                                        >
                                                            Désactiver
                                                        </button>
                                                    ) : user.activationPending ? (
                                                        <span className="rounded-lg bg-[#fff9e8] px-3 py-1.5 text-xs font-medium text-[#9a6b22]">
                                                            Lien envoyé par e-mail
                                                        </span>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleReactivate(user)}
                                                            disabled={reactivatingUserId !== null}
                                                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#cce9df] px-3 py-1.5 text-xs font-semibold text-[#27866b] transition hover:bg-[#f1faf6] disabled:cursor-wait disabled:opacity-60"
                                                        >
                                                            {reactivatingUserId === user.id
                                                                ? <LoaderCircle size={13} className="animate-spin"/>
                                                                : <RotateCcw size={13}/>}
                                                            {reactivatingUserId === user.id ? 'Réactivation…' : 'Réactiver'}
                                                        </button>
                                                    )}
                                                </div>
                                                {actionErrors[user.id] && (
                                                    <p role="alert" className="mt-2 text-right text-xs text-red-700">{actionErrors[user.id]}</p>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <div className="flex flex-col gap-3 border-t border-[#edf2f2] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                            <p className="text-xs text-[#78909c]" aria-live="polite">
                                Affichage de {(page - 1) * USERS_PER_PAGE + 1} à {Math.min(page * USERS_PER_PAGE, filteredUsers.length)} sur {filteredUsers.length} utilisateurs
                            </p>
                            <nav aria-label="Pagination des utilisateurs" className="flex items-center justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => setCurrentPage((current) => Math.max(1, current - 1))}
                                    disabled={page <= 1}
                                    aria-label="Page précédente"
                                    className="inline-flex items-center gap-1 rounded-lg border border-[#dce7e9] px-3 py-2 text-xs font-semibold text-[#55717e] hover:bg-[#f7fafa] disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                    <ChevronLeft size={15}/>
                                    Précédent
                                </button>
                                <span className="min-w-20 text-center text-xs font-medium text-[#55717e]">Page {page} / {Math.max(totalPages, 1)}</span>
                                <button
                                    type="button"
                                    onClick={() => setCurrentPage((current) => Math.min(totalPages, current + 1))}
                                    disabled={page >= totalPages}
                                    aria-label="Page suivante"
                                    className="inline-flex items-center gap-1 rounded-lg border border-[#dce7e9] px-3 py-2 text-xs font-semibold text-[#55717e] hover:bg-[#f7fafa] disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                    Suivant
                                    <ChevronRight size={15}/>
                                </button>
                            </nav>
                        </div>
                    </>
                )}
            </section>

            <AlertDialog open={userToDeactivate !== null} onOpenChange={(open) => {
                if (!open && !isDeactivating) {
                    setUserToDeactivate(null)
                    setDeactivationError('')
                }
            }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Désactiver ce compte ?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Le compte de {userToDeactivate ? displayName(userToDeactivate) : 'cet utilisateur'} ne pourra plus accéder à l’application. Cette action ne supprime pas ses données.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    {deactivationError && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{deactivationError}</p>}
                    <AlertDialogFooter>
                        <button type="button" onClick={() => setUserToDeactivate(null)} disabled={isDeactivating} className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#dce7e9] px-4 py-2.5 text-sm font-semibold text-[#55717e] disabled:opacity-50">
                            <X size={15}/>
                            Annuler
                        </button>
                        <button type="button" onClick={handleDeactivate} disabled={isDeactivating} className="rounded-xl bg-[#b76550] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
                            {isDeactivating ? 'Désactivation…' : 'Désactiver'}
                        </button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}
