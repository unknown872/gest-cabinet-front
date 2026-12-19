import {unwrapApiResponse} from '@/lib/api-response'
import type {UserRole} from '@/lib/auth'

export type ProfileData = {
    nom: string
    prenom: string
    email: string
    telephone: string
    genre: 'MASCULIN' | 'FEMININ'
    adresse: string
    dateNaissance: string
    role: UserRole
    numSecuSocial: string | null
    signatureNumerique: string | null
    specialiteIds: number[]
}

export type ProfileUpdateInput = Pick<
    ProfileData,
    'nom' | 'prenom' | 'telephone' | 'genre' | 'adresse' | 'dateNaissance'
> & {
    numSecuSocial?: string
    signatureNumerique?: string
    specialiteIds?: number[]
}

export type ProfileSpecialty = {
    id: number
    libelle: string
}

export class ProfileApiError extends Error {
    constructor(message: string) {
        super(message)
        this.name = 'ProfileApiError'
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

async function request(path: string, init?: RequestInit): Promise<unknown> {
    let response: Response
    try {
        response = await fetch(path, {
            ...init,
            headers: {
                Accept: 'application/json',
                ...(init?.body ? {'Content-Type': 'application/json'} : {}),
            },
            cache: 'no-store',
        })
    } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') throw error
        throw new ProfileApiError('Impossible de contacter le serveur. Veuillez réessayer plus tard.')
    }

    if (!response.ok) {
        let message = 'Une erreur est survenue. Veuillez réessayer.'
        try {
            const body: unknown = await response.json()
            if (isRecord(body) && typeof body.message === 'string' && body.message) message = body.message
        } catch {
            // Some API errors may not include a JSON body.
        }
        throw new ProfileApiError(message)
    }

    if (response.status === 204) return null

    try {
        return unwrapApiResponse(await response.json())
    } catch {
        throw new ProfileApiError('La réponse du serveur est invalide.')
    }
}

function parseProfile(value: unknown): ProfileData {
    if (!isRecord(value)) throw new ProfileApiError('La réponse du serveur est invalide.')
    const role = typeof value.role === 'string' ? ROLE_MAP[value.role] : undefined
    if (
        typeof value.nom !== 'string'
        || typeof value.prenom !== 'string'
        || typeof value.email !== 'string'
        || typeof value.telephone !== 'string'
        || (value.genre !== 'MASCULIN' && value.genre !== 'FEMININ')
        || typeof value.adresse !== 'string'
        || typeof value.dateNaissance !== 'string'
        || !role
        || !isNumberArray(value.specialiteIds)
    ) {
        throw new ProfileApiError('La réponse du serveur est invalide.')
    }

    return {
        nom: value.nom,
        prenom: value.prenom,
        email: value.email,
        telephone: value.telephone,
        genre: value.genre,
        adresse: value.adresse,
        dateNaissance: value.dateNaissance,
        role,
        numSecuSocial: typeof value.numSecuSocial === 'string' ? value.numSecuSocial : null,
        signatureNumerique: typeof value.signatureNumerique === 'string' ? value.signatureNumerique : null,
        specialiteIds: value.specialiteIds,
    }
}

export async function getMyProfile(signal?: AbortSignal): Promise<ProfileData> {
    return parseProfile(await request('/api/backend/profile', {signal}))
}

export async function updateMyProfile(input: ProfileUpdateInput): Promise<ProfileData> {
    return parseProfile(await request('/api/backend/profile', {
        method: 'PUT',
        body: JSON.stringify(input),
    }))
}

export async function listProfileSpecialties(signal?: AbortSignal): Promise<ProfileSpecialty[]> {
    const body = await request('/api/backend/specialites/options', {signal})
    if (!Array.isArray(body)) throw new ProfileApiError('La liste des spécialités est invalide.')
    return body.map((item) => {
        if (!isRecord(item) || typeof item.id !== 'number' || typeof item.libelle !== 'string') {
            throw new ProfileApiError('La liste des spécialités est invalide.')
        }
        return {id: item.id, libelle: item.libelle}
    })
}
