import {ApiError} from '@/lib/availability'
import {unwrapApiResponse} from '@/lib/api-response'

export type DoctorSpecialite = {
    id: number
    code: string | null
    libelle: string | null
    description: string | null
}

export type DoctorAvailabilitySlot = {
    id: number
    dateJour: string
    heureDebut: string
    heureFin: string
    dureeCreneauMinutes: number
}

export type Doctor = {
    id: number
    nom: string
    prenom: string
    email: string
    telephone: string
    codeMedecin: string | null
    actif: boolean
    specialites?: DoctorSpecialite[] | null
    disponibilites?: DoctorAvailabilitySlot[] | null
}

export type SecretaryPatient = {
    id: number
    codePatient: string
    nom: string
    prenom: string
}

export type AppointmentStatus =
    | 'PLANIFIE'
    | 'CONFIRME'
    | 'HONORE_PRESENT'
    | 'ABSENT'
    | 'ANNULE'

export type PatientAppointment = {
    id: number
    dateHeure: string
    motif: string | null
    notes: string | null
    statut: AppointmentStatus
    nomMedecin: string
    prenomMedecin: string
}

export type CreateAppointmentInput = {
    medecinId: number
    dateHeure: string
    motif: string
    notes?: string
}

const APPOINTMENT_STATUSES: AppointmentStatus[] = [
    'PLANIFIE',
    'CONFIRME',
    'HONORE_PRESENT',
    'ABSENT',
    'ANNULE',
]

const GENERIC_ERROR = 'Une erreur est survenue. Veuillez réessayer.'

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isDoctor(value: unknown): value is Doctor {
    if (
        !isRecord(value)
        || typeof value.id !== 'number'
        || typeof value.nom !== 'string'
        || typeof value.prenom !== 'string'
    ) return false

    const hasValidSpecialties = value.specialites == null
        || (Array.isArray(value.specialites) && value.specialites.every((specialty) =>
            isRecord(specialty)
            && typeof specialty.id === 'number'
            && (typeof specialty.code === 'string' || specialty.code === null)
            && (typeof specialty.libelle === 'string' || specialty.libelle === null)
            && (typeof specialty.description === 'string' || specialty.description === null),
        ))
    const hasValidAvailabilities = value.disponibilites == null
        || (Array.isArray(value.disponibilites) && value.disponibilites.every((availability) =>
            isRecord(availability)
            && typeof availability.id === 'number'
            && typeof availability.dateJour === 'string'
            && typeof availability.heureDebut === 'string'
            && typeof availability.heureFin === 'string'
            && typeof availability.dureeCreneauMinutes === 'number',
        ))

    return hasValidSpecialties && hasValidAvailabilities
}

function isPatientAppointment(value: unknown): value is PatientAppointment {
    return isRecord(value)
        && typeof value.id === 'number'
        && typeof value.dateHeure === 'string'
        && (typeof value.motif === 'string' || value.motif === null)
        && (typeof value.notes === 'string' || value.notes === null)
        && APPOINTMENT_STATUSES.some((status) => value.statut === status)
        && typeof value.nomMedecin === 'string'
        && typeof value.prenomMedecin === 'string'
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

async function readResponseData(response: Response, resourceName: string): Promise<unknown> {
    try {
        return unwrapApiResponse(await response.json())
    } catch {
        throw new ApiError(`La réponse reçue pour ${resourceName} n'est pas un JSON valide.`, response.status)
    }
}

async function readResponseList<T>(
    response: Response,
    isItem: (value: unknown) => value is T,
    resourceName: string,
): Promise<T[]> {
    const data = await readResponseData(response, resourceName)
    if (!Array.isArray(data) || !data.every(isItem)) {
        throw new ApiError(`La réponse reçue pour ${resourceName} est invalide.`, response.status)
    }
    return data
}

async function readResponseObject<T>(
    response: Response,
    isValue: (value: unknown) => value is T,
): Promise<T> {
    const data = await readResponseData(response, 'le rendez-vous')
    if (!isValue(data)) {
        throw new ApiError('La réponse du serveur est invalide.', response.status)
    }
    return data
}

/**
 * GET /api/backend/medecins
 * Récupère la liste des médecins du cabinet avec leurs spécialités et disponibilités déclarées.
 */
export async function listDoctors(): Promise<Doctor[]> {
    const response = await request('/api/backend/medecins')
    return readResponseList(response, isDoctor, 'la liste des médecins')
}

/**
 * GET /api/backend/patients/secretaire
 * Récupère l'annuaire complet des patients autorisé au secrétariat.
 */
export async function listPatientsForSecretary(): Promise<SecretaryPatient[]> {
    const response = await request('/api/backend/patients/secretaire')
    return readResponseList(response, (value): value is SecretaryPatient =>
        isRecord(value)
        && typeof value.id === 'number'
        && typeof value.codePatient === 'string'
        && typeof value.nom === 'string'
        && typeof value.prenom === 'string',
    'la liste des patients')
}

/**
 * GET /api/backend/rendez-vous/creneaux-disponibles?medecinId=X&date=YYYY-MM-DD
 * Récupère les créneaux horaires libres (LocalDateTime ISO) pour un médecin et une date donnés.
 */
export async function listAvailableSlots(medecinId: number, date: string): Promise<string[]> {
    const params = new URLSearchParams({
        medecinId: String(medecinId),
        date,
    })
    const response = await request(`/api/backend/rendez-vous/creneaux-disponibles?${params.toString()}`)
    return readResponseList(response, (value): value is string => typeof value === 'string', 'les créneaux disponibles')
}

/**
 * GET /api/backend/rendez-vous
 * Récupère tous les rendez-vous du patient connecté.
 */
export async function listMyAppointments(): Promise<PatientAppointment[]> {
    const response = await request('/api/backend/rendez-vous')
    return readResponseList(response, isPatientAppointment, 'vos rendez-vous')
}

/**
 * POST /api/backend/rendez-vous
 * Crée une demande de rendez-vous pour le patient connecté.
 */
export async function createAppointment(input: CreateAppointmentInput): Promise<PatientAppointment> {
    const response = await request('/api/backend/rendez-vous', {
        method: 'POST',
        body: JSON.stringify(input),
    })
    return readResponseObject(response, isPatientAppointment)
}

/**
 * PUT /api/backend/rendez-vous/{id}
 * Modifie ou reporte un rendez-vous existant du patient connecté (jusqu'à 24h avant, RG06).
 */
export async function updateMyAppointment(
    id: number,
    input: CreateAppointmentInput,
): Promise<PatientAppointment> {
    const response = await request(`/api/backend/rendez-vous/${id}`, {
        method: 'PUT',
        body: JSON.stringify(input),
    })
    return readResponseObject(response, isPatientAppointment)
}

/**
 * PATCH /api/backend/rendez-vous/{id}/annuler
 * Annule un rendez-vous du patient connecté (jusqu'à 24h avant, RG06).
 */
export async function cancelMyAppointment(id: number): Promise<void> {
    await request(`/api/backend/rendez-vous/${id}/annuler`, {
        method: 'PATCH',
    })
}
