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
    activationPending: boolean
    role: UserRole
}

export type AdminUserEditData = AdminUser & {
    genre: 'MASCULIN' | 'FEMININ'
    adresse: string
    dateNaissance: string
    numSecuSocial: string | null
    specialiteIds: number[]
}

type CreateAdminUserBase = {
    nom: string
    prenom: string
    email: string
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
    description: string | null
}

export type AdminSpecialtyInput = Pick<AdminSpecialty, 'libelle' | 'description'>

export type UpdateAdminUserInput = {
    nom: string
    prenom: string
    email: string
    telephone: string
    genre: 'MASCULIN' | 'FEMININ'
    adresse: string
    dateNaissance: string
    numSecuSocial?: string
    specialiteIds?: number[]
}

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

function isNumberArray(value: unknown): value is number[] {
    return Array.isArray(value) && value.every((item) => typeof item === 'number')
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
        || (value.activationPending !== undefined && typeof value.activationPending !== 'boolean')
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
        activationPending: value.activationPending === true,
        role,
    }
}

function parseAdminUserEditData(value: unknown): AdminUserEditData {
    if (!isRecord(value)) throw new AdminUserApiError('La réponse du serveur est invalide.')
    const user = parseAdminUser(value)
    if (
        (value.genre !== 'MASCULIN' && value.genre !== 'FEMININ')
        || typeof value.adresse !== 'string'
        || typeof value.dateNaissance !== 'string'
        || (value.numSecuSocial != null && typeof value.numSecuSocial !== 'string')
        || !isNumberArray(value.specialiteIds)
    ) {
        throw new AdminUserApiError('La réponse du serveur est invalide.')
    }

    return {
        ...user,
        genre: value.genre,
        adresse: value.adresse,
        dateNaissance: value.dateNaissance,
        numSecuSocial: typeof value.numSecuSocial === 'string' ? value.numSecuSocial : null,
        specialiteIds: value.specialiteIds,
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
    const body = await request('/api/backend/specialites', {signal})
    if (!Array.isArray(body)) throw new AdminUserApiError('La liste des spécialités est invalide.')
    return body.map((item) => {
        if (!isRecord(item) || typeof item.id !== 'number' || typeof item.libelle !== 'string'
            || (item.description != null && typeof item.description !== 'string')) {
            throw new AdminUserApiError('La liste des spécialités est invalide.')
        }
        return {id: item.id, libelle: item.libelle, description: typeof item.description === 'string' ? item.description : null}
    })
}

function parseAdminSpecialty(value: unknown): AdminSpecialty {
    if (!isRecord(value) || typeof value.id !== 'number' || typeof value.libelle !== 'string'
        || (value.description != null && typeof value.description !== 'string')) {
        throw new AdminUserApiError('La réponse de la spécialité est invalide.')
    }
    return {id: value.id, libelle: value.libelle, description: typeof value.description === 'string' ? value.description : null}
}

export async function createAdminSpecialty(input: AdminSpecialtyInput): Promise<AdminSpecialty> {
    return parseAdminSpecialty(await request('/api/backend/specialites', {
        method: 'POST',
        body: JSON.stringify(input),
    }))
}

export async function updateAdminSpecialty(id: number, input: AdminSpecialtyInput): Promise<AdminSpecialty> {
    return parseAdminSpecialty(await request(`/api/backend/specialites/${id}`, {
        method: 'PUT',
        body: JSON.stringify(input),
    }))
}

export async function deleteAdminSpecialty(id: number): Promise<void> {
    await request(`/api/backend/specialites/${id}`, {method: 'DELETE'})
}

export async function createAdminUser(input: CreateAdminUserInput): Promise<AdminUser> {
    return parseAdminUser(await request('/api/backend/utilisateurs', {
        method: 'POST',
        body: JSON.stringify(input),
    }))
}

export async function getAdminUserForEdit(
    id: number,
    signal?: AbortSignal,
): Promise<AdminUserEditData> {
    return parseAdminUserEditData(await request(`/api/backend/utilisateurs/${id}/edition`, {signal}))
}

export async function updateAdminUser(
    id: number,
    input: UpdateAdminUserInput,
): Promise<AdminUserEditData> {
    return parseAdminUserEditData(await request(`/api/backend/utilisateurs/${id}/edition`, {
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
