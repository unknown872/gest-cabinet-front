'use client'

import {useEffect, useState} from 'react'
import {Mail, Phone, Search, Users} from 'lucide-react'

import {Alert} from '@/components/ui/alert'
import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'
import {Skeleton} from '@/components/ui/skeleton'
import {unwrapApiResponse} from '@/lib/api-response'
import {ApiError} from '@/lib/availability'
import type {PatientGenre} from '@/lib/consultations'

type SecretaryPatient = {
    id: number
    codePatient: string | null
    nom: string
    prenom: string
    genre: PatientGenre | null
    dateNaissance: string | null
    telephone: string | null
    email: string | null
    actif: boolean
}

function formatBirthAndAge(isoDate: string | null): string {
    if (!isoDate) return '—'
    const [year, month, day] = isoDate.split('-').map(Number)
    if (!year || !month || !day) return isoDate
    const now = new Date()
    let age = now.getFullYear() - year
    const passed =
        now.getMonth() + 1 > month ||
        (now.getMonth() + 1 === month && now.getDate() >= day)
    if (!passed) age -= 1
    return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year} (${Math.max(age, 0)} ans)`
}

async function listSecretaryPatients(): Promise<SecretaryPatient[]> {
    let response: Response
    try {
        response = await fetch('/api/backend/patients/secretaire', {
            headers: {Accept: 'application/json'},
            cache: 'no-store',
        })
    } catch {
        throw new ApiError('Impossible de contacter le serveur. Veuillez réessayer plus tard.', 0)
    }
    if (!response.ok) {
        let message = 'Impossible de charger la liste des patients.'
        try {
            const body: unknown = await response.json()
            if (typeof body === 'object' && body !== null && 'message' in body) {
                const {message: msg} = body as {message: unknown}
                if (typeof msg === 'string' && msg.trim()) message = msg
            }
        } catch {
            // ignore
        }
        throw new ApiError(message, response.status)
    }
    const body: unknown = unwrapApiResponse(await response.json())
    if (!Array.isArray(body)) {
        throw new ApiError('La réponse du serveur est invalide.', response.status)
    }
    return body as SecretaryPatient[]
}

export function SecretariatPatients() {
    const [patients, setPatients] = useState<SecretaryPatient[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [loadError, setLoadError] = useState('')
    const [searchQuery, setSearchQuery] = useState('')

    async function loadData() {
        setIsLoading(true)
        setLoadError('')
        try {
            const list = await listSecretaryPatients()
            setPatients(list.filter((item) => item != null))
        } catch (error) {
            setLoadError(
                error instanceof ApiError
                    ? error.message
                    : 'Une erreur est survenue. Veuillez réessayer.',
            )
        } finally {
            setIsLoading(false)
        }
    }

    useEffect(() => {
        void loadData()
    }, [])

    const query = searchQuery.trim().toLowerCase()
    const filtered = query
        ? patients.filter((p) => {
              const haystack = [
                  p.prenom,
                  p.nom,
                  p.codePatient ?? '',
                  p.telephone ?? '',
                  p.email ?? '',
              ]
                  .join(' ')
                  .toLowerCase()
              return haystack.includes(query)
          })
        : patients

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-[#183b50]">
                        Patients
                    </h1>
                    <p className="mt-1.5 text-sm text-[#78909c]">
                        Annuaire des patients enregistrés au cabinet médical.
                    </p>
                </div>
                {!isLoading && !loadError && (
                    <span className="inline-flex items-center rounded-full bg-[#e4f6f4] px-3.5 py-1.5 text-xs font-bold text-[#0b898a]">
                        {patients.length} patient{patients.length > 1 ? 's' : ''}
                    </span>
                )}
            </div>

            {isLoading ? (
                <div className="space-y-4" aria-busy="true" aria-label="Chargement des patients">
                    <Skeleton className="h-10 max-w-md" />
                    <Skeleton className="h-80" />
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
                    <div className="relative max-w-md">
                        <Search
                            size={16}
                            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#90a3ae]"
                            aria-hidden="true"
                        />
                        <Input
                            type="search"
                            value={searchQuery}
                            onChange={(event) => setSearchQuery(event.target.value)}
                            placeholder="Rechercher par nom, code patient, téléphone ou email…"
                            className="pl-10"
                        />
                    </div>

                    {filtered.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-[#d9e4e7] bg-white p-10 text-center">
                            <Users
                                className="mx-auto text-[#8299a1]"
                                size={32}
                                aria-hidden="true"
                            />
                            <p className="mt-3 text-base font-bold text-[#183b50]">
                                {patients.length === 0
                                    ? 'Aucun patient enregistré'
                                    : 'Aucun patient ne correspond à votre recherche'}
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto rounded-2xl border border-[#e7eef0] bg-white shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                            <table className="w-full min-w-[740px] border-collapse text-left">
                                <thead>
                                    <tr className="border-b border-[#edf2f4] bg-[#f8fbfc] text-[11px] font-bold uppercase tracking-wider text-[#6e8794]">
                                        <th className="px-6 py-3.5">Patient</th>
                                        <th className="px-4 py-3.5">Code</th>
                                        <th className="px-4 py-3.5">Naissance / Âge</th>
                                        <th className="px-4 py-3.5">Coordonnées</th>
                                        <th className="px-6 py-3.5 text-right">Statut</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#edf2f4] text-sm">
                                    {filtered.map((patient) => (
                                        <tr
                                            key={patient.id}
                                            className="transition-colors hover:bg-[#fcfdfe]"
                                        >
                                            <td className="px-6 py-4">
                                                <p className="font-bold text-[#183b50]">
                                                    {patient.prenom} {patient.nom}
                                                </p>
                                                <p className="text-xs text-[#78909c]">
                                                    {patient.genre === 'FEMININ'
                                                        ? 'Féminin'
                                                        : patient.genre === 'MASCULIN'
                                                          ? 'Masculin'
                                                          : '—'}
                                                </p>
                                            </td>
                                            <td className="px-4 py-4 font-semibold text-[#0e8b8c]">
                                                {patient.codePatient ?? '—'}
                                            </td>
                                            <td className="px-4 py-4 text-[#5f7a86]">
                                                {formatBirthAndAge(patient.dateNaissance)}
                                            </td>
                                            <td className="px-4 py-4 text-xs text-[#5f7a86]">
                                                <div className="flex flex-col gap-1">
                                                    {patient.telephone && (
                                                        <span className="inline-flex items-center gap-1.5">
                                                            <Phone size={12} aria-hidden="true" />
                                                            {patient.telephone}
                                                        </span>
                                                    )}
                                                    {patient.email && (
                                                        <span className="inline-flex items-center gap-1.5 text-[#78909c]">
                                                            <Mail size={12} aria-hidden="true" />
                                                            {patient.email}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-6 py-4 text-right">
                                                <span
                                                    className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                                                        patient.actif
                                                            ? 'bg-[#dcfce7] text-[#15803d]'
                                                            : 'bg-red-50 text-red-700'
                                                    }`}
                                                >
                                                    {patient.actif ? 'Actif' : 'Inactif'}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </>
            )}
        </div>
    )
}
