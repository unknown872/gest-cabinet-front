import {unwrapApiResponse} from '@/lib/api-response'
import {ApiError} from '@/lib/availability'

export type PrescriptionStatus = 'BROUILLON' | 'VALIDEE' | 'ANNULEE'

export type PrescriptionLine = {
    id: number
    medicament: string
    posologie: string | null
    dureeTraitement: string | null
    instructions: string | null
}

export type PrescriptionLineInput = {
    medicament: string
    posologie: string
    dureeTraitement: string
    instructions: string
}

export type Prescription = {
    id: number
    consultationId: number
    statut: PrescriptionStatus
    dateEmission: string | null
    dateExpiration: string | null
    instructionsGenerales: string | null
    pdfUrl: string | null
    lignes: PrescriptionLine[]
    medecinId: number | null
    nomMedecin: string | null
    prenomMedecin: string | null
    specialiteMedecin: string | null
    patientId: number | null
    nomPatient: string | null
    prenomPatient: string | null
    numeroDossier: string | null
}

export type PrescriptionCreateInput = {
    instructionsGenerales?: string
    dateExpiration?: string | null
    lignes?: PrescriptionLineInput[]
}

export type PrescriptionUpdateInput = {
    instructionsGenerales?: string
    dateExpiration?: string | null
}

const DOSAGE_SEPARATOR = ' • '
const GENERIC_ERROR = 'Une erreur est survenue. Veuillez réessayer.'

/**
 * Combine `Dosage` ("1 comprimé") et `Posologie` ("Voie orale") dans le champ `posologie` du DTO backend.
 */
export function encodeDosageAndPosologie(dosage: string, posologie: string): string {
    const cleanDosage = dosage.trim()
    const cleanPosologie = posologie.trim()
    if (cleanDosage && cleanPosologie) return `${cleanDosage}${DOSAGE_SEPARATOR}${cleanPosologie}`
    return cleanDosage || cleanPosologie
}

/**
 * Découpe le champ `posologie` du backend en `{ dosage, posologie }` pour les 5 colonnes du tableau.
 */
export function decodeDosageAndPosologie(rawPosologie: string | null): {
    dosage: string
    posologie: string
} {
    if (!rawPosologie) return {dosage: '—', posologie: '—'}
    if (rawPosologie.includes(DOSAGE_SEPARATOR)) {
        const [dosage, ...rest] = rawPosologie.split(DOSAGE_SEPARATOR)
        return {
            dosage: dosage.trim() || '—',
            posologie: rest.join(DOSAGE_SEPARATOR).trim() || '—',
        }
    }
    return {dosage: rawPosologie.trim() || '—', posologie: 'Voie orale'}
}

async function readErrorMessage(response: Response): Promise<string> {
    try {
        const body: unknown = await response.json()
        if (typeof body === 'object' && body !== null && 'message' in body) {
            const {message} = body as {message: unknown}
            if (typeof message === 'string' && message.trim()) return message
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

async function unwrapSinglePrescription(response: Response): Promise<Prescription> {
    const body: unknown = unwrapApiResponse(await response.json())
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
        throw new ApiError('La réponse du serveur est invalide.', response.status)
    }
    return body as Prescription
}

async function unwrapPrescriptionList(response: Response): Promise<Prescription[]> {
    const body: unknown = unwrapApiResponse(await response.json())
    if (!Array.isArray(body)) {
        throw new ApiError('La réponse du serveur est invalide.', response.status)
    }
    return body as Prescription[]
}

/**
 * GET /api/backend/prescriptions/medecin
 * Liste toutes les prescriptions créées par le médecin connecté.
 */
export async function listDoctorPrescriptions(): Promise<Prescription[]> {
    const response = await request('/api/backend/prescriptions/medecin')
    return unwrapPrescriptionList(response)
}

/**
 * GET /api/backend/prescriptions/mes-prescriptions
 * Liste les ordonnances validées du patient connecté.
 */
export async function listMyPrescriptions(): Promise<Prescription[]> {
    const response = await request('/api/backend/prescriptions/mes-prescriptions')
    return unwrapPrescriptionList(response)
}

/**
 * GET /api/backend/prescriptions/consultation/{consultationId}
 * Liste les prescriptions associées à une consultation donnée.
 */
export async function listPrescriptionsByConsultation(
    consultationId: number,
): Promise<Prescription[]> {
    const response = await request(`/api/backend/prescriptions/consultation/${consultationId}`)
    return unwrapPrescriptionList(response)
}

/**
 * GET /api/backend/prescriptions/patient/{patientId}
 * Liste l'historique des prescriptions d'un patient pris en charge par le médecin (M5.7 / RG11).
 */
export async function listPrescriptionsByPatient(
    patientId: number,
): Promise<Prescription[]> {
    const response = await request(`/api/backend/prescriptions/patient/${patientId}`)
    return unwrapPrescriptionList(response)
}

/**
 * POST /api/backend/prescriptions/consultation/{consultationId}
 * Crée une nouvelle prescription (statut BROUILLON) pour une consultation en cours.
 */
export async function createPrescription(
    consultationId: number,
    input: PrescriptionCreateInput,
): Promise<Prescription> {
    const response = await request(`/api/backend/prescriptions/consultation/${consultationId}`, {
        method: 'POST',
        body: JSON.stringify(input),
    })
    return unwrapSinglePrescription(response)
}

/**
 * PUT /api/backend/prescriptions/{id}
 * Met à jour les recommandations générales et la date d'expiration d'un brouillon.
 */
export async function updatePrescription(
    id: number,
    input: PrescriptionUpdateInput,
): Promise<Prescription> {
    const response = await request(`/api/backend/prescriptions/${id}`, {
        method: 'PUT',
        body: JSON.stringify(input),
    })
    return unwrapSinglePrescription(response)
}

/**
 * POST /api/backend/prescriptions/{id}/lignes
 * Ajoute une ligne de médicament à une prescription en brouillon.
 */
export async function addPrescriptionLine(
    prescriptionId: number,
    line: PrescriptionLineInput,
): Promise<Prescription> {
    const response = await request(`/api/backend/prescriptions/${prescriptionId}/lignes`, {
        method: 'POST',
        body: JSON.stringify(line),
    })
    return unwrapSinglePrescription(response)
}

/**
 * PUT /api/backend/prescriptions/{id}/lignes/{ligneId}
 * Modifie une ligne de médicament existante sur une prescription en brouillon.
 */
export async function updatePrescriptionLine(
    prescriptionId: number,
    lineId: number,
    line: PrescriptionLineInput,
): Promise<Prescription> {
    const response = await request(
        `/api/backend/prescriptions/${prescriptionId}/lignes/${lineId}`,
        {
            method: 'PUT',
            body: JSON.stringify(line),
        },
    )
    return unwrapSinglePrescription(response)
}

/**
 * DELETE /api/backend/prescriptions/{id}/lignes/{ligneId}
 * Supprime une ligne de médicament d'une prescription en brouillon.
 */
export async function deletePrescriptionLine(
    prescriptionId: number,
    lineId: number,
): Promise<Prescription> {
    const response = await request(
        `/api/backend/prescriptions/${prescriptionId}/lignes/${lineId}`,
        {
            method: 'DELETE',
        },
    )
    return unwrapSinglePrescription(response)
}

/**
 * PATCH /api/backend/prescriptions/{id}/valider
 * Valide définitivement la prescription (statut VALIDEE) et génère l'ordonnance PDF.
 */
export async function validatePrescription(id: number): Promise<Prescription> {
    const response = await request(`/api/backend/prescriptions/${id}/valider`, {
        method: 'PATCH',
    })
    return unwrapSinglePrescription(response)
}

/**
 * URL du proxy Next.js permettant d'ouvrir ou télécharger l'ordonnance officielle au format PDF.
 */
export function getPrescriptionPdfUrl(id: number): string {
    return `/api/backend/prescriptions/${id}/pdf`
}
