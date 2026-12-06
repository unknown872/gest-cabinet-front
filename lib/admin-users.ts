import {unwrapApiResponse} from '@/lib/api-response'
import type {UserRole} from '@/lib/auth'

export type AdminUser = {
    id: number
    code: string | null
    nom: string
    prenom: string
    email: string
    telephone: string
    actif: boolean
    role: UserRole
}

type CreateAdminUserBase = {
    nom: string
    prenom: string
    email: string
    motDePasse: string
    telephone: string
    genre: 'MASCULIN' | 'FEMININ'
    adresse: string
    dateNaissance: string
}

export type CreateAdminUserInput = CreateAdminUserBase & (
    | {role: 'PATIENT'; numSecuSocial?: string}
    | {role: 'MEDECIN'; signatureNumerique?: string; specialiteIds?: number[]}
    | {role: 'ADMINISTRATEUR' | 'SECRETAIRE'}
)

export type AdminSpecialty = {
    id: number
    libelle: string
}

export type UpdateAdminUserInput = Pick<AdminUser, 'nom' | 'prenom' | 'telephone'>

export class AdminUserApiError extends Error {
    constructor(message: string) {
        super(message)
        this.name = 'AdminUserApiError'
    }
}

const ROLE_MAP: Record<string, UserRole> = {
    ADMINISTRATEUR: 'admin',
    MEDECIN: 'medecin',
    SECRETAIRE: 'secretariat',
    PATIENT: 'patient',
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseAdminUser(value: unknown): AdminUser {
    if (!isRecord(value)) throw new AdminUserApiError('La réponse du serveur est invalide.')
    const role = typeof value.role === 'string' ? ROLE_MAP[value.role] : undefined

    if (
        typeof value.id !== 'number'
        || typeof value.nom !== 'string'
        || typeof value.prenom !== 'string'
        || typeof value.email !== 'string'
        || typeof value.telephone !== 'string'
        || typeof value.actif !== 'boolean'
        || !role
    ) {
        throw new AdminUserApiError('La réponse du serveur est invalide.')
    }

    return {
        id: value.id,
        code: typeof value.code === 'string' ? value.code : null,
        nom: value.nom,
        prenom: value.prenom,
        email: value.email,
        telephone: value.telephone,
        actif: value.actif,
        role,
    }
}

async function request(path: string, init?: RequestInit): Promise<unknown> {
    let response: Response
    try {
        response = await fetch(path, {
            ...init,
            headers: {
                Accept: 'application/json',
                ...(init?.body ? {'Content-Type': 'application/json'} : {}),
                ...init?.headers,
            },
            cache: 'no-store',
        })
    } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') throw error
        throw new AdminUserApiError('Impossible de contacter le serveur. Veuillez réessayer plus tard.')
    }

    if (!response.ok) {
        let message = 'Une erreur est survenue. Veuillez réessayer.'
        try {
            const body: unknown = await response.json()
            if (isRecord(body) && typeof body.message === 'string' && body.message) message = body.message
        } catch {
            // Le serveur peut renvoyer une réponse sans corps JSON.
        }
        throw new AdminUserApiError(message)
    }

    if (response.status === 204) return null

    try {
        return unwrapApiResponse(await response.json())
    } catch {
        throw new AdminUserApiError('La réponse du serveur est invalide.')
    }
}

export async function listAdminUsers(signal?: AbortSignal): Promise<AdminUser[]> {
    const body = await request('/api/backend/utilisateurs', {signal})
    if (!Array.isArray(body)) throw new AdminUserApiError('La réponse du serveur est invalide.')
    return body.map(parseAdminUser)
}

export async function listAdminSpecialties(signal?: AbortSignal): Promise<AdminSpecialty[]> {
    const body = await request('/api/backend/specialites/options', {signal})
    if (!Array.isArray(body)) throw new AdminUserApiError('La liste des spécialités est invalide.')
    return body.map((item) => {
        if (!isRecord(item) || typeof item.id !== 'number' || typeof item.libelle !== 'string') {
            throw new AdminUserApiError('La liste des spécialités est invalide.')
        }
        return {id: item.id, libelle: item.libelle}
    })
}

export async function createAdminUser(input: CreateAdminUserInput): Promise<AdminUser> {
    return parseAdminUser(await request('/api/backend/utilisateurs', {
        method: 'POST',
        body: JSON.stringify(input),
    }))
}

export async function updateAdminUser(id: number, input: UpdateAdminUserInput): Promise<AdminUser> {
    return parseAdminUser(await request(`/api/backend/utilisateurs/${id}`, {
        method: 'PUT',
        body: JSON.stringify(input),
    }))
}

export async function deactivateAdminUser(id: number): Promise<void> {
    await request(`/api/backend/utilisateurs/${id}`, {method: 'DELETE'})
}

export async function reactivateAdminUser(id: number): Promise<AdminUser> {
    return parseAdminUser(await request(`/api/backend/utilisateurs/${id}/reactiver`, {method: 'PATCH'}))
}
