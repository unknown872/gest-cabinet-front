'use client'

import {useEffect, useMemo, useState} from 'react'
import {CalendarDays, Download, FileText, Pill, RefreshCw} from 'lucide-react'
import {Alert} from '@/components/ui/alert'
import {Button} from '@/components/ui/button'
import {Skeleton} from '@/components/ui/skeleton'
import {ApiError} from '@/lib/availability'
import {
    decodeDosageAndPosologie,
    getPrescriptionPdfUrl,
    listMyPrescriptions,
    type Prescription,
} from '@/lib/prescriptions'

type PrescriptionFilter = 'TOUTES' | 'EN_COURS' | 'EXPIREES'

const FILTERS: {value: PrescriptionFilter; label: string}[] = [
    {value: 'TOUTES', label: 'Toutes'},
    {value: 'EN_COURS', label: 'En cours'},
    {value: 'EXPIREES', label: 'Expirées'},
]

function formatDate(value: string | null | undefined): string {
    if (!value) return 'Non renseignée'
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return 'Non renseignée'
    return new Intl.DateTimeFormat('fr-FR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        ...(value.includes('T') ? {hour: '2-digit', minute: '2-digit'} : {}),
    }).format(date)
}

function isExpired(expiration: string | null): boolean {
    if (!expiration) return false
    const today = new Date()
    const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    return expiration.slice(0, 10) < todayIso
}

function getErrorMessage(error: unknown): string {
    return error instanceof ApiError
        ? error.message
        : 'Une erreur est survenue pendant le chargement de vos prescriptions.'
}

function PrescriptionCard({prescription}: {prescription: Prescription}) {
    const expired = isExpired(prescription.dateExpiration)

    return (
        <article className="rounded-2xl border border-[#e7eef0] bg-white p-5 shadow-[0_4px_18px_rgba(30,76,95,0.03)] sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e6f6f5] text-[#0e8b8c]">
                        <FileText size={19} aria-hidden="true"/>
                    </div>
                    <div>
                        <h2 className="font-bold text-[#183b50]">Ordonnance #{prescription.id}</h2>
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-[#78909c]">
                            <CalendarDays size={13} aria-hidden="true"/>
                            Émise le {formatDate(prescription.dateEmission)}
                        </p>
                    </div>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    expired ? 'bg-slate-100 text-slate-600' : 'bg-emerald-50 text-emerald-700'
                }`}>
                    {expired ? 'Expirée' : 'Valide'}
                </span>
            </div>

            {(prescription.prenomMedecin || prescription.nomMedecin) && (
                <p className="mt-4 text-sm text-[#5f7a86]">
                    Prescrite par <span className="font-semibold text-[#23465b]">
                        Dr. {[prescription.prenomMedecin, prescription.nomMedecin].filter(Boolean).join(' ')}
                    </span>
                    {prescription.specialiteMedecin ? ` • ${prescription.specialiteMedecin}` : ''}
                </p>
            )}

            <div className="mt-5">
                <h3 className="flex items-center gap-2 text-sm font-bold text-[#23465b]">
                    <Pill size={16} className="text-[#0e8b8c]" aria-hidden="true"/>
                    Médicaments prescrits
                </h3>
                {prescription.lignes.length === 0 ? (
                    <p className="mt-3 rounded-xl bg-[#f7fafb] p-4 text-sm text-[#78909c]">
                        Aucun médicament renseigné sur cette ordonnance.
                    </p>
                ) : (
                    <div className="mt-3 divide-y divide-[#edf2f2] rounded-xl border border-[#edf2f2]">
                        {prescription.lignes.map((line) => {
                            const {dosage, posologie} = decodeDosageAndPosologie(line.posologie)
                            return (
                                <div key={line.id} className="p-4">
                                    <p className="font-semibold text-[#183b50]">{line.medicament}</p>
                                    <dl className="mt-2 grid gap-x-5 gap-y-2 text-sm sm:grid-cols-2">
                                        <div>
                                            <dt className="text-xs text-[#8299a1]">Dosage</dt>
                                            <dd className="mt-0.5 text-[#45616e]">{dosage}</dd>
                                        </div>
                                        <div>
                                            <dt className="text-xs text-[#8299a1]">Voie / posologie</dt>
                                            <dd className="mt-0.5 text-[#45616e]">{posologie}</dd>
                                        </div>
                                        {line.dureeTraitement && (
                                            <div>
                                                <dt className="text-xs text-[#8299a1]">Durée</dt>
                                                <dd className="mt-0.5 text-[#45616e]">{line.dureeTraitement}</dd>
                                            </div>
                                        )}
                                        {line.instructions && (
                                            <div>
                                                <dt className="text-xs text-[#8299a1]">Instructions</dt>
                                                <dd className="mt-0.5 whitespace-pre-wrap text-[#45616e]">{line.instructions}</dd>
                                            </div>
                                        )}
                                    </dl>
                                </div>
                            )
                        })}
                    </div>
                )}
            </div>

            {prescription.instructionsGenerales && (
                <div className="mt-4 rounded-xl bg-[#f7fafb] p-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#8299a1]">
                        Recommandations du médecin
                    </p>
                    <p className="mt-1.5 whitespace-pre-wrap text-sm leading-6 text-[#45616e]">
                        {prescription.instructionsGenerales}
                    </p>
                </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#edf2f2] pt-4">
                <p className="text-xs text-[#78909c]">
                    {prescription.dateExpiration
                        ? `Valable jusqu’au ${formatDate(prescription.dateExpiration)}`
                        : 'Aucune date d’expiration indiquée'}
                </p>
                <a
                    href={getPrescriptionPdfUrl(prescription.id)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg bg-[#0e8b8c] px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-[#0a7778]"
                >
                    <Download size={15} aria-hidden="true"/>
                    Télécharger l&apos;ordonnance
                </a>
            </div>
        </article>
    )
}

export function PatientPrescriptions() {
    const [prescriptions, setPrescriptions] = useState<Prescription[]>([])
    const [filter, setFilter] = useState<PrescriptionFilter>('TOUTES')
    const [isLoading, setIsLoading] = useState(true)
    const [loadError, setLoadError] = useState('')

    async function loadPrescriptions() {
        setIsLoading(true)
        setLoadError('')
        try {
            const result = await listMyPrescriptions()
            setPrescriptions(result.filter((prescription) => prescription != null))
        } catch (error) {
            setLoadError(getErrorMessage(error))
        } finally {
            setIsLoading(false)
        }
    }

    useEffect(() => {
        void loadPrescriptions()
    }, [])

    const counts = useMemo(() => ({
        TOUTES: prescriptions.length,
        EN_COURS: prescriptions.filter((prescription) => !isExpired(prescription.dateExpiration)).length,
        EXPIREES: prescriptions.filter((prescription) => isExpired(prescription.dateExpiration)).length,
    }), [prescriptions])

    const filteredPrescriptions = useMemo(() => {
        const filtered = prescriptions.filter((prescription) => {
            if (filter === 'TOUTES') return true
            return filter === 'EXPIREES'
                ? isExpired(prescription.dateExpiration)
                : !isExpired(prescription.dateExpiration)
        })
        return [...filtered].sort((left, right) =>
            (right.dateEmission ?? '').localeCompare(left.dateEmission ?? ''),
        )
    }, [filter, prescriptions])

    return (
        <div className="space-y-6">
            <header className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <p className="text-sm font-semibold text-[#0e8b8c]">Mon suivi santé</p>
                    <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#183b50]">
                        Mes prescriptions
                    </h1>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-[#78909c]">
                        Consultez vos ordonnances validées, les traitements prescrits et téléchargez vos documents.
                    </p>
                </div>
                <Button variant="outline" onClick={() => void loadPrescriptions()} disabled={isLoading}>
                    <RefreshCw size={15} aria-hidden="true"/>
                    Actualiser
                </Button>
            </header>

            {loadError && (
                <div className="space-y-3">
                    <Alert>{loadError}</Alert>
                    <Button variant="outline" onClick={() => void loadPrescriptions()} disabled={isLoading}>
                        Réessayer
                    </Button>
                </div>
            )}

            <div className="flex flex-wrap gap-2 border-b border-[#e7eef0] pb-3" aria-label="Filtrer les prescriptions">
                {FILTERS.map((item) => (
                    <button
                        key={item.value}
                        type="button"
                        onClick={() => setFilter(item.value)}
                        aria-pressed={filter === item.value}
                        className={`rounded-full px-3.5 py-2 text-sm font-semibold transition ${
                            filter === item.value
                                ? 'bg-[#0e8b8c] text-white'
                                : 'bg-white text-[#617d89] hover:bg-[#eff8f7]'
                        }`}
                    >
                        {item.label}
                        <span className={`ml-2 text-xs ${filter === item.value ? 'text-white/75' : 'text-[#91a5ad]'}`}>
                            {counts[item.value]}
                        </span>
                    </button>
                ))}
            </div>

            {isLoading ? (
                <div className="space-y-4" aria-label="Chargement des prescriptions">
                    {[1, 2, 3].map((item) => (
                        <div key={item} className="rounded-2xl border border-[#e7eef0] bg-white p-6">
                            <Skeleton className="h-5 w-56"/>
                            <Skeleton className="mt-3 h-4 w-40"/>
                            <Skeleton className="mt-6 h-24 w-full"/>
                        </div>
                    ))}
                </div>
            ) : filteredPrescriptions.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#d9e4e7] bg-white px-6 py-12 text-center">
                    <FileText className="mx-auto text-[#8299a1]" size={34} aria-hidden="true"/>
                    <h2 className="mt-3 text-base font-bold text-[#183b50]">
                        {prescriptions.length === 0
                            ? 'Aucune ordonnance validée pour le moment'
                            : 'Aucune ordonnance dans cette catégorie'}
                    </h2>
                    <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#78909c]">
                        {prescriptions.length === 0
                            ? 'Les prescriptions validées par votre médecin apparaîtront ici.'
                            : 'Essayez un autre filtre pour consulter vos ordonnances.'}
                    </p>
                </div>
            ) : (
                <div className="space-y-4">
                    {filteredPrescriptions.map((prescription) => (
                        <PrescriptionCard key={prescription.id} prescription={prescription}/>
                    ))}
                </div>
            )}
        </div>
    )
}
