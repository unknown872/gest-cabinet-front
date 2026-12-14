import {unwrapApiResponse} from '@/lib/api-response'
import {ApiError} from '@/lib/availability'

export type ExamStatus = 'EN_ATTENTE' | 'EN_COURS' | 'TERMINE' | 'ANNULE'

export type ExamResult = {
    id: number
    dateResultat: string | null
    compteRendu: string
    fichierJointUrl: string | null
    valeursAnalyse: string
    valide: boolean
    dateValidation: string | null
}

export type ExamRequest = {
    id: number
    typeExamen: string
    dateDemande: string
    consignes: string | null
    statut: ExamStatus
    consultationId: number
    medecinId: number | null
    nomMedecin: string | null
    prenomMedecin: string | null
    patientId: number | null
    nomPatient: string | null
    prenomPatient: string | null
    numeroDossier: string | null
    resultat: ExamResult | null
}

export type ExamRequestInput = {
    typeExamen: string
    consignes?: string
}

export type ExamResultInput = {
    compteRendu: string
    valeursAnalyse: string
    fichierJointUrl?: string
    file?: File | null
}

const GENERIC_ERROR = 'Une erreur est survenue. Veuillez réessayer.'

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

async function requestJson(url: string, init?: RequestInit): Promise<Response> {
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

async function unwrapSingleExam(response: Response): Promise<ExamRequest> {
    const body: unknown = unwrapApiResponse(await response.json())
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
        throw new ApiError('La réponse du serveur est invalide.', response.status)
    }
    return body as ExamRequest
}

async function unwrapExamList(response: Response): Promise<ExamRequest[]> {
    const body: unknown = unwrapApiResponse(await response.json())
    if (!Array.isArray(body)) {
        throw new ApiError('La réponse du serveur est invalide.', response.status)
    }
    return body as ExamRequest[]
}

/**
 * GET /api/backend/examens/medecin
 * Liste les demandes d'examens du médecin connecté avec filtre optionnel par statut.
 */
export async function listDoctorExams(statut?: ExamStatus): Promise<ExamRequest[]> {
    const query = statut ? `?statut=${encodeURIComponent(statut)}` : ''
    const response = await requestJson(`/api/backend/examens/medecin${query}`)
    return unwrapExamList(response)
}

/**
 * GET /api/backend/examens/mes-examens
 * Liste les demandes et résultats d'examens du patient connecté.
 */
export async function listMyExams(): Promise<ExamRequest[]> {
    const response = await requestJson('/api/backend/examens/mes-examens')
    return unwrapExamList(response)
}

/**
 * GET /api/backend/examens/consultation/{consultationId}
 * Liste les demandes d'examens associées à une consultation donnée.
 */
export async function listExamsByConsultation(consultationId: number): Promise<ExamRequest[]> {
    const response = await requestJson(`/api/backend/examens/consultation/${consultationId}`)
    return unwrapExamList(response)
}

/**
 * GET /api/backend/examens/patient/{patientId}
 * Liste les demandes d'examens d'un patient pris en charge par le médecin (RG11).
 */
export async function listExamsByPatient(patientId: number): Promise<ExamRequest[]> {
    const response = await requestJson(`/api/backend/examens/patient/${patientId}`)
    return unwrapExamList(response)
}

/**
 * POST /api/backend/examens/consultation/{consultationId}
 * Crée une nouvelle demande d'examen (statut EN_ATTENTE) pour une consultation en cours.
 */
export async function createExamRequest(
    consultationId: number,
    input: ExamRequestInput,
): Promise<ExamRequest> {
    const response = await requestJson(`/api/backend/examens/consultation/${consultationId}`, {
        method: 'POST',
        body: JSON.stringify(input),
    })
    return unwrapSingleExam(response)
}

/**
 * PUT /api/backend/examens/{id}
 * Modifie le type d'examen ou les consignes d'une demande non terminée ni annulée.
 */
export async function updateExamRequest(
    id: number,
    input: ExamRequestInput,
): Promise<ExamRequest> {
    const response = await requestJson(`/api/backend/examens/${id}`, {
        method: 'PUT',
        body: JSON.stringify(input),
    })
    return unwrapSingleExam(response)
}

/**
 * PATCH /api/backend/examens/{id}/statut?statut=...
 * Change le statut d'une demande d'examen selon les transitions autorisées (RG19).
 */
export async function changeExamStatus(
    id: number,
    statut: ExamStatus,
): Promise<ExamRequest> {
    const response = await requestJson(
        `/api/backend/examens/${id}/statut?statut=${encodeURIComponent(statut)}`,
        {
            method: 'PATCH',
        },
    )
    return unwrapSingleExam(response)
}

/**
 * PATCH /api/backend/examens/{id}/annuler
 * Annule une demande d'examen non terminée (RG19).
 */
export async function cancelExamRequest(id: number): Promise<ExamRequest> {
    const response = await requestJson(`/api/backend/examens/${id}/annuler`, {
        method: 'PATCH',
    })
    return unwrapSingleExam(response)
}

/**
 * PUT /api/backend/examens/{id}/resultat (multipart/form-data)
 * Enregistre ou met à jour le compte rendu, les valeurs d'analyse et un fichier joint optionnel (PDF, JPEG, PNG).
 */
export async function submitExamResult(
    id: number,
    input: ExamResultInput,
): Promise<ExamRequest> {
    const formData = new FormData()
    formData.append('compteRendu', input.compteRendu.trim())
    formData.append('valeursAnalyse', input.valeursAnalyse.trim())
    if (input.fichierJointUrl && input.fichierJointUrl.trim()) {
        formData.append('fichierJointUrl', input.fichierJointUrl.trim())
    }
    if (input.file) {
        formData.append('file', input.file)
    }

    let response: Response
    try {
        response = await fetch(`/api/backend/examens/${id}/resultat`, {
            method: 'PUT',
            headers: {
                Accept: 'application/json',
            },
            body: formData,
        })
    } catch {
        throw new ApiError('Impossible de contacter le serveur. Veuillez réessayer plus tard.', 0)
    }

    if (!response.ok) {
        throw new ApiError(await readErrorMessage(response), response.status)
    }
    return unwrapSingleExam(response)
}

/**
 * PATCH /api/backend/examens/{id}/resultat/valider
 * Valide définitivement le résultat d'un examen et le rend consultable par le patient (RG20).
 */
export async function validateExamResult(id: number): Promise<ExamRequest> {
    const response = await requestJson(`/api/backend/examens/${id}/resultat/valider`, {
        method: 'PATCH',
    })
    return unwrapSingleExam(response)
}

/**
 * URL du proxy Next.js permettant d'ouvrir ou télécharger le bon d'examens (EN_ATTENTE) en PDF.
 */
export function getExamSlipPdfUrl(consultationId: number): string {
    return `/api/backend/examens/consultation/${consultationId}/pdf`
}

/**
 * Convertit l'URL du fichier joint d'un résultat vers le proxy Next.js authentifié.
 */
export function resolveExamResultFileUrl(
    examId: number,
    fichierJointUrl: string | null | undefined,
): string | null {
    if (!fichierJointUrl || !fichierJointUrl.trim()) return null
    const clean = fichierJointUrl.trim()
    if (clean.startsWith('/api/')) {
        return `/api/backend/${clean.slice('/api/'.length)}`
    }
    if (clean.startsWith('http://') || clean.startsWith('https://')) {
        return clean
    }
    return `/api/backend/examens/${examId}/resultat/fichier`
}
