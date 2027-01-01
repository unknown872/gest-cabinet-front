'use client'

import {useEffect, useMemo, useState, type ReactNode} from 'react'
import Link from 'next/link'
import {Check, ChevronLeft, ChevronRight, CircleAlert, Edit3, Plus, RotateCcw, Search, Stethoscope, UserRound, X} from 'lucide-react'
import {AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle} from '@/components/ui/alert-dialog'
import {Loader} from '@/components/ui/loader'
import {AdminUserApiError, deactivateAdminUser, listAdminSpecialties, reactivateAdminUser, type AdminSpecialty} from '@/lib/admin-users'
import {listDoctors, type Doctor} from '@/lib/appointments-patient'
import {showSuccessToast} from '@/lib/toast'

const PAGE_SIZE = 10
const fieldClass = 'w-full rounded-xl border border-[#dce7e9] bg-white px-3.5 py-2.5 text-sm text-[#183b50] outline-none transition focus:border-[#0e8b8c] focus:ring-2 focus:ring-[#0e8b8c]/15'

function fullName(doctor: Doctor) {
    return `Dr. ${doctor.prenom} ${doctor.nom}`.trim()
}

export function AdminDoctors() {
    const [doctors, setDoctors] = useState<Doctor[]>([])
    const [specialties, setSpecialties] = useState<AdminSpecialty[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [loadError, setLoadError] = useState('')
    const [reloadKey, setReloadKey] = useState(0)
    const [search, setSearch] = useState('')
    const [specialtyFilter, setSpecialtyFilter] = useState('')
    const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
    const [currentPage, setCurrentPage] = useState(1)
    const [doctorToDeactivate, setDoctorToDeactivate] = useState<Doctor | null>(null)
    const [isDeactivating, setIsDeactivating] = useState(false)
    const [reactivatingId, setReactivatingId] = useState<number | null>(null)
    const [actionError, setActionError] = useState('')

    useEffect(() => {
        const controller = new AbortController()
        setIsLoading(true)
        setLoadError('')
        Promise.all([listDoctors(controller.signal), listAdminSpecialties(controller.signal)])
            .then(([doctorList, specialtyList]) => {
                setDoctors(doctorList)
                setSpecialties(specialtyList)
            })
            .catch((error: unknown) => {
                if (controller.signal.aborted) return
                if (error instanceof DOMException && error.name === 'AbortError') return
                setLoadError(error instanceof Error ? error.message : 'Impossible de charger les médecins.')
            })
            .finally(() => {
                if (!controller.signal.aborted) setIsLoading(false)
            })
        return () => controller.abort()
    }, [reloadKey])

    const filteredDoctors = useMemo(() => {
        const needle = search.trim().toLocaleLowerCase('fr')
        return doctors
            .filter((doctor) => statusFilter === 'all' || (statusFilter === 'active' ? doctor.actif : !doctor.actif))
            .filter((doctor) => !specialtyFilter || doctor.specialites?.some((specialty) => String(specialty.id) === specialtyFilter))
            .filter((doctor) => !needle || [doctor.codeMedecin, doctor.nom, doctor.prenom, doctor.email, doctor.telephone,
                ...(doctor.specialites ?? []).map((specialty) => specialty.libelle)].join(' ').toLocaleLowerCase('fr').includes(needle))
            .sort((a, b) => a.nom.localeCompare(b.nom, 'fr') || a.prenom.localeCompare(b.prenom, 'fr'))
    }, [doctors, search, specialtyFilter, statusFilter])

    const totalPages = Math.ceil(filteredDoctors.length / PAGE_SIZE)
    const page = Math.min(currentPage, Math.max(totalPages, 1))
    const visibleDoctors = filteredDoctors.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
    const activeCount = doctors.filter((doctor) => doctor.actif).length

    async function handleDeactivate() {
        if (!doctorToDeactivate || isDeactivating) return
        setIsDeactivating(true)
        setActionError('')
        try {
            await deactivateAdminUser(doctorToDeactivate.id)
            setDoctors((current) => current.map((doctor) => doctor.id === doctorToDeactivate.id ? {...doctor, actif: false} : doctor))
            setDoctorToDeactivate(null)
            showSuccessToast('Le compte médecin a été désactivé.')
        } catch (error) {
            setActionError(error instanceof AdminUserApiError ? error.message : 'Impossible de désactiver ce médecin.')
        } finally {
            setIsDeactivating(false)
        }
    }

    async function handleReactivate(doctor: Doctor) {
        if (reactivatingId !== null) return
        setReactivatingId(doctor.id)
        setActionError('')
        try {
            await reactivateAdminUser(doctor.id)
            setDoctors((current) => current.map((item) => item.id === doctor.id ? {...item, actif: true} : item))
            showSuccessToast('Le compte médecin a été réactivé.')
        } catch (error) {
            setActionError(error instanceof AdminUserApiError ? error.message : 'Impossible de réactiver ce médecin.')
        } finally {
            setReactivatingId(null)
        }
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-[#183b50]">Gestion des médecins</h1>
                    <p className="mt-2 text-sm text-[#78909c]">Consultez les profils médicaux, leurs spécialités et l’état de leur compte.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Link href="/admin/medecins/specialites" className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#dce7e9] bg-white px-4 py-2.5 text-sm font-semibold text-[#55717e] transition hover:bg-[#f7fafa]">
                        <Stethoscope size={17}/>Gérer les spécialités
                    </Link>
                    <Link href="/admin/utilisateurs/nouveau" className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0e8b8c] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0a7778]">
                        <Plus size={17}/>Ajouter un médecin
                    </Link>
                </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
                <SummaryCard label="Médecins" value={doctors.length} icon={<UserRound size={18}/>} />
                <SummaryCard label="Comptes actifs" value={activeCount} icon={<Check size={18}/>} />
                <SummaryCard label="Spécialités" value={specialties.length} icon={<Stethoscope size={18}/>} />
            </div>

            <section className="overflow-hidden rounded-2xl border border-[#e7eef0] bg-white shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                <div className="flex flex-col gap-3 border-b border-[#edf2f2] p-4 md:flex-row md:items-center">
                    <label className="relative min-w-0 flex-1">
                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#91a5ac]"/>
                        <input type="search" value={search} onChange={(event) => {setSearch(event.target.value); setCurrentPage(1)}} placeholder="Rechercher par nom, code, spécialité ou contact" aria-label="Rechercher des médecins" className={`${fieldClass} pl-9`}/>
                    </label>
                    <select value={specialtyFilter} onChange={(event) => {setSpecialtyFilter(event.target.value); setCurrentPage(1)}} aria-label="Filtrer par spécialité" className={`${fieldClass} md:w-56`}>
                        <option value="">Toutes les spécialités</option>
                        {specialties.map((specialty) => <option key={specialty.id} value={specialty.id}>{specialty.libelle}</option>)}
                    </select>
                    <select value={statusFilter} onChange={(event) => {setStatusFilter(event.target.value as typeof statusFilter); setCurrentPage(1)}} aria-label="Filtrer par statut" className={`${fieldClass} md:w-40`}>
                        <option value="all">Tous les statuts</option><option value="active">Actifs ({activeCount})</option><option value="inactive">Désactivés</option>
                    </select>
                </div>

                {loadError && <div role="alert" className="m-5 flex items-start gap-3 rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-700"><CircleAlert size={18} className="mt-0.5 shrink-0"/><p className="flex-1">{loadError}</p><button type="button" onClick={() => setReloadKey((key) => key + 1)} className="font-semibold underline">Réessayer</button></div>}
                {actionError && <div role="alert" className="mx-5 mt-4 flex justify-between gap-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{actionError}<button type="button" aria-label="Fermer le message" onClick={() => setActionError('')}><X size={16}/></button></div>}

                {isLoading ? <div className="p-12"><Loader label="Chargement des médecins…"/></div> : !loadError && filteredDoctors.length === 0 ? (
                    <div className="p-12 text-center"><Stethoscope className="mx-auto mb-3 text-[#a2b2b7]" size={28}/><p className="font-semibold text-[#55717e]">Aucun médecin trouvé</p><p className="mt-1 text-sm text-[#91a5ac]">Modifiez votre recherche ou vos filtres.</p></div>
                ) : !loadError && <>
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[940px] text-left text-sm">
                            <thead className="bg-[#f7fafb] text-xs uppercase tracking-wide text-[#8299a1]"><tr><th className="px-5 py-3 font-semibold">Médecin</th><th className="px-5 py-3 font-semibold">Code</th><th className="px-5 py-3 font-semibold">Spécialités</th><th className="px-5 py-3 font-semibold">Contact</th><th className="px-5 py-3 font-semibold">Statut</th><th className="px-5 py-3 text-right font-semibold">Actions</th></tr></thead>
                            <tbody className="divide-y divide-[#edf2f2]">
                                {visibleDoctors.map((doctor) => <tr key={doctor.id} className="hover:bg-[#fbfdfd]">
                                    <td className="px-5 py-4"><div className="font-semibold text-[#24445a]">{fullName(doctor)}</div><div className="mt-1 text-xs text-[#8299a1]">{doctor.email || 'E-mail indisponible'}</div></td>
                                    <td className="px-5 py-4 text-xs font-medium text-[#55717e]">{doctor.codeMedecin || '—'}</td>
                                    <td className="px-5 py-4"><div className="flex max-w-[260px] flex-wrap gap-1.5">{doctor.specialites?.length ? doctor.specialites.map((specialty) => <span key={specialty.id} className="rounded-full bg-[#e4f6f4] px-2.5 py-1 text-xs font-medium text-[#0e7778]">{specialty.libelle}</span>) : <span className="text-xs text-[#91a5ac]">Non renseignée</span>}</div></td>
                                    <td className="px-5 py-4 text-xs text-[#55717e]">{doctor.telephone || '—'}</td>
                                    <td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${doctor.actif ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{doctor.actif ? 'Actif' : 'Désactivé'}</span></td>
                                    <td className="px-5 py-4"><div className="flex justify-end gap-2"><Link href={`/admin/utilisateurs/${doctor.id}/modifier`} className="inline-flex items-center gap-1.5 rounded-lg border border-[#dce7e9] px-2.5 py-2 text-xs font-semibold text-[#55717e] hover:bg-[#f7fafa]"><Edit3 size={14}/>Modifier</Link>{doctor.actif ? <button type="button" onClick={() => {setDoctorToDeactivate(doctor); setActionError('')}} className="rounded-lg px-2.5 py-2 text-xs font-semibold text-[#b76550] hover:bg-red-50">Désactiver</button> : <button type="button" disabled={reactivatingId === doctor.id} onClick={() => void handleReactivate(doctor)} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-[#0e8b8c] hover:bg-[#e4f6f4] disabled:opacity-50"><RotateCcw size={14}/>{reactivatingId === doctor.id ? 'Réactivation…' : 'Réactiver'}</button>}</div></td>
                                </tr>)}
                            </tbody>
                        </table>
                    </div>
                    <div className="flex flex-col gap-3 border-t border-[#edf2f2] px-5 py-4 sm:flex-row sm:items-center sm:justify-between"><p className="text-xs text-[#8299a1]">Affichage de {(page - 1) * PAGE_SIZE + 1} à {Math.min(page * PAGE_SIZE, filteredDoctors.length)} sur {filteredDoctors.length} médecins</p><div className="flex items-center gap-2"><button type="button" onClick={() => setCurrentPage((current) => Math.max(1, current - 1))} disabled={page <= 1} aria-label="Page précédente" className="inline-flex items-center gap-1 rounded-lg border border-[#dce7e9] px-3 py-2 text-xs font-semibold text-[#55717e] hover:bg-[#f7fafa] disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft size={15}/>Précédent</button><span className="px-2 text-xs text-[#8299a1]">Page {page} / {Math.max(totalPages, 1)}</span><button type="button" onClick={() => setCurrentPage((current) => Math.min(totalPages, current + 1))} disabled={page >= totalPages} aria-label="Page suivante" className="inline-flex items-center gap-1 rounded-lg border border-[#dce7e9] px-3 py-2 text-xs font-semibold text-[#55717e] hover:bg-[#f7fafa] disabled:cursor-not-allowed disabled:opacity-40">Suivant<ChevronRight size={15}/></button></div></div>
                </>}
            </section>

            <AlertDialog open={doctorToDeactivate !== null} onOpenChange={(open) => {if (!open && !isDeactivating) setDoctorToDeactivate(null)}}>
                <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Désactiver ce compte médecin ?</AlertDialogTitle><AlertDialogDescription>{doctorToDeactivate ? `${fullName(doctorToDeactivate)} ne pourra plus accéder à son espace.` : ''}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><button type="button" onClick={() => setDoctorToDeactivate(null)} disabled={isDeactivating} className="rounded-xl border border-[#dce7e9] px-4 py-2.5 text-sm font-semibold text-[#55717e] disabled:opacity-50">Annuler</button><button type="button" onClick={() => void handleDeactivate()} disabled={isDeactivating} className="rounded-xl bg-[#b76550] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{isDeactivating ? 'Désactivation…' : 'Désactiver'}</button></AlertDialogFooter></AlertDialogContent>
            </AlertDialog>
        </div>
    )
}

function SummaryCard({label, value, icon}: {label: string; value: number; icon: ReactNode}) {
    return <section className="rounded-2xl border border-[#e7eef0] bg-white p-4 shadow-[0_4px_18px_rgba(30,76,95,0.03)]"><div className="flex items-center justify-between"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#e4f6f4] text-[#0e8b8c]">{icon}</span><span className="text-2xl font-bold text-[#183b50]">{value}</span></div><p className="mt-3 text-sm font-medium text-[#78909c]">{label}</p></section>
}
