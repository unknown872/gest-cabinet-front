'use client'

import {useEffect, useMemo, useState, type FormEvent} from 'react'
import Link from 'next/link'
import {ArrowLeft, CircleAlert, Pencil, Plus, Search, Stethoscope, Trash2, X} from 'lucide-react'
import {AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle} from '@/components/ui/alert-dialog'
import {Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Loader} from '@/components/ui/loader'
import {AdminUserApiError, createAdminSpecialty, deleteAdminSpecialty, listAdminSpecialties, updateAdminSpecialty, type AdminSpecialty, type AdminSpecialtyInput} from '@/lib/admin-users'
import {showSuccessToast} from '@/lib/toast'

const inputClass = 'w-full rounded-xl border border-[#dce7e9] bg-white px-3.5 py-2.5 text-sm text-[#183b50] outline-none transition focus:border-[#0e8b8c] focus:ring-2 focus:ring-[#0e8b8c]/15'

export function AdminSpecialties() {
    const [specialties, setSpecialties] = useState<AdminSpecialty[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [isSaving, setIsSaving] = useState(false)
    const [loadError, setLoadError] = useState('')
    const [formError, setFormError] = useState('')
    const [actionError, setActionError] = useState('')
    const [reloadKey, setReloadKey] = useState(0)
    const [search, setSearch] = useState('')
    const [editingId, setEditingId] = useState<number | null>(null)
    const [specialtyToDelete, setSpecialtyToDelete] = useState<AdminSpecialty | null>(null)
    const [isDeleting, setIsDeleting] = useState(false)
    const [isFormOpen, setIsFormOpen] = useState(false)
    const [form, setForm] = useState({libelle: '', description: ''})

    useEffect(() => {
        const controller = new AbortController()
        setIsLoading(true)
        setLoadError('')
        listAdminSpecialties(controller.signal)
            .then(setSpecialties)
            .catch((error: unknown) => {
                if (error instanceof DOMException && error.name === 'AbortError') return
                setLoadError(error instanceof Error ? error.message : 'Impossible de charger les spécialités.')
            })
            .finally(() => {if (!controller.signal.aborted) setIsLoading(false)})
        return () => controller.abort()
    }, [reloadKey])

    const visibleSpecialties = useMemo(() => {
        const needle = search.trim().toLocaleLowerCase('fr')
        return [...specialties].filter((specialty) => !needle || [specialty.libelle, specialty.description].join(' ').toLocaleLowerCase('fr').includes(needle))
            .sort((left, right) => left.libelle.localeCompare(right.libelle, 'fr'))
    }, [specialties, search])

    function resetForm() {
        setForm({libelle: '', description: ''})
        setEditingId(null)
        setFormError('')
        setIsFormOpen(false)
    }

    function startCreate() {
        setForm({libelle: '', description: ''})
        setEditingId(null)
        setFormError('')
        setIsFormOpen(true)
    }

    function startEdit(specialty: AdminSpecialty) {
        setEditingId(specialty.id)
        setForm({libelle: specialty.libelle, description: specialty.description ?? ''})
        setFormError('')
        setIsFormOpen(true)
    }

    async function handleSave(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (isSaving) return
        const input: AdminSpecialtyInput = {
            libelle: form.libelle.trim(),
            description: form.description.trim() || null,
        }
        if (!input.libelle) {
            setFormError('Le nom de la spécialité est obligatoire.')
            return
        }
        setIsSaving(true)
        setFormError('')
        try {
            const saved = editingId === null
                ? await createAdminSpecialty(input)
                : await updateAdminSpecialty(editingId, input)
            setSpecialties((current) => editingId === null
                ? [...current, saved]
                : current.map((item) => item.id === saved.id ? saved : item))
            showSuccessToast(editingId === null ? 'La spécialité a été ajoutée.' : 'La spécialité a été modifiée.')
            resetForm()
        } catch (error) {
            setFormError(error instanceof AdminUserApiError ? error.message : 'Impossible d’enregistrer cette spécialité.')
        } finally {
            setIsSaving(false)
        }
    }

    async function handleDelete() {
        if (!specialtyToDelete || isDeleting) return
        setIsDeleting(true)
        setActionError('')
        try {
            await deleteAdminSpecialty(specialtyToDelete.id)
            setSpecialties((current) => current.filter((item) => item.id !== specialtyToDelete.id))
            if (editingId === specialtyToDelete.id) resetForm()
            setSpecialtyToDelete(null)
            showSuccessToast('La spécialité a été supprimée.')
        } catch (error) {
            setActionError(error instanceof AdminUserApiError ? error.message : 'Impossible de supprimer cette spécialité.')
        } finally {
            setIsDeleting(false)
        }
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                    <Link href="/admin/medecins" className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0e8b8c] hover:underline"><ArrowLeft size={16}/>Retour aux médecins</Link>
                    <h1 className="text-2xl font-bold tracking-tight text-[#183b50]">Gestion des spécialités</h1>
                    <p className="mt-2 text-sm text-[#78909c]">Créez et entretenez le référentiel des spécialités médicales.</p>
                </div>
                <div className="flex items-center gap-3"><span className="rounded-xl border border-[#e7eef0] bg-white px-4 py-3 text-sm text-[#55717e]">{specialties.length} spécialité{specialties.length === 1 ? '' : 's'}</span><button type="button" onClick={startCreate} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0e8b8c] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0a7778]"><Plus size={16}/>Ajouter une spécialité</button></div>
            </div>

            <Dialog open={isFormOpen} onOpenChange={(open) => {if (!open && !isSaving) resetForm()}}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
            <DialogHeader><DialogTitle>{editingId === null ? 'Ajouter' : 'Modifier'} une spécialité</DialogTitle><DialogDescription>La description est facultative. Le nom sera affiché dans les profils et les recherches.</DialogDescription></DialogHeader>
            <section className="w-full">

                <form onSubmit={(event) => void handleSave(event)} className="grid gap-4 md:grid-cols-2">
                    <label className="space-y-1.5"><span className="text-sm font-medium text-[#24445a]">Nom de la spécialité</span><input required maxLength={120} value={form.libelle} onChange={(event) => setForm((current) => ({...current, libelle: event.target.value}))} placeholder="Ex. Cardiologie" className={inputClass}/></label>

                    <label className="space-y-1.5 md:col-span-2"><span className="text-sm font-medium text-[#24445a]">Description</span><textarea rows={3} maxLength={1000} value={form.description} onChange={(event) => setForm((current) => ({...current, description: event.target.value}))} placeholder="Description facultative" className={inputClass}/></label>
                    {formError && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 md:col-span-2">{formError}</p>}
                    <div className="flex flex-wrap gap-2 md:col-span-2"><button type="submit" disabled={isSaving} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0e8b8c] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0a7778] disabled:cursor-wait disabled:opacity-60">{editingId === null ? <Plus size={16}/> : <Pencil size={16}/>}{isSaving ? 'Enregistrement…' : editingId === null ? 'Ajouter la spécialité' : 'Enregistrer les modifications'}</button>{editingId !== null && <button type="button" onClick={resetForm} className="rounded-xl border border-[#dce7e9] px-4 py-2.5 text-sm font-semibold text-[#55717e] hover:bg-[#f7fafa]">Annuler</button>}</div>
                </form>
            </section>
            </DialogContent></Dialog>

            <section className="overflow-hidden rounded-2xl border border-[#e7eef0] bg-white shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                <div className="flex flex-col gap-3 border-b border-[#edf2f2] p-4 sm:flex-row sm:items-center"><h2 className="flex-1 text-base font-semibold text-[#183b50]">Spécialités existantes</h2><label className="relative w-full sm:max-w-xs"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#91a5ac]"/><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Rechercher une spécialité" placeholder="Rechercher…" className={`${inputClass} pl-9`}/></label></div>
                {loadError && <div role="alert" className="m-5 flex items-start gap-3 rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-700"><CircleAlert size={18} className="mt-0.5 shrink-0"/><p className="flex-1">{loadError}</p><button type="button" onClick={() => setReloadKey((key) => key + 1)} className="font-semibold underline">Réessayer</button></div>}
                {actionError && <div role="alert" className="mx-5 mt-4 flex justify-between gap-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{actionError}<button type="button" aria-label="Fermer le message" onClick={() => setActionError('')}><X size={16}/></button></div>}
                {isLoading ? <div className="p-12"><Loader label="Chargement des spécialités…"/></div> : !loadError && visibleSpecialties.length === 0 ? <div className="p-12 text-center"><Stethoscope className="mx-auto mb-3 text-[#a2b2b7]" size={28}/><p className="font-semibold text-[#55717e]">Aucune spécialité trouvée</p><p className="mt-1 text-sm text-[#91a5ac]">Ajoutez une spécialité ou modifiez votre recherche.</p></div> : !loadError && <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm"><thead className="bg-[#f7fafb] text-xs uppercase tracking-wide text-[#8299a1]"><tr><th className="px-5 py-3 font-semibold">Spécialité</th><th className="px-5 py-3 font-semibold">Description</th><th className="px-5 py-3 text-right font-semibold">Actions</th></tr></thead><tbody className="divide-y divide-[#edf2f2]">{visibleSpecialties.map((specialty) => <tr key={specialty.id} className="hover:bg-[#fbfdfd]"><td className="px-5 py-4 font-semibold text-[#24445a]">{specialty.libelle}</td><td className="max-w-md px-5 py-4 text-xs leading-5 text-[#78909c]">{specialty.description || 'Aucune description'}</td><td className="px-5 py-4"><div className="flex justify-end gap-2"><button type="button" onClick={() => startEdit(specialty)} className="inline-flex items-center gap-1.5 rounded-lg border border-[#dce7e9] px-2.5 py-2 text-xs font-semibold text-[#55717e] hover:bg-[#f7fafa]"><Pencil size={14}/>Modifier</button><button type="button" onClick={() => {setSpecialtyToDelete(specialty); setActionError('')}} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-[#b76550] hover:bg-red-50"><Trash2 size={14}/>Supprimer</button></div></td></tr>)}</tbody></table></div>}
            </section>

            <AlertDialog open={specialtyToDelete !== null} onOpenChange={(open) => {if (!open && !isDeleting) setSpecialtyToDelete(null)}}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Supprimer cette spécialité ?</AlertDialogTitle><AlertDialogDescription>{specialtyToDelete ? `« ${specialtyToDelete.libelle} » sera supprimée du référentiel. Cette action peut être bloquée si des médecins l’utilisent.` : ''}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><button type="button" onClick={() => setSpecialtyToDelete(null)} disabled={isDeleting} className="rounded-xl border border-[#dce7e9] px-4 py-2.5 text-sm font-semibold text-[#55717e] disabled:opacity-50">Annuler</button><button type="button" onClick={() => void handleDelete()} disabled={isDeleting} className="rounded-xl bg-[#b76550] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{isDeleting ? 'Suppression…' : 'Supprimer'}</button></AlertDialogFooter></AlertDialogContent></AlertDialog>
        </div>
    )
}
