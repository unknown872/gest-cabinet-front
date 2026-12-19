'use client'

import {useEffect, useMemo, useState} from 'react'
import {CalendarDays, Download, FileText, FlaskConical, RefreshCw} from 'lucide-react'
import {Alert} from '@/components/ui/alert'
import {Button} from '@/components/ui/button'
import {Skeleton} from '@/components/ui/skeleton'
import {
    listMyExams,
    resolveExamResultFileUrl,
    type ExamRequest,
} from '@/lib/examens'
import {ApiError} from '@/lib/availability'

type ExamFilter = 'TOUS' | 'EN_COURS' | 'TERMINE' | 'ANNULE'

const FILTERS: {value: ExamFilter; label: string}[] = [
    {value: 'TOUS', label: 'Tous'},
    {value: 'EN_COURS', label: 'En cours'},
    {value: 'TERMINE', label: 'Résultats disponibles'},
    {value: 'ANNULE', label: 'Annulés'},
]

function formatDate(value: string | null | undefined): string {
    if (!value) return 'Date non renseignée'
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return 'Date non renseignée'
    return new Intl.DateTimeFormat('fr-FR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        ...(value.includes('T') ? {hour: '2-digit', minute: '2-digit'} : {}),
    }).format(date)
}

function getStatus(exam: ExamRequest): {label: string; className: string} {
    if (exam.statut === 'ANNULE') return {label: 'Annulé', className: 'bg-red-50 text-red-700'}
    if (exam.statut === 'TERMINE' && exam.resultat?.valide) {
        return {label: 'Résultat disponible', className: 'bg-emerald-50 text-emerald-700'}
    }
    if (exam.statut === 'TERMINE') return {label: 'Résultat en validation', className: 'bg-amber-50 text-amber-700'}
    if (exam.statut === 'EN_COURS') return {label: 'En cours', className: 'bg-primary-soft text-secondary-foreground'}
    return {label: 'En attente', className: 'bg-amber-50 text-amber-700'}
}

function getErrorMessage(error: unknown): string {
    return error instanceof ApiError
        ? error.message
        : 'Une erreur est survenue pendant le chargement de vos examens.'
}

function ExamCard({exam}: {exam: ExamRequest}) {
    const status = getStatus(exam)
    const validatedResult = exam.resultat?.valide ? exam.resultat : null
    const resultFileUrl = validatedResult
        ? resolveExamResultFileUrl(exam.id, validatedResult.fichierJointUrl)
        : null

    return (
        <article className="rounded-2xl border border-[#e7eef0] bg-white p-5 shadow-[0_4px_18px_rgba(30,76,95,0.03)] sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e6f6f5] text-[#0e8b8c]">
                        <FlaskConical size={19} aria-hidden="true"/>
                    </div>
                    <div className="min-w-0">
                        <h2 className="font-bold text-[#183b50]">{exam.typeExamen}</h2>
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-[#78909c]">
                            <CalendarDays size={13} aria-hidden="true"/>
                            Demandé le {formatDate(exam.dateDemande)}
                        </p>
                    </div>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${status.className}`}>
                    {status.label}
                </span>
            </div>

            {exam.prenomMedecin || exam.nomMedecin ? (
                <p className="mt-4 text-sm text-[#5f7a86]">
                    Prescrit par <span className="font-semibold text-[#23465b]">
                        Dr. {[exam.prenomMedecin, exam.nomMedecin].filter(Boolean).join(' ')}
                    </span>
                </p>
            ) : null}

            {exam.consignes && (
                <div className="mt-4 rounded-xl bg-[#f7fafb] p-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#8299a1]">
                        Consignes
                    </p>
                    <p className="mt-1.5 whitespace-pre-wrap text-sm leading-6 text-[#45616e]">
                        {exam.consignes}
                    </p>
                </div>
            )}

            {validatedResult ? (
                <section className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50/50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="flex items-center gap-2 text-sm font-bold text-[#176b50]">
                            <FileText size={16} aria-hidden="true"/>
                            Résultat validé
                        </h3>
                        <span className="text-xs text-[#66877b]">
                            {formatDate(validatedResult.dateValidation ?? validatedResult.dateResultat)}
                        </span>
                    </div>
                    {validatedResult.compteRendu && (
                        <div className="mt-4">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-[#66877b]">
                                Compte rendu
                            </p>
                            <p className="mt-1.5 whitespace-pre-wrap text-sm leading-6 text-[#23465b]">
                                {validatedResult.compteRendu}
                            </p>
                        </div>
                    )}
                    {validatedResult.valeursAnalyse && (
                        <div className="mt-4">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-[#66877b]">
                                Valeurs d&apos;analyse
                            </p>
                            <p className="mt-1.5 whitespace-pre-wrap text-sm leading-6 text-[#23465b]">
                                {validatedResult.valeursAnalyse}
                            </p>
                        </div>
                    )}
                    {resultFileUrl && (
                        <a
                            href={resultFileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-4 inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold text-[#087e62] transition hover:bg-emerald-50"
                        >
                            <Download size={15} aria-hidden="true"/>
                            Consulter le document
                        </a>
                    )}
                </section>
            ) : exam.statut === 'TERMINE' && exam.resultat ? (
                <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
                    Le résultat est en attente de validation par le médecin. Il sera visible ici une fois validé.
                </p>
            ) : null}
        </article>
    )
}

export function PatientExams() {
    const [exams, setExams] = useState<ExamRequest[]>([])
    const [filter, setFilter] = useState<ExamFilter>('TOUS')
    const [isLoading, setIsLoading] = useState(true)
    const [loadError, setLoadError] = useState('')

    async function loadExams() {
        setIsLoading(true)
        setLoadError('')
        try {
            const result = await listMyExams()
            setExams(result.filter((exam) => exam != null))
        } catch (error) {
            setLoadError(getErrorMessage(error))
        } finally {
            setIsLoading(false)
        }
    }

    useEffect(() => {
        void loadExams()
    }, [])

    const counts = useMemo(() => ({
        TOUS: exams.length,
        EN_COURS: exams.filter((exam) => exam.statut === 'EN_ATTENTE' || exam.statut === 'EN_COURS').length,
        TERMINE: exams.filter((exam) => exam.statut === 'TERMINE').length,
        ANNULE: exams.filter((exam) => exam.statut === 'ANNULE').length,
    }), [exams])

    const filteredExams = useMemo(() => {
        const filtered = filter === 'TOUS'
            ? exams
            : exams.filter((exam) => filter === 'EN_COURS'
                ? exam.statut === 'EN_ATTENTE' || exam.statut === 'EN_COURS'
                : exam.statut === filter)
        return [...filtered].sort((left, right) => right.dateDemande.localeCompare(left.dateDemande))
    }, [exams, filter])

    return (
        <div className="space-y-6">
            <header className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <p className="text-sm font-semibold text-[#0e8b8c]">Mon suivi santé</p>
                    <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#183b50]">
                        Mes examens
                    </h1>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-[#78909c]">
                        Retrouvez les examens prescrits, leur état d&apos;avancement et les résultats validés par votre médecin.
                    </p>
                </div>
                <Button variant="outline" onClick={() => void loadExams()} disabled={isLoading}>
                    <RefreshCw size={15} aria-hidden="true"/>
                    Actualiser
                </Button>
            </header>

            {loadError && (
                <div className="space-y-3">
                    <Alert>{loadError}</Alert>
                    <Button variant="outline" onClick={() => void loadExams()} disabled={isLoading}>
                        Réessayer
                    </Button>
                </div>
            )}

            <div className="flex flex-wrap gap-2 border-b border-[#e7eef0] pb-3" aria-label="Filtrer les examens">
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
                <div className="space-y-4" aria-label="Chargement des examens">
                    {[1, 2, 3].map((item) => (
                        <div key={item} className="rounded-2xl border border-[#e7eef0] bg-white p-6">
                            <Skeleton className="h-5 w-56"/>
                            <Skeleton className="mt-3 h-4 w-40"/>
                            <Skeleton className="mt-6 h-20 w-full"/>
                        </div>
                    ))}
                </div>
            ) : filteredExams.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#d9e4e7] bg-white px-6 py-12 text-center">
                    <FlaskConical className="mx-auto text-[#8299a1]" size={34} aria-hidden="true"/>
                    <h2 className="mt-3 text-base font-bold text-[#183b50]">
                        {exams.length === 0 ? 'Aucun examen pour le moment' : 'Aucun examen dans cette catégorie'}
                    </h2>
                    <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#78909c]">
                        {exams.length === 0
                            ? 'Les examens prescrits par votre médecin apparaîtront ici.'
                            : 'Essayez un autre filtre pour consulter vos examens.'}
                    </p>
                </div>
            ) : (
                <div className="space-y-4">
                    {filteredExams.map((exam) => <ExamCard key={exam.id} exam={exam}/>)}
                </div>
            )}
        </div>
    )
}
