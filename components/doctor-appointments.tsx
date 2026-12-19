'use client'

import {useEffect, useState} from 'react'
import {useRouter} from 'next/navigation'
import {CalendarDays, Check, Clock3, Play, XCircle} from 'lucide-react'

import {Alert} from '@/components/ui/alert'
import {Button} from '@/components/ui/button'
import {Skeleton} from '@/components/ui/skeleton'
import {unwrapApiResponse} from '@/lib/api-response'
import {ApiError, toHourMinute} from '@/lib/availability'
import {
    listDoctorConfirmedAppointments,
    listDoctorPendingAppointments,
    startConsultation,
    type DoctorConfirmedAppointment,
} from '@/lib/consultations'

type Tab = 'confirmed' | 'pending'

const fullDateFormatter = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
})

function capitalize(value: string): string {
    return value ? value.charAt(0).toUpperCase() + value.slice(1) : value
}

function formatDate(isoDateTime: string): string {
    const parsed = new Date(isoDateTime)
    if (Number.isNaN(parsed.getTime())) return isoDateTime
    return capitalize(fullDateFormatter.format(parsed))
}

function formatTime(isoDateTime: string): string {
    const timePart = isoDateTime.split('T')[1] ?? ''
    return timePart ? toHourMinute(timePart) : '—'
}

function errorMessage(error: unknown): string {
    return error instanceof ApiError
        ? error.message
        : 'Une erreur est survenue. Veuillez réessayer.'
}

async function patchAppointment(
    url: string,
): Promise<DoctorConfirmedAppointment> {
    const response = await fetch(url, {
        method: 'PATCH',
        headers: {Accept: 'application/json'},
    })
    if (!response.ok) {
        let message = 'Une erreur est survenue. Veuillez réessayer.'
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
    return body as DoctorConfirmedAppointment
}

export function DoctorAppointments() {
    const router = useRouter()

    const [confirmed, setConfirmed] = useState<DoctorConfirmedAppointment[]>([])
    const [pending, setPending] = useState<DoctorConfirmedAppointment[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [loadError, setLoadError] = useState('')
    const [actionError, setActionError] = useState('')
    const [statusMessage, setStatusMessage] = useState('')

    const [activeTab, setActiveTab] = useState<Tab>('confirmed')
    const [busyId, setBusyId] = useState<number | null>(null)

    async function loadData() {
        setIsLoading(true)
        setLoadError('')
        try {
            const [loadedConfirmed, loadedPending] = await Promise.all([
                listDoctorConfirmedAppointments(),
                listDoctorPendingAppointments(),
            ])
            setConfirmed(loadedConfirmed.filter((item) => item != null))
            setPending(loadedPending.filter((item) => item != null))
        } catch (error) {
            setLoadError(errorMessage(error))
        } finally {
            setIsLoading(false)
        }
    }

    useEffect(() => {
        void loadData()
    }, [])

    async function handleConfirm(rdv: DoctorConfirmedAppointment) {
        setBusyId(rdv.id)
        setActionError('')
        setStatusMessage('')
        try {
            const updated = await patchAppointment(
                `/api/backend/rendez-vous/${rdv.id}/confirmer`,
            )
            setPending((cur) => cur.filter((item) => item.id !== rdv.id))
            setConfirmed((cur) => [updated, ...cur])
            setStatusMessage(
                `Rendez-vous avec ${rdv.prenomPatient} ${rdv.nomPatient} confirmé.`,
            )
        } catch (error) {
            setActionError(errorMessage(error))
        } finally {
            setBusyId(null)
        }
    }

    async function handleCancel(rdv: DoctorConfirmedAppointment) {
        setBusyId(rdv.id)
        setActionError('')
        setStatusMessage('')
        try {
            await patchAppointment(
                `/api/backend/rendez-vous/secretaire/${rdv.id}/annuler`,
            )
            setPending((cur) => cur.filter((item) => item.id !== rdv.id))
            setConfirmed((cur) => cur.filter((item) => item.id !== rdv.id))
            setStatusMessage(
                `Rendez-vous avec ${rdv.prenomPatient} ${rdv.nomPatient} annulé.`,
            )
        } catch (error) {
            setActionError(errorMessage(error))
        } finally {
            setBusyId(null)
        }
    }

    async function handleStartConsultation(rdv: DoctorConfirmedAppointment) {
        setBusyId(rdv.id)
        setActionError('')
        try {
            const created = await startConsultation(rdv.id)
            router.push(`/medecin/consultations?consultationId=${created.id}`)
        } catch (error) {
            setActionError(errorMessage(error))
            setBusyId(null)
        }
    }

    const displayed = (activeTab === 'confirmed' ? confirmed : pending).sort((a, b) =>
        a.dateHeure.localeCompare(b.dateHeure),
    )

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#183b50]">
                    Mes rendez-vous
                </h1>
                <p className="mt-1.5 text-sm text-[#78909c]">
                    Consultez vos rendez-vous confirmés, validez les demandes en attente et
                    démarrez vos consultations.
                </p>
            </div>

            {isLoading ? (
                <div
                    className="space-y-4"
                    aria-busy="true"
                    aria-label="Chargement des rendez-vous"
                >
                    <Skeleton className="h-10 max-w-xs" />
                    <Skeleton className="h-72" />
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
                    {statusMessage && (
                        <div
                            role="status"
                            className="flex items-center justify-between rounded-xl border border-[#bbf7d0] bg-[#dcfce7]/70 px-4 py-3 text-xs font-semibold text-[#15803d]"
                        >
                            <span>{statusMessage}</span>
                            <button
                                type="button"
                                onClick={() => setStatusMessage('')}
                                className="ml-4 text-xs underline"
                            >
                                Fermer
                            </button>
                        </div>
                    )}

                    {actionError && <Alert>{actionError}</Alert>}

                    <div className="flex gap-6 border-b border-[#e7eef0]">
                        <button
                            type="button"
                            onClick={() => setActiveTab('confirmed')}
                            className={`pb-3 text-xs font-semibold transition-colors ${
                                activeTab === 'confirmed'
                                    ? 'border-b-2 border-[#0e8b8c] text-[#0e8b8c]'
                                    : 'text-[#78909c] hover:text-[#183b50]'
                            }`}
                        >
                            Confirmés ({confirmed.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveTab('pending')}
                            className={`pb-3 text-xs font-semibold transition-colors ${
                                activeTab === 'pending'
                                    ? 'border-b-2 border-[#0e8b8c] text-[#0e8b8c]'
                                    : 'text-[#78909c] hover:text-[#183b50]'
                            }`}
                        >
                            À confirmer ({pending.length})
                        </button>
                    </div>

                    {displayed.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-[#d9e4e7] bg-white p-10 text-center">
                            <CalendarDays
                                className="mx-auto text-[#8299a1]"
                                size={32}
                                aria-hidden="true"
                            />
                            <p className="mt-3 text-base font-bold text-[#183b50]">
                                {activeTab === 'confirmed'
                                    ? 'Aucun rendez-vous confirmé'
                                    : 'Aucun rendez-vous en attente de confirmation'}
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto rounded-2xl border border-[#e7eef0] bg-white shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                            <table className="w-full min-w-[680px] border-collapse text-left">
                                <thead>
                                    <tr className="border-b border-[#edf2f4] bg-[#f8fbfc] text-[11px] font-bold uppercase tracking-wider text-[#6e8794]">
                                        <th className="px-6 py-3.5">Date</th>
                                        <th className="px-4 py-3.5">Heure</th>
                                        <th className="px-4 py-3.5">Patient</th>
                                        <th className="px-4 py-3.5">Motif</th>
                                        <th className="px-6 py-3.5 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#edf2f4] text-sm">
                                    {displayed.map((rdv) => {
                                        const isBusy = busyId === rdv.id
                                        return (
                                            <tr
                                                key={rdv.id}
                                                className="transition-colors hover:bg-[#fcfdfe]"
                                            >
                                                <td className="px-6 py-4 font-bold text-[#183b50]">
                                                    {formatDate(rdv.dateHeure)}
                                                </td>
                                                <td className="px-4 py-4 font-semibold text-[#0e8b8c]">
                                                    <span className="inline-flex items-center gap-1.5">
                                                        <Clock3 size={14} aria-hidden="true" />
                                                        {formatTime(rdv.dateHeure)}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-4 font-bold text-[#183b50]">
                                                    {rdv.prenomPatient} {rdv.nomPatient}
                                                </td>
                                                <td className="px-4 py-4 text-[#5f7a86]">
                                                    {rdv.motif || 'Consultation médicale'}
                                                </td>
                                                <td className="px-6 py-4 text-right">
                                                    <div className="inline-flex items-center gap-2">
                                                        {activeTab === 'pending' ? (
                                                            <Button
                                                                size="sm"
                                                                disabled={isBusy}
                                                                onClick={() =>
                                                                    void handleConfirm(rdv)
                                                                }
                                                            >
                                                                <Check
                                                                    size={13}
                                                                    aria-hidden="true"
                                                                />
                                                                Confirmer
                                                            </Button>
                                                        ) : (
                                                            <Button
                                                                size="sm"
                                                                disabled={isBusy}
                                                                onClick={() =>
                                                                    void handleStartConsultation(
                                                                        rdv,
                                                                    )
                                                                }
                                                            >
                                                                <Play
                                                                    size={13}
                                                                    aria-hidden="true"
                                                                />
                                                                Démarrer
                                                            </Button>
                                                        )}
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            disabled={isBusy}
                                                            className="border-red-200 bg-white text-red-600 hover:border-red-300 hover:bg-red-50"
                                                            onClick={() => void handleCancel(rdv)}
                                                        >
                                                            <XCircle
                                                                size={13}
                                                                aria-hidden="true"
                                                            />
                                                            Annuler
                                                        </Button>
                                                    </div>
                                                </td>
                                            </tr>
                                        )
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </>
            )}
        </div>
    )
}
