import {unwrapApiResponse} from '@/lib/api-response'
import {ApiError} from '@/lib/availability'

export type MedicalRecord = {
    id: number
    numeroDossier: string
    dateCreation: string
    groupeSanguin: string | null
    antecedents: string | null
    allergies: string | null
    traitementsEnCours: string | null
    patientId: number
    codePatient: string | null
    nomPatient: string
    prenomPatient: string
}

export type MedicalDocument = {
    id: number
    titre: string
    typeDocument: 'ANALYSE' | 'RADIO' | 'COMPTE_RENDU' | 'AUTRE'
    dateTeleversement: string
    description: string | null
    urlTelechargement: string
}

const GENERIC_ERROR = 'Une erreur est survenue. Veuillez réessayer.'

async function readErrorMessage(response: Response): Promise<string> {
    try {
        const body: unknown = await response.json()
        if (typeof body === 'object' && body !== null && 'message' in body) {
            const message = (body as {message?: unknown}).message
            if (typeof message === 'string' && message.trim()) return message
        }
    } catch {
        // Corps vide ou non JSON.
    }
    return GENERIC_ERROR
}

async function request(url: string): Promise<Response> {
    let response: Response
    try {
        response = await fetch(url, {
            headers: {Accept: 'application/json'},
            cache: 'no-store',
        })
    } catch {
        throw new ApiError('Impossible de contacter le serveur. Veuillez réessayer plus tard.', 0)
    }
    if (!response.ok) throw new ApiError(await readErrorMessage(response), response.status)
    return response
}

export async function getMyMedicalRecord(): Promise<MedicalRecord> {
    const response = await request('/api/backend/dossiers-medicaux/mon-dossier')
    const body: unknown = unwrapApiResponse(await response.json())
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
        throw new ApiError('La réponse du serveur est invalide.', response.status)
    }
    return body as MedicalRecord
}

export async function listMyMedicalDocuments(): Promise<MedicalDocument[]> {
    const response = await request('/api/backend/dossiers-medicaux/mon-dossier/documents')
    const body: unknown = unwrapApiResponse(await response.json())
    if (!Array.isArray(body)) {
        throw new ApiError('La réponse du serveur est invalide.', response.status)
    }
    return body as MedicalDocument[]
}

export function getMedicalDocumentDownloadUrl(documentId: number): string {
    return `/api/backend/dossiers-medicaux/documents/${documentId}/fichier`
}
