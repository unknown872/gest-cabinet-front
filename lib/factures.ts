import {unwrapApiResponse} from '@/lib/api-response'
import {ApiError} from '@/lib/availability'
import type {DoctorConsultation} from '@/lib/consultations'

export type StatutFacture =
    | 'NON_PAYEE'
    | 'PARTIELLEMENT_PAYEE'
    | 'PAYEE'
    | 'ANNULEE'

export type ModePaiement =
    | 'ESPECES'
    | 'CARTE_BANCAIRE'
    | 'CHEQUE'
    | 'VIREMENT'
    | 'TIERS_PAYANT'

export type LigneFacture = {
    id: number
    designation: string
    quantite: number
    prixUnitaire: number
    totalLigne: number
    acteMedicalId: number | null
    acteMedicalCode: string | null
    acteMedicalLibelle: string | null
}

export type Reglement = {
    id: number
    dateReglement: string
    montant: number
    modePaiement: ModePaiement
    reference: string | null
    factureId: number
    numeroFacture: string
}

export type Facture = {
    id: number
    numeroFacture: string
    dateEmission: string
    montantTotal: number
    montantRegle: number
    resteAPayer: number
    statut: StatutFacture
    consultationId: number
    dateConsultation: string | null
    patientId: number
    patientNom: string
    patientPrenom: string
    numeroDossier: string | null
    medecinId: number | null
    medecinNom: string | null
    medecinPrenom: string | null
    lignes: LigneFacture[]
    reglements: Reglement[]
}

export type ActeMedical = {
    id: number
    code: string
    libelle: string
    description: string | null
    tarifBase: number
    remboursable: boolean
}

export type LigneFactureInput = {
    acteMedicalId?: number | null
    designation?: string
    quantite: number
    prixUnitaire?: number
}

export type FactureCreateInput = {
    consultationId: number
    lignes?: LigneFactureInput[]
}

export type ReglementInput = {
    montant: number
    modePaiement: ModePaiement
    reference?: string
}

const GENERIC_ERROR = 'Une erreur est survenue. Veuillez réessayer.'

export function formatCurrencyCfa(amount: number | null | undefined): string {
    const safe = typeof amount === 'number' && Number.isFinite(amount) ? amount : 0
    return `${new Intl.NumberFormat('fr-FR', {maximumFractionDigits: 0}).format(safe)} FCFA`
}

export function getFactureStatusMeta(statut: StatutFacture): {
    label: string
    className: string
} {
    switch (statut) {
        case 'PAYEE':
            return {label: 'Payée', className: 'bg-[#dcfce7] text-[#15803d]'}
        case 'PARTIELLEMENT_PAYEE':
            return {label: 'Partielle', className: 'bg-[#e4f6f4] text-[#0e8b8c]'}
        case 'NON_PAYEE':
            return {label: 'Non payée', className: 'bg-[#fef3c7] text-[#d97706]'}
        case 'ANNULEE':
            return {label: 'Annulée', className: 'bg-red-50 text-red-700'}
    }
}

export function getModePaiementLabel(mode: ModePaiement): string {
    switch (mode) {
        case 'ESPECES':
            return 'Espèces'
        case 'CARTE_BANCAIRE':
            return 'Carte bancaire'
        case 'CHEQUE':
            return 'Chèque'
        case 'VIREMENT':
            return 'Virement'
        case 'TIERS_PAYANT':
            return 'Tiers payant'
    }
}

async function readErrorMessage(response: Response): Promise<string> {
    try {
        const body: unknown = await response.json()
        if (typeof body === 'object' && body !== null) {
            const record = body as {message?: unknown; errors?: unknown}
            if (Array.isArray(record.errors) && record.errors.length > 0) {
                const details = record.errors.filter((item): item is string => typeof item === 'string')
                if (details.length > 0) return details.join(' • ')
            }
            if (typeof record.message === 'string' && record.message.trim()) {
                return record.message
            }
        }
    } catch {
        // corps vide ou non JSON
    }
    return GENERIC_ERROR
}

async function request(url: string, init?: RequestInit): Promise<Response> {
    let response: Response
    try {
        response = await fetch(url, {
            ...init,
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                ...(init?.headers ?? {}),
            },
        })
    } catch {
        throw new ApiError('Impossible de contacter le serveur. Veuillez réessayer plus tard.', 0)
    }
    if (!response.ok) {
        throw new ApiError(await readErrorMessage(response), response.status)
    }
    return response
}

async function unwrapList<T>(response: Response): Promise<T[]> {
    const body: unknown = unwrapApiResponse(await response.json())
    if (!Array.isArray(body)) {
        throw new ApiError('La réponse du serveur est invalide.', response.status)
    }
    return body as T[]
}

async function unwrapObject<T>(response: Response): Promise<T> {
    const body: unknown = unwrapApiResponse(await response.json())
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
        throw new ApiError('La réponse du serveur est invalide.', response.status)
    }
    return body as T
}

// ====================================================================
// Endpoints PATIENT
// ====================================================================

export async function listMyInvoices(statut?: StatutFacture): Promise<Facture[]> {
    const query = statut ? `?statut=${encodeURIComponent(statut)}` : ''
    const response = await request(`/api/backend/factures/mes-factures${query}`)
    return unwrapList<Facture>(response)
}

export async function listMyPayments(): Promise<Reglement[]> {
    const response = await request('/api/backend/reglements/mes-reglements')
    return unwrapList<Reglement>(response)
}

// ====================================================================
// Endpoints SECRETAIRE
// ====================================================================

export async function listAllInvoices(statut?: StatutFacture): Promise<Facture[]> {
    const query = statut ? `?statut=${encodeURIComponent(statut)}` : ''
    const response = await request(`/api/backend/factures${query}`)
    return unwrapList<Facture>(response)
}

export async function listSecretaryFinishedConsultations(): Promise<DoctorConsultation[]> {
    const response = await request('/api/backend/consultations/secretaire?statut=TERMINEE')
    return unwrapList<DoctorConsultation>(response)
}

export async function listActesMedicaux(): Promise<ActeMedical[]> {
    const response = await request('/api/backend/actes-medicaux')
    return unwrapList<ActeMedical>(response)
}

export async function createInvoice(input: FactureCreateInput): Promise<Facture> {
    const response = await request('/api/backend/factures', {
        method: 'POST',
        body: JSON.stringify(input),
    })
    return unwrapObject<Facture>(response)
}

export async function addInvoiceLine(
    factureId: number,
    line: LigneFactureInput,
): Promise<Facture> {
    const response = await request(`/api/backend/factures/${factureId}/lignes`, {
        method: 'POST',
        body: JSON.stringify(line),
    })
    return unwrapObject<Facture>(response)
}

export async function updateInvoiceLine(
    factureId: number,
    ligneId: number,
    line: LigneFactureInput,
): Promise<Facture> {
    const response = await request(`/api/backend/factures/${factureId}/lignes/${ligneId}`, {
        method: 'PUT',
        body: JSON.stringify(line),
    })
    return unwrapObject<Facture>(response)
}

export async function deleteInvoiceLine(
    factureId: number,
    ligneId: number,
): Promise<Facture> {
    const response = await request(`/api/backend/factures/${factureId}/lignes/${ligneId}`, {
        method: 'DELETE',
    })
    return unwrapObject<Facture>(response)
}

export async function cancelInvoice(factureId: number): Promise<Facture> {
    const response = await request(`/api/backend/factures/${factureId}/annuler`, {
        method: 'PATCH',
    })
    return unwrapObject<Facture>(response)
}

export async function recordPayment(
    factureId: number,
    input: ReglementInput,
): Promise<Reglement> {
    const response = await request(`/api/backend/factures/${factureId}/reglements`, {
        method: 'POST',
        body: JSON.stringify(input),
    })
    return unwrapObject<Reglement>(response)
}

export function getInvoicePdfUrl(factureId: number): string {
    return `/api/backend/factures/${factureId}/pdf`
}
