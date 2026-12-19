'use client'

import {useEffect, useState} from 'react'
import {
    CheckCircle2,
    CreditCard,
    FileDown,
    Receipt,
    Wallet,
} from 'lucide-react'

import {Alert} from '@/components/ui/alert'
import {Button} from '@/components/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import {Skeleton} from '@/components/ui/skeleton'
import {ApiError} from '@/lib/availability'
import {
    formatCurrencyCfa,
    getFactureStatusMeta,
    getInvoicePdfUrl,
    getModePaiementLabel,
    listMyInvoices,
    listMyPayments,
    type Facture,
    type Reglement,
    type StatutFacture,
} from '@/lib/factures'

type ActiveTab = 'invoices' | 'payments'
type StatusFilter = 'ALL' | StatutFacture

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

export function PatientInvoices() {
    const [invoices, setInvoices] = useState<Facture[]>([])
    const [payments, setPayments] = useState<Reglement[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [loadError, setLoadError] = useState('')

    const [activeTab, setActiveTab] = useState<ActiveTab>('invoices')
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')
    const [selectedInvoice, setSelectedInvoice] = useState<Facture | null>(null)

    async function loadData() {
        setIsLoading(true)
        setLoadError('')
        try {
            const [loadedInvoices, loadedPayments] = await Promise.all([
                listMyInvoices(),
                listMyPayments(),
            ])
            setInvoices(loadedInvoices.filter((item) => item != null))
            setPayments(loadedPayments.filter((item) => item != null))
        } catch (error) {
            setLoadError(errorMessage(error))
        } finally {
            setIsLoading(false)
        }
    }

    useEffect(() => {
        void loadData()
    }, [])

    const activeInvoices = invoices.filter((item) => item.statut !== 'ANNULEE')
    const totalResteAPayer = activeInvoices.reduce(
        (sum, item) => sum + (item.resteAPayer ?? 0),
        0,
    )
    const totalRegle = activeInvoices.reduce(
        (sum, item) => sum + (item.montantRegle ?? 0),
        0,
    )

    const filteredInvoices = invoices
        .filter((item) => (statusFilter === 'ALL' ? true : item.statut === statusFilter))
        .sort((a, b) => b.dateEmission.localeCompare(a.dateEmission))

    const sortedPayments = [...payments].sort((a, b) =>
        b.dateReglement.localeCompare(a.dateReglement),
    )

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#183b50]">Mes factures</h1>
                <p className="mt-1.5 text-sm text-[#78909c]">
                    Consultez vos factures médicales, téléchargez vos justificatifs PDF et suivez
                    vos règlements.
                </p>
            </div>

            {isLoading ? (
                <div className="space-y-5" aria-busy="true" aria-label="Chargement des factures">
                    <div className="grid gap-4 sm:grid-cols-3">
                        <Skeleton className="h-24" />
                        <Skeleton className="h-24" />
                        <Skeleton className="h-24" />
                    </div>
                    <Skeleton className="h-72" />
                </div>
            ) : loadError ? (
                <Alert>
                    <p>{loadError}</p>
                    <Button variant="outline" className="mt-3" onClick={() => void loadData()}>
                        Réessayer
                    </Button>
                </Alert>
            ) : (
                <>
                    {/* 3 cartes KPI */}
                    <div className="grid gap-4 sm:grid-cols-3">
                        <div className="flex items-center gap-4 rounded-2xl border border-[#e7eef0] bg-white p-5 shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#fff1e8] text-[#e9864c]">
                                <Wallet size={21} aria-hidden="true" />
                            </div>
                            <div>
                                <p className="text-xs font-medium text-[#78909c]">Reste à payer</p>
                                <p className="mt-1 text-xl font-extrabold text-[#183b50]">
                                    {formatCurrencyCfa(totalResteAPayer)}
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-4 rounded-2xl border border-[#e7eef0] bg-white p-5 shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#dcfce7] text-[#15803d]">
                                <CheckCircle2 size={21} aria-hidden="true" />
                            </div>
                            <div>
                                <p className="text-xs font-medium text-[#78909c]">Total réglé</p>
                                <p className="mt-1 text-xl font-extrabold text-[#183b50]">
                                    {formatCurrencyCfa(totalRegle)}
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-4 rounded-2xl border border-[#e7eef0] bg-white p-5 shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#e4f6f4] text-[#0e8b8c]">
                                <Receipt size={21} aria-hidden="true" />
                            </div>
                            <div>
                                <p className="text-xs font-medium text-[#78909c]">Factures</p>
                                <p className="mt-1 text-xl font-extrabold text-[#183b50]">
                                    {invoices.length}
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Onglets Factures / Règlements */}
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e7eef0]">
                        <div className="flex gap-6">
                            <button
                                type="button"
                                onClick={() => setActiveTab('invoices')}
                                className={`pb-3 text-xs font-semibold transition-colors ${
                                    activeTab === 'invoices'
                                        ? 'border-b-2 border-[#0e8b8c] text-[#0e8b8c]'
                                        : 'text-[#78909c] hover:text-[#183b50]'
                                }`}
                            >
                                Mes factures ({invoices.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveTab('payments')}
                                className={`pb-3 text-xs font-semibold transition-colors ${
                                    activeTab === 'payments'
                                        ? 'border-b-2 border-[#0e8b8c] text-[#0e8b8c]'
                                        : 'text-[#78909c] hover:text-[#183b50]'
                                }`}
                            >
                                Historique des règlements ({payments.length})
                            </button>
                        </div>

                        {activeTab === 'invoices' && (
                            <div className="flex flex-wrap gap-1.5 pb-2">
                                {(
                                    [
                                        ['ALL', 'Toutes'],
                                        ['NON_PAYEE', 'Non payées'],
                                        ['PARTIELLEMENT_PAYEE', 'Partielles'],
                                        ['PAYEE', 'Payées'],
                                    ] as const
                                ).map(([key, label]) => (
                                    <button
                                        key={key}
                                        type="button"
                                        onClick={() => setStatusFilter(key)}
                                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                                            statusFilter === key
                                                ? 'bg-[#e4f6f4] text-[#0e8b8c]'
                                                : 'text-[#78909c] hover:bg-[#f8fbfc] hover:text-[#183b50]'
                                        }`}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {activeTab === 'invoices' ? (
                        filteredInvoices.length === 0 ? (
                            <div className="rounded-2xl border border-dashed border-[#d9e4e7] bg-white p-10 text-center">
                                <Receipt
                                    className="mx-auto text-[#8299a1]"
                                    size={32}
                                    aria-hidden="true"
                                />
                                <p className="mt-3 text-base font-bold text-[#183b50]">
                                    Aucune facture trouvée
                                </p>
                                <p className="mt-1 text-sm text-[#78909c]">
                                    Vos factures générées par le secrétariat apparaîtront ici.
                                </p>
                            </div>
                        ) : (
                            <div className="overflow-x-auto rounded-2xl border border-[#e7eef0] bg-white shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                                <table className="w-full min-w-[700px] border-collapse text-left">
                                    <thead>
                                        <tr className="border-b border-[#edf2f4] bg-[#f8fbfc] text-[11px] font-bold uppercase tracking-wider text-[#6e8794]">
                                            <th className="px-6 py-3.5">N° Facture</th>
                                            <th className="px-4 py-3.5">Date</th>
                                            <th className="px-4 py-3.5">Médecin</th>
                                            <th className="px-4 py-3.5">Total</th>
                                            <th className="px-4 py-3.5">Reste à payer</th>
                                            <th className="px-4 py-3.5">Statut</th>
                                            <th className="px-6 py-3.5 text-right">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#edf2f4] text-sm">
                                        {filteredInvoices.map((facture) => {
                                            const badge = getFactureStatusMeta(facture.statut)
                                            return (
                                                <tr
                                                    key={facture.id}
                                                    className="transition-colors hover:bg-[#fcfdfe]"
                                                >
                                                    <td className="px-6 py-4 font-bold text-[#183b50]">
                                                        {facture.numeroFacture}
                                                    </td>
                                                    <td className="px-4 py-4 text-[#5f7a86]">
                                                        {formatDateFr(facture.dateEmission)}
                                                    </td>
                                                    <td className="px-4 py-4 text-[#5f7a86]">
                                                        {facture.medecinNom
                                                            ? `Dr. ${facture.medecinPrenom ?? ''} ${facture.medecinNom}`
                                                            : '—'}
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
                                                    <td className="px-6 py-4 text-right">
                                                        <div className="inline-flex items-center gap-2">
                                                            <Button
                                                                variant="outline"
                                                                size="sm"
                                                                onClick={() =>
                                                                    setSelectedInvoice(facture)
                                                                }
                                                            >
                                                                Détails
                                                            </Button>
                                                            <a
                                                                href={getInvoicePdfUrl(facture.id)}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="inline-flex items-center gap-1 rounded-lg border border-[#cbe4e2] bg-[#f4fbfa] px-2.5 py-1.5 text-xs font-semibold text-[#0e8b8c] transition hover:bg-[#e4f6f4]"
                                                            >
                                                                <FileDown
                                                                    size={13}
                                                                    aria-hidden="true"
                                                                />
                                                                PDF
                                                            </a>
                                                        </div>
                                                    </td>
                                                </tr>
                                            )
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )
                    ) : sortedPayments.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-[#d9e4e7] bg-white p-10 text-center">
                            <CreditCard
                                className="mx-auto text-[#8299a1]"
                                size={32}
                                aria-hidden="true"
                            />
                            <p className="mt-3 text-base font-bold text-[#183b50]">
                                Aucun règlement enregistré
                            </p>
                            <p className="mt-1 text-sm text-[#78909c]">
                                Vos paiements apparaîtront ici dès qu&apos;ils seront enregistrés par
                                le secrétariat.
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto rounded-2xl border border-[#e7eef0] bg-white shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                            <table className="w-full min-w-[600px] border-collapse text-left">
                                <thead>
                                    <tr className="border-b border-[#edf2f4] bg-[#f8fbfc] text-[11px] font-bold uppercase tracking-wider text-[#6e8794]">
                                        <th className="px-6 py-3.5">Date</th>
                                        <th className="px-4 py-3.5">Facture</th>
                                        <th className="px-4 py-3.5">Mode de paiement</th>
                                        <th className="px-4 py-3.5">Référence</th>
                                        <th className="px-6 py-3.5 text-right">Montant</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#edf2f4] text-sm">
                                    {sortedPayments.map((reglement) => (
                                        <tr
                                            key={reglement.id}
                                            className="transition-colors hover:bg-[#fcfdfe]"
                                        >
                                            <td className="px-6 py-4 text-[#5f7a86]">
                                                {formatDateFr(reglement.dateReglement)}
                                            </td>
                                            <td className="px-4 py-4 font-bold text-[#183b50]">
                                                {reglement.numeroFacture}
                                            </td>
                                            <td className="px-4 py-4 text-[#5f7a86]">
                                                {getModePaiementLabel(reglement.modePaiement)}
                                            </td>
                                            <td className="px-4 py-4 text-xs text-[#78909c]">
                                                {reglement.reference || '—'}
                                            </td>
                                            <td className="px-6 py-4 text-right font-bold text-[#15803d]">
                                                {formatCurrencyCfa(reglement.montant)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </>
            )}

            {/* Modale détail d'une facture */}
            <Dialog
                open={selectedInvoice !== null}
                onOpenChange={(open) => !open && setSelectedInvoice(null)}
            >
                <DialogContent className="max-w-xl">
                    {selectedInvoice && (
                        <>
                            <DialogHeader>
                                <DialogTitle>
                                    Facture {selectedInvoice.numeroFacture}
                                </DialogTitle>
                                <DialogDescription>
                                    Émise le {formatDateFr(selectedInvoice.dateEmission)} • Statut :{' '}
                                    {getFactureStatusMeta(selectedInvoice.statut).label}
                                </DialogDescription>
                            </DialogHeader>

                            <div className="space-y-4">
                                <div className="overflow-x-auto rounded-xl border border-[#edf2f4]">
                                    <table className="w-full border-collapse text-left text-xs">
                                        <thead>
                                            <tr className="border-b border-[#edf2f4] bg-[#f8fbfc] font-bold text-[#5f7a86]">
                                                <th className="px-3 py-2.5">Prestation / Acte</th>
                                                <th className="px-3 py-2.5">Qté</th>
                                                <th className="px-3 py-2.5">Prix unit.</th>
                                                <th className="px-3 py-2.5 text-right">Total</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#edf2f4]">
                                            {selectedInvoice.lignes.map((ligne) => (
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
                                                    <td className="px-3 py-2.5 text-right font-bold text-[#183b50]">
                                                        {formatCurrencyCfa(ligne.totalLigne)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>

                                <div className="grid grid-cols-3 gap-3 rounded-xl border border-[#e7eef0] bg-[#f8fbfc] p-3 text-xs">
                                    <div>
                                        <p className="text-[#78909c]">Montant total</p>
                                        <p className="mt-0.5 font-bold text-[#183b50]">
                                            {formatCurrencyCfa(selectedInvoice.montantTotal)}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-[#78909c]">Déjà réglé</p>
                                        <p className="mt-0.5 font-bold text-[#15803d]">
                                            {formatCurrencyCfa(selectedInvoice.montantRegle)}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-[#78909c]">Reste à payer</p>
                                        <p className="mt-0.5 font-bold text-[#0e8b8c]">
                                            {formatCurrencyCfa(selectedInvoice.resteAPayer)}
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <DialogFooter>
                                <Button
                                    variant="outline"
                                    onClick={() => setSelectedInvoice(null)}
                                >
                                    Fermer
                                </Button>
                                <a
                                    href={getInvoicePdfUrl(selectedInvoice.id)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0e8b8c] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#0b7778]"
                                >
                                    <FileDown size={14} aria-hidden="true" /> Télécharger le PDF
                                </a>
                            </DialogFooter>
                        </>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    )
}
