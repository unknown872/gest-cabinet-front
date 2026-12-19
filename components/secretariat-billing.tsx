'use client'

import {useEffect, useState, type FormEvent} from 'react'
import {
    CreditCard,
    FileDown,
    Pencil,
    Plus,
    Receipt,
    Search,
    Trash2,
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
import type {DoctorConsultation} from '@/lib/consultations'
import {
    addInvoiceLine,
    cancelInvoice,
    createInvoice,
    deleteInvoiceLine,
    formatCurrencyCfa,
    getFactureStatusMeta,
    getInvoicePdfUrl,
    getModePaiementLabel,
    listActesMedicaux,
    listAllInvoices,
    listSecretaryFinishedConsultations,
    recordPayment,
    updateInvoiceLine,
    type ActeMedical,
    type Facture,
    type LigneFacture,
    type LigneFactureInput,
    type ModePaiement,
    type StatutFacture,
} from '@/lib/factures'

type StatusFilter = 'ALL' | StatutFacture

const PAYMENT_MODES: ModePaiement[] = [
    'ESPECES',
    'CARTE_BANCAIRE',
    'CHEQUE',
    'VIREMENT',
    'TIERS_PAYANT',
]

const shortDateFormatter = new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
})

function formatDateFr(iso: string | null | undefined): string {
    if (!iso) return '—'
    const parsed = new Date(iso)
    if (Number.isNaN(parsed.getTime())) return iso
    return shortDateFormatter.format(parsed)
}

function errorMessage(error: unknown): string {
    return error instanceof ApiError
        ? error.message
        : 'Une erreur est survenue. Veuillez réessayer.'
}

export function SecretariatBilling() {
    const [invoices, setInvoices] = useState<Facture[]>([])
    const [finishedConsultations, setFinishedConsultations] = useState<
        DoctorConsultation[]
    >([])
    const [actesMedicaux, setActesMedicaux] = useState<ActeMedical[]>([])

    const [isLoading, setIsLoading] = useState(true)
    const [loadError, setLoadError] = useState('')
    const [actionError, setActionError] = useState('')
    const [statusMessage, setStatusMessage] = useState('')

    const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')
    const [searchQuery, setSearchQuery] = useState('')

    // Modale création d'une facture
    const [createOpen, setCreateOpen] = useState(false)
    const [selectedConsultationId, setSelectedConsultationId] = useState('')
    const [selectedActeOnCreate, setSelectedActeOnCreate] = useState('')
    const [createDesignation, setCreateDesignation] = useState('')
    const [createQuantite, setCreateQuantite] = useState('1')
    const [createPrix, setCreatePrix] = useState('')
    const [createError, setCreateError] = useState('')
    const [isCreating, setIsCreating] = useState(false)

    // Modale détail + gestion des lignes
    const [detailInvoice, setDetailInvoice] = useState<Facture | null>(null)
    const [editingLine, setEditingLine] = useState<LigneFacture | null>(null)
    const [lineActeId, setLineActeId] = useState('')
    const [lineDesignation, setLineDesignation] = useState('')
    const [lineQuantite, setLineQuantite] = useState('1')
    const [linePrix, setLinePrix] = useState('')
    const [lineError, setLineError] = useState('')
    const [isSavingLine, setIsSavingLine] = useState(false)

    // Modale enregistrement d'un règlement
    const [paymentTarget, setPaymentTarget] = useState<Facture | null>(null)
    const [paymentAmount, setPaymentAmount] = useState('')
    const [paymentMode, setPaymentMode] = useState<ModePaiement>('ESPECES')
    const [paymentReference, setPaymentReference] = useState('')
    const [paymentError, setPaymentError] = useState('')
    const [isRecordingPayment, setIsRecordingPayment] = useState(false)

    // Modale confirmation d'annulation
    const [toCancel, setToCancel] = useState<Facture | null>(null)
    const [cancelError, setCancelError] = useState('')
    const [isCancelling, setIsCancelling] = useState(false)

    async function loadAllData() {
        setIsLoading(true)
        setLoadError('')
        try {
            const [loadedInvoices, loadedConsultations, loadedActes] = await Promise.all([
                listAllInvoices(),
                listSecretaryFinishedConsultations(),
                listActesMedicaux(),
            ])
            setInvoices(loadedInvoices.filter((item) => item != null))
            setFinishedConsultations(loadedConsultations.filter((item) => item != null))
            setActesMedicaux(loadedActes.filter((item) => item != null))
        } catch (error) {
            setLoadError(errorMessage(error))
        } finally {
            setIsLoading(false)
        }
    }

    useEffect(() => {
        void loadAllData()
    }, [])

    // Consultations terminées qui n'ont pas encore de facture active (non annulée)
    const invoicedConsultationIds = new Set(
        invoices.filter((f) => f.statut !== 'ANNULEE').map((f) => f.consultationId),
    )
    const billableConsultations = finishedConsultations.filter(
        (c) => !invoicedConsultationIds.has(c.id),
    )

    function openCreateModal() {
        setSelectedConsultationId(
            billableConsultations[0] ? String(billableConsultations[0].id) : '',
        )
        setSelectedActeOnCreate('')
        setCreateDesignation('')
        setCreateQuantite('1')
        setCreatePrix('')
        setCreateError('')
        setCreateOpen(true)
    }

    function handleActeSelectOnCreate(acteIdStr: string) {
        setSelectedActeOnCreate(acteIdStr)
        const acte = actesMedicaux.find((a) => String(a.id) === acteIdStr)
        if (acte) {
            setCreateDesignation(acte.libelle)
            setCreatePrix(String(acte.tarifBase))
        }
    }

    async function handleCreateInvoice(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        const consultId = Number(selectedConsultationId)
        if (!Number.isInteger(consultId) || consultId <= 0) {
            setCreateError('Veuillez sélectionner une consultation terminée.')
            return
        }

        const lignes: LigneFactureInput[] = []
        if (selectedActeOnCreate || createDesignation.trim()) {
            const qte = Number(createQuantite)
            if (!Number.isInteger(qte) || qte < 1) {
                setCreateError('La quantité doit être au moins égale à 1.')
                return
            }
            const prix = createPrix.trim() ? Number(createPrix) : undefined
            if (prix !== undefined && (!Number.isFinite(prix) || prix < 0)) {
                setCreateError('Le prix unitaire doit être positif ou nul.')
                return
            }
            lignes.push({
                ...(selectedActeOnCreate
                    ? {acteMedicalId: Number(selectedActeOnCreate)}
                    : {}),
                ...(createDesignation.trim()
                    ? {designation: createDesignation.trim()}
                    : {}),
                quantite: qte,
                ...(prix !== undefined ? {prixUnitaire: prix} : {}),
            })
        }

        setIsCreating(true)
        setCreateError('')
        setActionError('')
        setStatusMessage('')
        try {
            const created = await createInvoice({
                consultationId: consultId,
                ...(lignes.length > 0 ? {lignes} : {}),
            })
            setInvoices((current) => [created, ...current])
            setCreateOpen(false)
            setStatusMessage(
                `La facture ${created.numeroFacture} a été générée avec succès.`,
            )
        } catch (error) {
            setCreateError(errorMessage(error))
        } finally {
            setIsCreating(false)
        }
    }

    function openDetailModal(facture: Facture) {
        setDetailInvoice(facture)
        resetLineForm()
    }

    function resetLineForm() {
        setEditingLine(null)
        setLineActeId('')
        setLineDesignation('')
        setLineQuantite('1')
        setLinePrix('')
        setLineError('')
    }

    function startEditLine(ligne: LigneFacture) {
        setEditingLine(ligne)
        setLineActeId(ligne.acteMedicalId != null ? String(ligne.acteMedicalId) : '')
        setLineDesignation(ligne.designation)
        setLineQuantite(String(ligne.quantite))
        setLinePrix(String(ligne.prixUnitaire))
        setLineError('')
    }

    function handleActeSelectInLine(acteIdStr: string) {
        setLineActeId(acteIdStr)
        const acte = actesMedicaux.find((a) => String(a.id) === acteIdStr)
        if (acte) {
            setLineDesignation(acte.libelle)
            setLinePrix(String(acte.tarifBase))
        }
    }

    async function handleSaveLine(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (!detailInvoice) return

        const qte = Number(lineQuantite)
        if (!Number.isInteger(qte) || qte < 1) {
            setLineError('La quantité doit être au moins égale à 1.')
            return
        }
        if (!lineActeId && !lineDesignation.trim()) {
            setLineError('Sélectionnez un acte médical ou saisissez une désignation.')
            return
        }
        const prix = linePrix.trim() ? Number(linePrix) : undefined
        if (prix !== undefined && (!Number.isFinite(prix) || prix < 0)) {
            setLineError('Le prix unitaire doit être positif ou nul.')
            return
        }

        const payload: LigneFactureInput = {
            ...(lineActeId ? {acteMedicalId: Number(lineActeId)} : {}),
            ...(lineDesignation.trim() ? {designation: lineDesignation.trim()} : {}),
            quantite: qte,
            ...(prix !== undefined ? {prixUnitaire: prix} : {}),
        }

        setIsSavingLine(true)
        setLineError('')
        try {
            const updated = editingLine
                ? await updateInvoiceLine(detailInvoice.id, editingLine.id, payload)
                : await addInvoiceLine(detailInvoice.id, payload)

            setInvoices((current) =>
                current.map((item) => (item.id === updated.id ? updated : item)),
            )
            setDetailInvoice(updated)
            resetLineForm()
        } catch (error) {
            setLineError(errorMessage(error))
        } finally {
            setIsSavingLine(false)
        }
    }

    async function handleDeleteLine(ligneId: number) {
        if (!detailInvoice) return
        setLineError('')
        try {
            const updated = await deleteInvoiceLine(detailInvoice.id, ligneId)
            setInvoices((current) =>
                current.map((item) => (item.id === updated.id ? updated : item)),
            )
            setDetailInvoice(updated)
            if (editingLine?.id === ligneId) resetLineForm()
        } catch (error) {
            setLineError(errorMessage(error))
        }
    }

    function openPaymentModal(facture: Facture) {
        setPaymentTarget(facture)
        setPaymentAmount(String(facture.resteAPayer))
        setPaymentMode('ESPECES')
        setPaymentReference('')
        setPaymentError('')
    }

    async function handleRecordPayment(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (!paymentTarget) return

        const montant = Number(paymentAmount)
        if (!Number.isFinite(montant) || montant <= 0) {
            setPaymentError('Le montant du règlement doit être strictement positif.')
            return
        }

        setIsRecordingPayment(true)
        setPaymentError('')
        setActionError('')
        setStatusMessage('')
        try {
            await recordPayment(paymentTarget.id, {
                montant,
                modePaiement: paymentMode,
                ...(paymentReference.trim()
                    ? {reference: paymentReference.trim()}
                    : {}),
            })
            // Rechargement des factures pour récupérer les nouveaux montants et statut à jour
            const refreshed = await listAllInvoices()
            setInvoices(refreshed.filter((item) => item != null))
            setPaymentTarget(null)
            setStatusMessage(
                `Règlement de ${formatCurrencyCfa(montant)} enregistré pour ${paymentTarget.numeroFacture}.`,
            )
        } catch (error) {
            setPaymentError(errorMessage(error))
        } finally {
            setIsRecordingPayment(false)
        }
    }

    async function handleConfirmCancel() {
        if (!toCancel) return
        setIsCancelling(true)
        setCancelError('')
        try {
            const cancelled = await cancelInvoice(toCancel.id)
            setInvoices((current) =>
                current.map((item) => (item.id === cancelled.id ? cancelled : item)),
            )
            setToCancel(null)
            setStatusMessage(`La facture ${cancelled.numeroFacture} a été annulée.`)
        } catch (error) {
            setCancelError(errorMessage(error))
        } finally {
            setIsCancelling(false)
        }
    }

    const query = searchQuery.trim().toLowerCase()
    const filteredInvoices = invoices
        .filter((facture) =>
            statusFilter === 'ALL' ? true : facture.statut === statusFilter,
        )
        .filter((facture) => {
            if (!query) return true
            const haystack = [
                facture.numeroFacture,
                facture.patientPrenom,
                facture.patientNom,
                facture.numeroDossier ?? '',
            ]
                .join(' ')
                .toLowerCase()
            return haystack.includes(query)
        })
        .sort((a, b) => b.dateEmission.localeCompare(a.dateEmission))

    const filterTabs: {key: StatusFilter; label: string; count: number}[] = [
        {key: 'ALL', label: 'Toutes', count: invoices.length},
        {
            key: 'NON_PAYEE',
            label: 'Non payées',
            count: invoices.filter((f) => f.statut === 'NON_PAYEE').length,
        },
        {
            key: 'PARTIELLEMENT_PAYEE',
            label: 'Partielles',
            count: invoices.filter((f) => f.statut === 'PARTIELLEMENT_PAYEE').length,
        },
        {
            key: 'PAYEE',
            label: 'Payées',
            count: invoices.filter((f) => f.statut === 'PAYEE').length,
        },
        {
            key: 'ANNULEE',
            label: 'Annulées',
            count: invoices.filter((f) => f.statut === 'ANNULEE').length,
        },
    ]

    return (
        <div className="space-y-6">
            {/* En-tête affiché immédiatement */}
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-[#183b50]">
                        Facturation
                    </h1>
                    <p className="mt-1.5 text-sm text-[#78909c]">
                        Générez les factures des consultations terminées, ajustez les actes et
                        encaissez les règlements.
                    </p>
                </div>

                <Button disabled={isLoading} onClick={openCreateModal}>
                    <Plus size={15} aria-hidden="true" /> Générer une facture
                </Button>
            </div>

            {isLoading ? (
                <div
                    className="space-y-4"
                    aria-busy="true"
                    aria-label="Chargement de la facturation"
                >
                    <Skeleton className="h-10 max-w-md" />
                    <Skeleton className="h-80" />
                </div>
            ) : loadError ? (
                <Alert>
                    <p>{loadError}</p>
                    <Button variant="outline" className="mt-3" onClick={() => void loadAllData()}>
                        Réessayer
                    </Button>
                </Alert>
            ) : (
                <>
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

                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="relative w-full max-w-sm">
                            <Search
                                size={16}
                                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#90a3ae]"
                                aria-hidden="true"
                            />
                            <Input
                                type="search"
                                value={searchQuery}
                                onChange={(event) => setSearchQuery(event.target.value)}
                                placeholder="Rechercher par n° facture, patient ou dossier…"
                                className="pl-10"
                            />
                        </div>
                    </div>

                    <div className="flex flex-wrap gap-6 border-b border-[#e7eef0]">
                        {filterTabs.map((tab) => (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => setStatusFilter(tab.key)}
                                className={`pb-3 text-xs font-semibold transition-colors ${
                                    statusFilter === tab.key
                                        ? 'border-b-2 border-[#0e8b8c] text-[#0e8b8c]'
                                        : 'text-[#78909c] hover:text-[#183b50]'
                                }`}
                            >
                                {tab.label} ({tab.count})
                            </button>
                        ))}
                    </div>

                    {filteredInvoices.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-[#d9e4e7] bg-white p-10 text-center">
                            <Receipt
                                className="mx-auto text-[#8299a1]"
                                size={32}
                                aria-hidden="true"
                            />
                            <p className="mt-3 text-base font-bold text-[#183b50]">
                                Aucune facture dans cette catégorie
                            </p>
                            <p className="mt-1 text-sm text-[#78909c]">
                                Cliquez sur « + Générer une facture » pour facturer une
                                consultation terminée.
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto rounded-2xl border border-[#e7eef0] bg-white shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                            <table className="w-full min-w-[780px] border-collapse text-left">
                                <thead>
                                    <tr className="border-b border-[#edf2f4] bg-[#f8fbfc] text-[11px] font-bold uppercase tracking-wider text-[#6e8794]">
                                        <th className="px-5 py-3.5">N° Facture</th>
                                        <th className="px-4 py-3.5">Patient</th>
                                        <th className="px-4 py-3.5">Émission</th>
                                        <th className="px-4 py-3.5">Total</th>
                                        <th className="px-4 py-3.5">Reste à payer</th>
                                        <th className="px-4 py-3.5">Statut</th>
                                        <th className="px-5 py-3.5 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#edf2f4] text-sm">
                                    {filteredInvoices.map((facture) => {
                                        const badge = getFactureStatusMeta(facture.statut)
                                        const canPay =
                                            facture.statut === 'NON_PAYEE' ||
                                            facture.statut === 'PARTIELLEMENT_PAYEE'
                                        const canCancel =
                                            facture.statut === 'NON_PAYEE' &&
                                            facture.montantRegle === 0

                                        return (
                                            <tr
                                                key={facture.id}
                                                className="transition-colors hover:bg-[#fcfdfe]"
                                            >
                                                <td className="px-5 py-4 font-bold text-[#183b50]">
                                                    {facture.numeroFacture}
                                                </td>
                                                <td className="px-4 py-4">
                                                    <p className="font-bold text-[#183b50]">
                                                        {facture.patientPrenom}{' '}
                                                        {facture.patientNom}
                                                    </p>
                                                    {facture.numeroDossier && (
                                                        <p className="text-xs text-[#78909c]">
                                                            #{facture.numeroDossier}
                                                        </p>
                                                    )}
                                                </td>
                                                <td className="px-4 py-4 text-[#5f7a86]">
                                                    {formatDateFr(facture.dateEmission)}
                                                </td>
                                                <td className="px-4 py-4 font-semibold text-[#183b50]">
                                                    {formatCurrencyCfa(facture.montantTotal)}
                                                </td>
                                                <td className="px-4 py-4 font-bold text-[#0e8b8c]">
                                                    {formatCurrencyCfa(facture.resteAPayer)}
                                                </td>
                                                <td className="px-4 py-4">
                                                    <span
                                                        className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${badge.className}`}
                                                    >
                                                        {badge.label}
                                                    </span>
                                                </td>
                                                <td className="px-5 py-4 text-right">
                                                    <div className="inline-flex items-center gap-2">
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={() =>
                                                                openDetailModal(facture)
                                                            }
                                                        >
                                                            Détails
                                                        </Button>
                                                        {canPay && (
                                                            <Button
                                                                size="sm"
                                                                onClick={() =>
                                                                    openPaymentModal(facture)
                                                                }
                                                            >
                                                                <CreditCard
                                                                    size={13}
                                                                    aria-hidden="true"
                                                                />
                                                                Encaisser
                                                            </Button>
                                                        )}
                                                        <a
                                                            href={getInvoicePdfUrl(facture.id)}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            aria-label={`Télécharger le PDF de ${facture.numeroFacture}`}
                                                            className="rounded-lg border border-[#cbe4e2] bg-[#f4fbfa] p-1.5 text-[#0e8b8c] transition hover:bg-[#e4f6f4]"
                                                        >
                                                            <FileDown size={14} />
                                                        </a>
                                                        {canCancel && (
                                                            <button
                                                                type="button"
                                                                aria-label={`Annuler ${facture.numeroFacture}`}
                                                                onClick={() => {
                                                                    setCancelError('')
                                                                    setToCancel(facture)
                                                                }}
                                                                className="rounded-lg border border-[#f3d1d1] p-1.5 text-[#dc2626] transition hover:bg-red-50"
                                                            >
                                                                <XCircle size={14} />
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        )
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </>
            )}

            {/* Modale Générer une facture */}
            <Dialog
                open={createOpen}
                onOpenChange={(open) => !isCreating && setCreateOpen(open)}
            >
                <DialogContent className="max-w-lg">
                    <form onSubmit={handleCreateInvoice} noValidate>
                        <DialogHeader>
                            <DialogTitle>Générer une facture</DialogTitle>
                            <DialogDescription>
                                Sélectionnez une consultation terminée et ajoutez éventuellement un
                                acte médical complémentaire.
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-4">
                            <div className="space-y-1.5">
                                <Label htmlFor="bill-consult">Consultation terminée *</Label>
                                {billableConsultations.length > 0 ? (
                                    <NativeSelect
                                        id="bill-consult"
                                        value={selectedConsultationId}
                                        onChange={(event) =>
                                            setSelectedConsultationId(event.target.value)
                                        }
                                    >
                                        {billableConsultations.map((c) => (
                                            <option key={c.id} value={c.id}>
                                                #{c.id} — {c.prenomPatient} {c.nomPatient} (
                                                {formatDateFr(c.dateHeure)})
                                            </option>
                                        ))}
                                    </NativeSelect>
                                ) : (
                                    <p className="rounded-lg border border-dashed border-[#d9e4e7] bg-[#f8fbfc] p-3 text-xs text-[#78909c]">
                                        Aucune consultation terminée en attente de facturation.
                                    </p>
                                )}
                            </div>

                            {actesMedicaux.length > 0 && (
                                <div className="space-y-1.5">
                                    <Label htmlFor="bill-acte">
                                        Acte médical du référentiel (optionnel)
                                    </Label>
                                    <NativeSelect
                                        id="bill-acte"
                                        value={selectedActeOnCreate}
                                        onChange={(event) =>
                                            handleActeSelectOnCreate(event.target.value)
                                        }
                                    >
                                        <option value="">
                                            Tarif de base consultation uniquement
                                        </option>
                                        {actesMedicaux.map((acte) => (
                                            <option key={acte.id} value={acte.id}>
                                                {acte.libelle} ({formatCurrencyCfa(acte.tarifBase)})
                                            </option>
                                        ))}
                                    </NativeSelect>
                                </div>
                            )}

                            <div className="grid grid-cols-3 gap-3">
                                <div className="col-span-2 space-y-1.5">
                                    <Label htmlFor="bill-desig">Désignation (optionnel)</Label>
                                    <Input
                                        id="bill-desig"
                                        type="text"
                                        value={createDesignation}
                                        onChange={(event) =>
                                            setCreateDesignation(event.target.value)
                                        }
                                        placeholder="Ex : Échographie"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="bill-qte">Qté</Label>
                                    <Input
                                        id="bill-qte"
                                        type="number"
                                        min="1"
                                        value={createQuantite}
                                        onChange={(event) =>
                                            setCreateQuantite(event.target.value)
                                        }
                                    />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="bill-prix">Prix unitaire FCFA (optionnel)</Label>
                                <Input
                                    id="bill-prix"
                                    type="number"
                                    min="0"
                                    value={createPrix}
                                    onChange={(event) => setCreatePrix(event.target.value)}
                                    placeholder="Pré-rempli si acte sélectionné"
                                />
                            </div>

                            {createError && <Alert>{createError}</Alert>}
                        </div>

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                disabled={isCreating}
                                onClick={() => setCreateOpen(false)}
                            >
                                Annuler
                            </Button>
                            <Button
                                type="submit"
                                disabled={isCreating || billableConsultations.length === 0}
                            >
                                {isCreating ? 'Génération…' : 'Générer la facture'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Modale Détails & Lignes d'une facture */}
            <Dialog
                open={detailInvoice !== null}
                onOpenChange={(open) => !open && setDetailInvoice(null)}
            >
                <DialogContent className="max-w-2xl">
                    {detailInvoice && (
                        <>
                            <DialogHeader>
                                <DialogTitle>
                                    Facture {detailInvoice.numeroFacture} —{' '}
                                    {detailInvoice.patientPrenom} {detailInvoice.patientNom}
                                </DialogTitle>
                                <DialogDescription>
                                    Émise le {formatDateFr(detailInvoice.dateEmission)} • Statut :{' '}
                                    {getFactureStatusMeta(detailInvoice.statut).label}
                                </DialogDescription>
                            </DialogHeader>

                            <div className="space-y-4">
                                <div className="overflow-x-auto rounded-xl border border-[#edf2f4]">
                                    <table className="w-full border-collapse text-left text-xs">
                                        <thead>
                                            <tr className="border-b border-[#edf2f4] bg-[#f8fbfc] font-bold text-[#5f7a86]">
                                                <th className="px-3 py-2.5">Prestation</th>
                                                <th className="px-3 py-2.5">Qté</th>
                                                <th className="px-3 py-2.5">Prix unit.</th>
                                                <th className="px-3 py-2.5">Total</th>
                                                {detailInvoice.statut === 'NON_PAYEE' && (
                                                    <th className="px-3 py-2.5 text-right">
                                                        Actions
                                                    </th>
                                                )}
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#edf2f4]">
                                            {detailInvoice.lignes.map((ligne) => (
                                                <tr key={ligne.id}>
                                                    <td className="px-3 py-2.5 font-semibold text-[#183b50]">
                                                        {ligne.designation}
                                                    </td>
                                                    <td className="px-3 py-2.5 text-[#5f7a86]">
                                                        {ligne.quantite}
                                                    </td>
                                                    <td className="px-3 py-2.5 text-[#5f7a86]">
                                                        {formatCurrencyCfa(ligne.prixUnitaire)}
                                                    </td>
                                                    <td className="px-3 py-2.5 font-bold text-[#183b50]">
                                                        {formatCurrencyCfa(ligne.totalLigne)}
                                                    </td>
                                                    {detailInvoice.statut === 'NON_PAYEE' && (
                                                        <td className="px-3 py-2.5 text-right">
                                                            <div className="inline-flex gap-1">
                                                                <button
                                                                    type="button"
                                                                    aria-label={`Modifier ${ligne.designation}`}
                                                                    onClick={() =>
                                                                        startEditLine(ligne)
                                                                    }
                                                                    className="rounded p-1 text-[#5f7a86] hover:bg-[#f4fbfa] hover:text-[#0e8b8c]"
                                                                >
                                                                    <Pencil size={13} />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    aria-label={`Supprimer ${ligne.designation}`}
                                                                    onClick={() =>
                                                                        void handleDeleteLine(
                                                                            ligne.id,
                                                                        )
                                                                    }
                                                                    className="rounded p-1 text-[#78909c] hover:bg-red-50 hover:text-red-600"
                                                                >
                                                                    <Trash2 size={13} />
                                                                </button>
                                                            </div>
                                                        </td>
                                                    )}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>

                                {detailInvoice.statut === 'NON_PAYEE' && (
                                    <form
                                        onSubmit={handleSaveLine}
                                        className="space-y-3 rounded-xl border border-[#e7eef0] bg-[#f8fbfc] p-3.5"
                                    >
                                        <p className="text-xs font-bold text-[#183b50]">
                                            {editingLine
                                                ? `Modifier la ligne : ${editingLine.designation}`
                                                : 'Ajouter une ligne de prestation'}
                                        </p>
                                        <div className="grid gap-2 sm:grid-cols-4">
                                            {actesMedicaux.length > 0 && (
                                                <NativeSelect
                                                    aria-label="Acte médical"
                                                    value={lineActeId}
                                                    onChange={(event) =>
                                                        handleActeSelectInLine(event.target.value)
                                                    }
                                                    className="h-9 text-xs"
                                                >
                                                    <option value="">Acte libre…</option>
                                                    {actesMedicaux.map((acte) => (
                                                        <option key={acte.id} value={acte.id}>
                                                            {acte.libelle}
                                                        </option>
                                                    ))}
                                                </NativeSelect>
                                            )}
                                            <Input
                                                type="text"
                                                value={lineDesignation}
                                                onChange={(event) =>
                                                    setLineDesignation(event.target.value)
                                                }
                                                placeholder="Désignation"
                                                className="h-9 text-xs"
                                            />
                                            <Input
                                                type="number"
                                                min="1"
                                                value={lineQuantite}
                                                onChange={(event) =>
                                                    setLineQuantite(event.target.value)
                                                }
                                                placeholder="Qté"
                                                className="h-9 text-xs"
                                            />
                                            <Input
                                                type="number"
                                                min="0"
                                                value={linePrix}
                                                onChange={(event) =>
                                                    setLinePrix(event.target.value)
                                                }
                                                placeholder="Prix FCFA"
                                                className="h-9 text-xs"
                                            />
                                        </div>
                                        {lineError && <Alert>{lineError}</Alert>}
                                        <div className="flex justify-end gap-2">
                                            {editingLine && (
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={resetLineForm}
                                                >
                                                    Annuler édition
                                                </Button>
                                            )}
                                            <Button
                                                type="submit"
                                                size="sm"
                                                disabled={isSavingLine}
                                            >
                                                {isSavingLine
                                                    ? 'Enregistrement…'
                                                    : editingLine
                                                      ? 'Mettre à jour'
                                                      : 'Ajouter la ligne'}
                                            </Button>
                                        </div>
                                    </form>
                                )}

                                {detailInvoice.reglements.length > 0 && (
                                    <div>
                                        <p className="mb-1.5 text-xs font-bold text-[#183b50]">
                                            Règlements enregistrés
                                        </p>
                                        <ul className="space-y-1 text-xs text-[#5f7a86]">
                                            {detailInvoice.reglements.map((r) => (
                                                <li key={r.id}>
                                                    • {formatDateFr(r.dateReglement)} —{' '}
                                                    <strong className="text-[#15803d]">
                                                        {formatCurrencyCfa(r.montant)}
                                                    </strong>{' '}
                                                    ({getModePaiementLabel(r.modePaiement)})
                                                    {r.reference ? ` • Réf: ${r.reference}` : ''}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                            </div>

                            <DialogFooter>
                                <Button
                                    variant="outline"
                                    onClick={() => setDetailInvoice(null)}
                                >
                                    Fermer
                                </Button>
                                <a
                                    href={getInvoicePdfUrl(detailInvoice.id)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0e8b8c] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#0b7778]"
                                >
                                    <FileDown size={14} aria-hidden="true" /> PDF
                                </a>
                            </DialogFooter>
                        </>
                    )}
                </DialogContent>
            </Dialog>

            {/* Modale Enregistrer un règlement */}
            <Dialog
                open={paymentTarget !== null}
                onOpenChange={(open) =>
                    !open && !isRecordingPayment && setPaymentTarget(null)
                }
            >
                <DialogContent>
                    {paymentTarget && (
                        <form onSubmit={handleRecordPayment} noValidate>
                            <DialogHeader>
                                <DialogTitle>
                                    Encaisser — {paymentTarget.numeroFacture}
                                </DialogTitle>
                                <DialogDescription>
                                    Patient : {paymentTarget.patientPrenom}{' '}
                                    {paymentTarget.patientNom} • Reste à payer :{' '}
                                    {formatCurrencyCfa(paymentTarget.resteAPayer)}
                                </DialogDescription>
                            </DialogHeader>

                            <div className="space-y-4">
                                <div className="space-y-1.5">
                                    <Label htmlFor="pay-amount">Montant (FCFA) *</Label>
                                    <Input
                                        id="pay-amount"
                                        type="number"
                                        min="1"
                                        step="1"
                                        value={paymentAmount}
                                        onChange={(event) =>
                                            setPaymentAmount(event.target.value)
                                        }
                                        required
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="pay-mode">Mode de paiement *</Label>
                                    <NativeSelect
                                        id="pay-mode"
                                        value={paymentMode}
                                        onChange={(event) =>
                                            setPaymentMode(event.target.value as ModePaiement)
                                        }
                                    >
                                        {PAYMENT_MODES.map((mode) => (
                                            <option key={mode} value={mode}>
                                                {getModePaiementLabel(mode)}
                                            </option>
                                        ))}
                                    </NativeSelect>
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="pay-ref">Référence (optionnel)</Label>
                                    <Input
                                        id="pay-ref"
                                        type="text"
                                        value={paymentReference}
                                        onChange={(event) =>
                                            setPaymentReference(event.target.value)
                                        }
                                        placeholder="Ex : N° chèque, transaction Wave/OM..."
                                    />
                                </div>

                                {paymentError && <Alert>{paymentError}</Alert>}
                            </div>

                            <DialogFooter>
                                <Button
                                    type="button"
                                    variant="outline"
                                    disabled={isRecordingPayment}
                                    onClick={() => setPaymentTarget(null)}
                                >
                                    Annuler
                                </Button>
                                <Button type="submit" disabled={isRecordingPayment}>
                                    {isRecordingPayment
                                        ? 'Enregistrement…'
                                        : 'Enregistrer le règlement'}
                                </Button>
                            </DialogFooter>
                        </form>
                    )}
                </DialogContent>
            </Dialog>

            {/* Confirmation d'annulation */}
            <AlertDialog
                open={toCancel !== null}
                onOpenChange={(open) => !open && !isCancelling && setToCancel(null)}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Annuler cette facture ?</AlertDialogTitle>
                        <AlertDialogDescription>
                            {toCancel
                                ? `La facture ${toCancel.numeroFacture} pour ${toCancel.patientPrenom} ${toCancel.patientNom} sera annulée définitivement.`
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
