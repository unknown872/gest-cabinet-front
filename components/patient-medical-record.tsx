'use client'

import {useEffect, useMemo, useState} from 'react'
import {
    Activity,
    CalendarDays,
    Download,
    FileText,
    HeartPulse,
    RefreshCw,
    ShieldAlert,
    Stethoscope,
} from 'lucide-react'
import {Alert} from '@/components/ui/alert'
import {Button} from '@/components/ui/button'
import {Skeleton} from '@/components/ui/skeleton'
import {ApiError} from '@/lib/availability'
import {listMyConsultations, type PatientConsultation} from '@/lib/consultations'
import {
    getMedicalDocumentDownloadUrl,
    getMyMedicalRecord,
    listMyMedicalDocuments,
    type MedicalDocument,
    type MedicalRecord,
} from '@/lib/dossier-medical'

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

function displayValue(value: string | null | undefined): string {
    return value?.trim() || 'Aucune information renseignée'
}

function getErrorMessage(error: unknown): string {
    return error instanceof ApiError
        ? error.message
        : 'Une erreur est survenue pendant le chargement de votre dossier médical.'
}

function RecordSection({
    title,
    icon: Icon,
    children,
}: {
    title: string
    icon: typeof HeartPulse
    children: React.ReactNode
}) {
    return (
        <section className="rounded-2xl border border-[#e7eef0] bg-white p-5 shadow-[0_4px_18px_rgba(30,76,95,0.03)] sm:p-6">
            <h2 className="flex items-center gap-2.5 text-base font-bold text-[#183b50]">
                <Icon size={18} className="text-[#078486]" aria-hidden="true"/>
                {title}
            </h2>
            <div className="mt-4">{children}</div>
        </section>
    )
}

function ConsultationCard({consultation}: {consultation: PatientConsultation}) {
    return (
        <article className="rounded-xl border border-[#edf2f2] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <p className="font-semibold text-[#183b50]">
                        {consultation.motif?.trim() || 'Consultation médicale'}
                    </p>
                    <p className="mt-1 text-xs text-[#78909c]">
                        {formatDate(consultation.dateHeure)}
                        {consultation.prenomMedecin || consultation.nomMedecin
                            ? ` • Dr. ${[consultation.prenomMedecin, consultation.nomMedecin].filter(Boolean).join(' ')}`
                            : ''}
                    </p>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                    consultation.statut === 'TERMINEE'
                        ? 'bg-emerald-50 text-emerald-700'
                        : consultation.statut === 'ANNULEE'
                            ? 'bg-red-50 text-red-700'
                            : 'bg-amber-50 text-amber-700'
                }`}>
                    {consultation.statut === 'TERMINEE'
                        ? 'Terminée'
                        : consultation.statut === 'ANNULEE'
                            ? 'Annulée'
                            : 'En cours'}
                </span>
            </div>

            {consultation.diagnostic && (
                <div className="mt-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#8299a1]">
                        Diagnostic
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[#45616e]">
                        {consultation.diagnostic}
                    </p>
                </div>
            )}
            {consultation.observations && (
                <div className="mt-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#8299a1]">
                        Observations
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[#45616e]">
                        {consultation.observations}
                    </p>
                </div>
            )}

            {(consultation.tension != null || consultation.poids != null || consultation.temperature != null) && (
                <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-[#edf2f2] pt-3 sm:grid-cols-3">
                    {consultation.tension != null && (
                        <div>
                            <dt className="text-xs text-[#8299a1]">Tension</dt>
                            <dd className="mt-0.5 text-sm font-semibold text-[#23465b]">
                                {consultation.tension} mmHg
                            </dd>
                        </div>
                    )}
                    {consultation.poids != null && (
                        <div>
                            <dt className="text-xs text-[#8299a1]">Poids</dt>
                            <dd className="mt-0.5 text-sm font-semibold text-[#23465b]">
                                {consultation.poids} kg
                            </dd>
                        </div>
                    )}
                    {consultation.temperature != null && (
                        <div>
                            <dt className="text-xs text-[#8299a1]">Température</dt>
                            <dd className="mt-0.5 text-sm font-semibold text-[#23465b]">
                                {consultation.temperature} °C
                            </dd>
                        </div>
                    )}
                </dl>
            )}
        </article>
    )
}

function documentTypeLabel(type: MedicalDocument['typeDocument']): string {
    switch (type) {
        case 'ANALYSE':
            return 'Analyse'
        case 'RADIO':
            return 'Radiologie'
        case 'COMPTE_RENDU':
            return 'Compte rendu'
        case 'AUTRE':
            return 'Autre document'
    }
}

export function PatientMedicalRecord() {
    const [record, setRecord] = useState<MedicalRecord | null>(null)
    const [documents, setDocuments] = useState<MedicalDocument[]>([])
    const [consultations, setConsultations] = useState<PatientConsultation[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [loadError, setLoadError] = useState('')

    async function loadRecord() {
        setIsLoading(true)
        setLoadError('')
        try {
            const [loadedRecord, loadedDocuments, loadedConsultations] = await Promise.all([
                getMyMedicalRecord(),
                listMyMedicalDocuments(),
                listMyConsultations(),
            ])
            setRecord(loadedRecord)
            setDocuments(loadedDocuments.filter((document) => document != null))
            setConsultations(loadedConsultations.filter((consultation) => consultation != null))
        } catch (error) {
            setLoadError(getErrorMessage(error))
        } finally {
            setIsLoading(false)
        }
    }

    useEffect(() => {
        void loadRecord()
    }, [])

    const completedConsultations = useMemo(
        () => consultations.filter((consultation) => consultation.statut === 'TERMINEE').length,
        [consultations],
    )

    if (isLoading) {
        return (
            <div className="space-y-5" aria-label="Chargement du dossier médical">
                <div>
                    <Skeleton className="h-4 w-36"/>
                    <Skeleton className="mt-3 h-8 w-64"/>
                    <Skeleton className="mt-3 h-4 w-96"/>
                </div>
                <div className="grid gap-5 lg:grid-cols-2">
                    {[1, 2, 3, 4].map((item) => (
                        <div key={item} className="rounded-2xl border border-[#e7eef0] bg-white p-6">
                            <Skeleton className="h-5 w-48"/>
                            <Skeleton className="mt-5 h-20 w-full"/>
                        </div>
                    ))}
                </div>
            </div>
        )
    }

    if (loadError || !record) {
        return (
            <div className="space-y-4">
                <h1 className="text-2xl font-bold tracking-tight text-[#183b50]">Mon dossier médical</h1>
                <Alert>{loadError || 'Votre dossier médical est indisponible pour le moment.'}</Alert>
                <Button variant="outline" onClick={() => void loadRecord()}>
                    <RefreshCw size={15} aria-hidden="true"/>
                    Réessayer
                </Button>
            </div>
        )
    }

    return (
        <div className="space-y-6">
            <header className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <p className="text-sm font-semibold text-[#078486]">Mon suivi santé</p>
                    <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#183b50]">
                        Mon dossier médical
                    </h1>
                    <p className="mt-2 text-sm leading-6 text-[#78909c]">
                        Informations médicales et historique des consultations associés à votre dossier.
                    </p>
                </div>
                <Button variant="outline" onClick={() => void loadRecord()} disabled={isLoading}>
                    <RefreshCw size={15} aria-hidden="true"/>
                    Actualiser
                </Button>
            </header>

            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-2xl border border-[#e7eef0] bg-white p-5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#8299a1]">Patient</p>
                    <p className="mt-2 font-bold text-[#183b50]">
                        {record.prenomPatient} {record.nomPatient}
                    </p>
                    <p className="mt-1 text-xs text-[#78909c]">{record.codePatient || 'Code patient non renseigné'}</p>
                </div>
                <div className="rounded-2xl border border-[#e7eef0] bg-white p-5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#8299a1]">N° de dossier</p>
                    <p className="mt-2 font-bold text-[#078486]">{record.numeroDossier}</p>
                    <p className="mt-1 text-xs text-[#78909c]">Créé le {formatDate(record.dateCreation)}</p>
                </div>
                <div className="rounded-2xl border border-[#e7eef0] bg-white p-5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#8299a1]">Groupe sanguin</p>
                    <p className="mt-2 flex items-center gap-2 font-bold text-[#183b50]">
                        <HeartPulse size={17} className="text-[#078486]" aria-hidden="true"/>
                        {record.groupeSanguin?.trim() || 'Non renseigné'}
                    </p>
                </div>
                <div className="rounded-2xl border border-[#e7eef0] bg-white p-5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#8299a1]">Consultations</p>
                    <p className="mt-2 flex items-center gap-2 font-bold text-[#183b50]">
                        <Activity size={17} className="text-[#078486]" aria-hidden="true"/>
                        {completedConsultations} terminée{completedConsultations > 1 ? 's' : ''}
                    </p>
                    <p className="mt-1 text-xs text-[#78909c]">{consultations.length} au total</p>
                </div>
            </section>

            <div className="grid gap-5 lg:grid-cols-2">
                <RecordSection title="Antécédents médicaux" icon={Stethoscope}>
                    <p className="whitespace-pre-wrap text-sm leading-6 text-[#45616e]">
                        {displayValue(record.antecedents)}
                    </p>
                </RecordSection>
                <RecordSection title="Allergies" icon={ShieldAlert}>
                    <p className="whitespace-pre-wrap text-sm leading-6 text-[#45616e]">
                        {displayValue(record.allergies)}
                    </p>
                </RecordSection>
                <RecordSection title="Traitements en cours" icon={HeartPulse}>
                    <p className="whitespace-pre-wrap text-sm leading-6 text-[#45616e]">
                        {displayValue(record.traitementsEnCours)}
                    </p>
                </RecordSection>
                <RecordSection title="Documents médicaux" icon={FileText}>
                    {documents.length === 0 ? (
                        <p className="text-sm leading-6 text-[#78909c]">
                            Aucun document médical n&apos;a été ajouté à votre dossier.
                        </p>
                    ) : (
                        <div className="divide-y divide-[#edf2f2]">
                            {documents.map((document) => (
                                <article key={document.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                                    <div className="min-w-0">
                                        <p className="truncate text-sm font-semibold text-[#23465b]">
                                            {document.titre}
                                        </p>
                                        <p className="mt-1 text-xs text-[#78909c]">
                                            {documentTypeLabel(document.typeDocument)} • Ajouté le {formatDate(document.dateTeleversement)}
                                        </p>
                                        {document.description && (
                                            <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-[#78909c]">
                                                {document.description}
                                            </p>
                                        )}
                                    </div>
                                    <a
                                        href={getMedicalDocumentDownloadUrl(document.id)}
                                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#d8e3e8] px-3 py-2 text-xs font-semibold text-[#078486] transition hover:bg-[#eff8f7]"
                                    >
                                        <Download size={14} aria-hidden="true"/>
                                        Télécharger
                                    </a>
                                </article>
                            ))}
                        </div>
                    )}
                </RecordSection>
            </div>

            <RecordSection title="Historique des consultations" icon={CalendarDays}>
                {consultations.length === 0 ? (
                    <p className="text-sm leading-6 text-[#78909c]">
                        Aucune consultation n&apos;est encore enregistrée dans votre dossier.
                    </p>
                ) : (
                    <div className="space-y-3">
                        {consultations.map((consultation) => (
                            <ConsultationCard key={consultation.id} consultation={consultation}/>
                        ))}
                    </div>
                )}
            </RecordSection>
        </div>
    )
}
