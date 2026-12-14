import {unwrapApiResponse} from '@/lib/api-response'
import {ApiError} from '@/lib/availability'

export type ConsultationStatus = 'EN_COURS' | 'TERMINEE' | 'ANNULEE'

export type PatientGenre = 'MASCULIN' | 'FEMININ'

export type DoctorConsultation = {
    id: number
    dateHeure: string
    motif: string | null
    observations: string | null
    diagnostic: string | null
    tension: number | null
    poids: number | null
    temperature: number | null
    statut: ConsultationStatus
    rendezVousId: number
    dossierMedicalId: number
    numeroDossier: string
    patientId: number
    codePatient: string | null
    nomPatient: string
    prenomPatient: string
    telephonePatient: string | null
    genrePatient: PatientGenre | null
    dateNaissancePatient: string | null
}

export type PatientConsultation = {
    id: number
    dateHeure: string
    motif: string | null
    observations: string | null
    diagnostic: string | null
    tension: number | null
    poids: number | null
    temperature: number | null
    statut: ConsultationStatus
    rendezVousId: number
    nomMedecin: string
    prenomMedecin: string
}

export type ConsultationUpdateInput = {
    motif?: string
    observations?: string
    diagnostic?: string
    tension?: number | null
    poids?: number | null
    temperature?: number | null
}

export type DoctorConfirmedAppointment = {
    id: number
    dateHeure: string
    motif: string | null
    notes: string | null
    statut: 'PLANIFIE' | 'CONFIRME' | 'HONORE_PRESENT' | 'ABSENT' | 'ANNULE'
    medecinId: number
    nomMedecin: string
    prenomMedecin: string
    patientId: number
    codePatient: string | null
    nomPatient: string
    prenomPatient: string
    telephonePatient: string | null
    emailPatient: string | null
    genrePatient: PatientGenre | null
    dateNaissancePatient: string | null
}

const GENERIC_ERROR = 'Une erreur est survenue. Veuillez réessayer.'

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

/**
 * GET /api/backend/consultations
 * Liste l'historique des consultations du patient connecté.
 */
export async function listMyConsultations(): Promise<PatientConsultation[]> {
    const response = await request('/api/backend/consultations')
    const body: unknown = unwrapApiResponse(await response.json())
    if (!Array.isArray(body)) {
        throw new ApiError('La réponse du serveur est invalide.', response.status)
    }
    return body as PatientConsultation[]
}

/**
 * GET /api/backend/consultations/medecin
 * Liste toutes les consultations du médecin connecté (filtrable par statut).
 */
export async function listDoctorConsultations(
    statut?: ConsultationStatus,
): Promise<DoctorConsultation[]> {
    const query = statut ? `?statut=${encodeURIComponent(statut)}` : ''
    const response = await request(`/api/backend/consultations/medecin${query}`)
    const body: unknown = unwrapApiResponse(await response.json())
    if (!Array.isArray(body)) {
        throw new ApiError('La réponse du serveur est invalide.', response.status)
    }
    return body as DoctorConsultation[]
}

/**
 * GET /api/backend/consultations/medecin/{id}
 * Récupère le détail d'une consultation pour le médecin connecté.
 */
export async function getDoctorConsultation(id: number): Promise<DoctorConsultation> {
    const response = await request(`/api/backend/consultations/medecin/${id}`)
    const body: unknown = unwrapApiResponse(await response.json())
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
        throw new ApiError('La réponse du serveur est invalide.', response.status)
    }
    return body as DoctorConsultation
}

/**
 * GET /api/backend/consultations/patient/{patientId}
 * Liste l'historique complet des consultations d'un patient pris en charge par le médecin (RG11).
 */
export async function listConsultationsByPatient(
    patientId: number,
): Promise<DoctorConsultation[]> {
    const response = await request(`/api/backend/consultations/patient/${patientId}`)
    const body: unknown = unwrapApiResponse(await response.json())
    if (!Array.isArray(body)) {
        throw new ApiError('La réponse du serveur est invalide.', response.status)
    }
    return body as DoctorConsultation[]
}

/**
 * GET /api/backend/rendez-vous/medecin
 * Liste les rendez-vous confirmés du médecin connecté pour démarrer une consultation.
 */
export async function listDoctorConfirmedAppointments(): Promise<DoctorConfirmedAppointment[]> {
    const response = await request('/api/backend/rendez-vous/medecin')
    const body: unknown = unwrapApiResponse(await response.json())
    if (!Array.isArray(body)) {
        throw new ApiError('La réponse du serveur est invalide.', response.status)
    }
    return body as DoctorConfirmedAppointment[]
}

/**
 * GET /api/backend/rendez-vous/medecin/planning?date=YYYY-MM-DD
 * Liste tous les rendez-vous d'une journée donnée pour le médecin connecté (M2.1.2).
 */
export async function listDoctorTodayPlanning(
    dateIso: string,
): Promise<DoctorConfirmedAppointment[]> {
    const response = await request(
        `/api/backend/rendez-vous/medecin/planning?date=${encodeURIComponent(dateIso)}`,
    )
    const body: unknown = unwrapApiResponse(await response.json())
    if (!Array.isArray(body)) {
        throw new ApiError('La réponse du serveur est invalide.', response.status)
    }
    return body as DoctorConfirmedAppointment[]
}

/**
 * GET /api/backend/rendez-vous/medecin/a-confirmer
 * Liste les rendez-vous en attente de confirmation (statut PLANIFIE) du médecin connecté.
 */
export async function listDoctorPendingAppointments(): Promise<DoctorConfirmedAppointment[]> {
    const response = await request('/api/backend/rendez-vous/medecin/a-confirmer')
    const body: unknown = unwrapApiResponse(await response.json())
    if (!Array.isArray(body)) {
        throw new ApiError('La réponse du serveur est invalide.', response.status)
    }
    return body as DoctorConfirmedAppointment[]
}

/**
 * POST /api/backend/consultations/rendez-vous/{rendezVousId}
 * Démarre une nouvelle consultation (statut EN_COURS) à partir d'un rendez-vous confirmé.
 */
export async function startConsultation(
    rendezVousId: number,
    input?: ConsultationUpdateInput,
): Promise<DoctorConsultation> {
    const response = await request(`/api/backend/consultations/rendez-vous/${rendezVousId}`, {
        method: 'POST',
        body: JSON.stringify(input ?? {}),
    })
    const body: unknown = unwrapApiResponse(await response.json())
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
        throw new ApiError('La réponse du serveur est invalide.', response.status)
    }
    return body as DoctorConsultation
}

/**
 * PUT /api/backend/consultations/{id}
 * Enregistre ou met à jour les informations cliniques d'une consultation en cours.
 */
export async function updateConsultation(
    id: number,
    input: ConsultationUpdateInput,
): Promise<DoctorConsultation> {
    const response = await request(`/api/backend/consultations/${id}`, {
        method: 'PUT',
        body: JSON.stringify(input),
    })
    const body: unknown = unwrapApiResponse(await response.json())
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
        throw new ApiError('La réponse du serveur est invalide.', response.status)
    }
    return body as DoctorConsultation
}

/**
 * PATCH /api/backend/consultations/{id}/cloturer
 * Clôture une consultation en cours (statut TERMINEE) et marque le rendez-vous honoré.
 */
export async function closeConsultation(id: number): Promise<DoctorConsultation> {
    const response = await request(`/api/backend/consultations/${id}/cloturer`, {
        method: 'PATCH',
    })
    const body: unknown = unwrapApiResponse(await response.json())
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
        throw new ApiError('La réponse du serveur est invalide.', response.status)
    }
    return body as DoctorConsultation
}

/**
 * POST /api/backend/consultations/{id}/observations
 * Ajoute une observation complémentaire sur une consultation clôturée.
 */
export async function addComplementaryObservation(
    id: number,
    observation: string,
): Promise<DoctorConsultation> {
    const response = await request(`/api/backend/consultations/${id}/observations`, {
        method: 'POST',
        body: JSON.stringify({observation}),
    })
    const body: unknown = unwrapApiResponse(await response.json())
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
        throw new ApiError('La réponse du serveur est invalide.', response.status)
    }
    return body as DoctorConsultation
}
