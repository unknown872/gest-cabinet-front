'use client'

import {CalendarDays, ChevronLeft, ChevronRight, CircleCheck, Clock3, Plus, X, type LucideIcon} from 'lucide-react'
import {useEffect, useMemo, useState, type FormEvent} from 'react'
import Select, {type StylesConfig} from 'react-select'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import {
    changeAppointmentStatus,
    createSecretaryAppointment,
    formatAppointmentDateTime,
    getAppointmentStatusClasses,
    getAppointmentStatusLabel,
    listAllAppointments,
    type Appointment,
    type AppointmentStatus,
} from '@/lib/appointments'
import {
    listAvailableSlots,
    listDoctors,
    listPatientsForSecretary,
    type Doctor,
    type SecretaryPatient,
} from '@/lib/appointments-patient'
import {showSuccessToast} from '@/lib/toast'

const WEEKDAYS = [
    {value: 1, label: 'Lundi'},
    {value: 2, label: 'Mardi'},
    {value: 3, label: 'Mercredi'},
    {value: 4, label: 'Jeudi'},
    {value: 5, label: 'Vendredi'},
    {value: 6, label: 'Samedi'},
    {value: 0, label: 'Dimanche'},
]

const STATUS_FILTERS: {value: AppointmentStatus | ''; label: string}[] = [
    {value: '', label: 'Tous les statuts'},
    {value: 'PLANIFIE', label: 'À confirmer'},
    {value: 'CONFIRME', label: 'Confirmé'},
    {value: 'HONORE_PRESENT', label: 'Présent'},
    {value: 'ABSENT', label: 'Absent'},
    {value: 'ANNULE', label: 'Annulé'},
]

const APPOINTMENTS_PER_PAGE = 10

type DirectoryOption = {
    value: number
    name: string
    code: string
}

const directorySelectStyles: StylesConfig<DirectoryOption, false> = {
    control: (base, state) => ({
        ...base,
        minHeight: 42,
        borderColor: state.isFocused ? '#0e8b8c' : '#dce7e9',
        boxShadow: state.isFocused ? '0 0 0 3px rgb(14 139 140 / 15%)' : 'none',
        '&:hover': {borderColor: '#0e8b8c'},
    }),
    menu: (base) => ({...base, zIndex: 60}),
    menuList: (base) => ({...base, maxHeight: 200}),
    option: (base, state) => ({
        ...base,
        backgroundColor: state.isSelected ? '#0e8b8c' : state.isFocused ? '#eaf7f6' : 'white',
        color: state.isSelected ? 'white' : '#23465b',
    }),
    placeholder: (base) => ({...base, color: '#8299a1'}),
    singleValue: (base) => ({...base, color: '#183b50'}),
}

function formatDirectoryOption(option: DirectoryOption) {
    return (
        <div className="py-0.5">
            <p className="font-medium">{option.name}</p>
            <p className="text-xs opacity-70">{option.code}</p>
        </div>
    )
}

export function SecretariatAppointments() {
    const [appointments, setAppointments] = useState<Appointment[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [loadError, setLoadError] = useState('')
    const [reloadKey, setReloadKey] = useState(0)
    const [search, setSearch] = useState('')
    const [statusFilter, setStatusFilter] = useState<AppointmentStatus | ''>('')
    const [weekdayFilter, setWeekdayFilter] = useState<number | ''>('')
    const [currentPage, setCurrentPage] = useState(1)
    const [updatingAppointmentId, setUpdatingAppointmentId] = useState<number | null>(null)
    const [actionErrors, setActionErrors] = useState<Record<number, string>>({})
    const [isBookingOpen, setIsBookingOpen] = useState(false)
    const [doctors, setDoctors] = useState<Doctor[]>([])
    const [patients, setPatients] = useState<SecretaryPatient[]>([])
    const [isLoadingDoctors, setIsLoadingDoctors] = useState(false)
    const [isLoadingPatients, setIsLoadingPatients] = useState(false)
    const [doctorLoadError, setDoctorLoadError] = useState('')
    const [patientLoadError, setPatientLoadError] = useState('')
    const [selectedPatient, setSelectedPatient] = useState<DirectoryOption | null>(null)
    const [selectedDoctor, setSelectedDoctor] = useState<DirectoryOption | null>(null)
    const [bookingDate, setBookingDate] = useState('')
    const [availableSlots, setAvailableSlots] = useState<string[]>([])
    const [selectedSlot, setSelectedSlot] = useState('')
    const [isLoadingSlots, setIsLoadingSlots] = useState(false)
    const [slotsError, setSlotsError] = useState('')
    const [bookingMotif, setBookingMotif] = useState('')
    const [bookingNotes, setBookingNotes] = useState('')
    const [bookingError, setBookingError] = useState('')
    const [isCreatingAppointment, setIsCreatingAppointment] = useState(false)

    useEffect(() => {
        const controller = new AbortController()
        setIsLoading(true)
        setLoadError('')
        listAllAppointments(controller.signal)
            .then(setAppointments)
            .catch((error: unknown) => {
                if (!controller.signal.aborted) {
                    setLoadError(error instanceof Error ? error.message : 'Impossible de charger le planning.')
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) setIsLoading(false)
            })

        return () => controller.abort()
    }, [reloadKey])

    const filteredAppointments = useMemo(() => {
        const normalizedSearch = search.trim().toLocaleLowerCase('fr')
        return [...appointments]
            .filter((appointment) => !statusFilter || appointment.statut === statusFilter)
            .filter((appointment) => {
                if (weekdayFilter === '') return true
                const date = appointment.dateHeure.slice(0, 10)
                const [year, month, day] = date.split('-').map(Number)
                return Number.isInteger(year) && new Date(year, month - 1, day).getDay() === weekdayFilter
            })
            .filter((appointment) => {
                if (!normalizedSearch) return true
                const patient = [appointment.prenomPatient, appointment.nomPatient].join(' ')
                const doctor = [appointment.prenomMedecin, appointment.nomMedecin].join(' ')
                return `${patient} ${doctor} ${appointment.motif ?? ''}`
                    .toLocaleLowerCase('fr')
                    .includes(normalizedSearch)
            })
            .sort((left, right) => right.id - left.id)
    }, [appointments, search, statusFilter, weekdayFilter])

    const totalPages = Math.ceil(filteredAppointments.length / APPOINTMENTS_PER_PAGE)
    const page = Math.min(currentPage, Math.max(totalPages, 1))
    const paginatedAppointments = filteredAppointments.slice(
        (page - 1) * APPOINTMENTS_PER_PAGE,
        page * APPOINTMENTS_PER_PAGE,
    )
    const firstVisibleAppointment = filteredAppointments.length === 0
        ? 0
        : (page - 1) * APPOINTMENTS_PER_PAGE + 1
    const lastVisibleAppointment = Math.min(page * APPOINTMENTS_PER_PAGE, filteredAppointments.length)

    const patientOptions = useMemo(() => patients.map((patient) => ({
        value: patient.id,
        name: `${patient.prenom} ${patient.nom}`.trim(),
        code: patient.codePatient,
    })), [patients])

    const doctorOptions = useMemo(() => doctors.map((doctor) => ({
        value: doctor.id,
        name: `Dr. ${doctor.prenom} ${doctor.nom}`,
        code: doctor.codeMedecin?.trim() || 'Matricule indisponible',
    })), [doctors])

    useEffect(() => {
        if (!isBookingOpen) return
        let isCurrent = true
        setIsLoadingDoctors(true)
        setIsLoadingPatients(true)
        setDoctors([])
        setPatients([])
        setDoctorLoadError('')
        setPatientLoadError('')
        Promise.allSettled([listDoctors(), listPatientsForSecretary()])
            .then(([doctorResult, patientResult]) => {
                if (!isCurrent) return

                if (doctorResult.status === 'fulfilled') {
                    setDoctors(doctorResult.value)
                } else {
                    setDoctorLoadError(doctorResult.reason instanceof Error
                        ? doctorResult.reason.message
                        : 'Impossible de charger les médecins.')
                }

                if (patientResult.status === 'fulfilled') {
                    setPatients(patientResult.value)
                } else {
                    setPatientLoadError(patientResult.reason instanceof Error
                        ? patientResult.reason.message
                        : 'Impossible de charger les patients.')
                }
            })
            .finally(() => {
                if (isCurrent) {
                    setIsLoadingDoctors(false)
                    setIsLoadingPatients(false)
                }
            })
        return () => {
            isCurrent = false
        }
    }, [isBookingOpen])

    useEffect(() => {
        if (!isBookingOpen || !selectedDoctor || !bookingDate) {
            setAvailableSlots([])
            setSelectedSlot('')
            setSlotsError('')
            return
        }

        let isCurrent = true
        setIsLoadingSlots(true)
        setSlotsError('')
        setSelectedSlot('')
        listAvailableSlots(selectedDoctor.value, bookingDate)
            .then((slots) => {
                if (isCurrent) {
                    const now = Date.now()
                    setAvailableSlots(slots.filter((slot) => new Date(slot).getTime() > now))
                }
            })
            .catch((error: unknown) => {
                if (isCurrent) {
                    setSlotsError(error instanceof Error ? error.message : 'Impossible de charger les créneaux.')
                    setAvailableSlots([])
                }
            })
            .finally(() => {
                if (isCurrent) setIsLoadingSlots(false)
            })
        return () => {
            isCurrent = false
        }
    }, [isBookingOpen, selectedDoctor, bookingDate])

    const today = new Date()
    const minimumBookingDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    const latestBookingDateValue = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 90)
    const maximumBookingDate = `${latestBookingDateValue.getFullYear()}-${String(latestBookingDateValue.getMonth() + 1).padStart(2, '0')}-${String(latestBookingDateValue.getDate()).padStart(2, '0')}`

    const pendingCount = appointments.filter(({statut}) => statut === 'PLANIFIE').length
    const confirmedCount = appointments.filter(({statut}) => statut === 'CONFIRME').length

    const handleCreateAppointment = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (isCreatingAppointment) return

        if (!selectedPatient) {
            setBookingError('Veuillez sélectionner un patient.')
            return
        }
        if (!selectedDoctor || !selectedSlot || !bookingMotif.trim()) {
            setBookingError('Veuillez renseigner le médecin, le créneau et le motif.')
            return
        }

        setIsCreatingAppointment(true)
        setBookingError('')
        try {
            const appointment = await createSecretaryAppointment({
                patientId: selectedPatient.value,
                medecinId: selectedDoctor.value,
                dateHeure: selectedSlot,
                motif: bookingMotif.trim(),
                ...(bookingNotes.trim() ? {notes: bookingNotes.trim()} : {}),
            })
            setAppointments((items) => [...items, appointment])
            setCurrentPage(1)
            setIsBookingOpen(false)
            resetBookingForm()
            showSuccessToast('Le rendez-vous a été créé.')
        } catch (error) {
            setBookingError(error instanceof Error ? error.message : 'Impossible de créer le rendez-vous.')
        } finally {
            setIsCreatingAppointment(false)
        }
    }

    const resetBookingForm = () => {
        setSelectedPatient(null)
        setSelectedDoctor(null)
        setBookingDate('')
        setSelectedSlot('')
        setAvailableSlots([])
        setSlotsError('')
        setBookingMotif('')
        setBookingNotes('')
        setBookingError('')
    }

    const handleBookingDialogChange = (open: boolean) => {
        if (isCreatingAppointment) return
        setIsBookingOpen(open)
        if (!open) resetBookingForm()
    }

    const handleStatusChange = async (appointmentId: number, action: 'confirm' | 'cancel') => {
        if (updatingAppointmentId !== null) return
        setUpdatingAppointmentId(appointmentId)
        setActionErrors((errors) => {
            const nextErrors = {...errors}
            delete nextErrors[appointmentId]
            return nextErrors
        })

        try {
            const statut = await changeAppointmentStatus(appointmentId, action)
            setAppointments((items) => items.map((appointment) =>
                appointment.id === appointmentId ? {...appointment, statut} : appointment))
            showSuccessToast(action === 'confirm'
                ? 'Le rendez-vous a été confirmé.'
                : 'Le rendez-vous a été annulé.')
        } catch (error) {
            setActionErrors((errors) => ({
                ...errors,
                [appointmentId]: error instanceof Error
                    ? error.message
                    : 'Impossible de modifier le statut du rendez-vous.',
            }))
        } finally {
            setUpdatingAppointmentId(null)
        }
    }

    return (
        <div className="space-y-6">
            <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-[#183b50]">Rendez-vous</h1>
                    <p className="mt-2 text-sm text-[#78909c]">
                        Consultez et gérez les rendez-vous du cabinet, quelle que soit leur date.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => {
                        resetBookingForm()
                        setIsBookingOpen(true)
                    }}
                    aria-haspopup="dialog"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0e8b8c] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0a7778]"
                >
                    <Plus size={17}/>
                    Nouveau rendez-vous
                </button>
            </header>

            <Dialog open={isBookingOpen} onOpenChange={handleBookingDialogChange}>
                <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto p-0">
                    <form onSubmit={handleCreateAppointment} className="space-y-5 p-6">
                        <DialogHeader className="mb-0 flex-row items-start justify-between gap-4 border-b border-[#edf2f2] pb-4">
                            <div className="space-y-1.5">
                                <DialogTitle>Enregistrer un rendez-vous</DialogTitle>
                                <DialogDescription>
                                    Le rendez-vous sera directement confirmé après sa création.
                                </DialogDescription>
                            </div>
                            <button
                                type="button"
                                onClick={() => handleBookingDialogChange(false)}
                                disabled={isCreatingAppointment}
                                aria-label="Fermer la fenêtre"
                                className="rounded-lg p-2 text-[#78909c] transition hover:bg-[#f1f6f6] hover:text-[#183b50] disabled:opacity-50"
                            >
                                <X size={18}/>
                            </button>
                        </DialogHeader>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-1.5">
                                <label htmlFor="booking-patient" className="text-xs font-semibold text-[#55717e]">
                                    Patient
                                </label>
                                <Select<DirectoryOption, false>
                                    inputId="booking-patient"
                                    aria-label="Patient"
                                    value={selectedPatient}
                                    onChange={(option) => {
                                        setSelectedPatient(option)
                                        setBookingError('')
                                    }}
                                    options={patientOptions}
                                    isLoading={isLoadingPatients}
                                    isDisabled={Boolean(patientLoadError)}
                                    getOptionLabel={(option) => `${option.name} ${option.code}`}
                                    formatOptionLabel={formatDirectoryOption}
                                    filterOption={(candidate, input) => candidate.label.toLocaleLowerCase('fr')
                                        .includes(input.trim().toLocaleLowerCase('fr'))}
                                    isClearable
                                    placeholder={isLoadingPatients ? 'Chargement des patients…' : 'Rechercher par nom ou code patient…'}
                                    noOptionsMessage={() => 'Aucun patient trouvé'}
                                    styles={directorySelectStyles}
                                    className="text-sm"
                                />
                                <p className="text-[11px] text-[#879da5]">
                                    Recherche par nom, prénom ou code patient.
                                </p>
                                {patientLoadError && (
                                    <p role="alert" className="text-xs text-[#b4533c]">{patientLoadError}</p>
                                )}
                            </div>
                            <div className="space-y-1.5">
                                <label htmlFor="booking-doctor" className="text-xs font-semibold text-[#55717e]">
                                    Médecin
                                </label>
                                <Select<DirectoryOption, false>
                                    inputId="booking-doctor"
                                    aria-label="Médecin"
                                    value={selectedDoctor}
                                    onChange={(option) => setSelectedDoctor(option)}
                                    options={doctorOptions}
                                    getOptionLabel={(option) => `${option.name} ${option.code}`}
                                    formatOptionLabel={formatDirectoryOption}
                                    filterOption={(candidate, input) => candidate.label.toLocaleLowerCase('fr')
                                        .includes(input.trim().toLocaleLowerCase('fr'))}
                                    isClearable
                                    isLoading={isLoadingDoctors}
                                    isDisabled={Boolean(doctorLoadError)}
                                    placeholder={isLoadingDoctors ? 'Chargement des médecins…' : 'Rechercher par nom ou matricule…'}
                                    noOptionsMessage={() => 'Aucun médecin trouvé'}
                                    styles={directorySelectStyles}
                                    className="text-sm"
                                />
                                {doctorLoadError && <p role="alert" className="text-xs text-[#b4533c]">{doctorLoadError}</p>}
                            </div>
                            <div className="space-y-1.5">
                                <label htmlFor="booking-date" className="text-xs font-semibold text-[#55717e]">Date</label>
                                <input
                                    id="booking-date"
                                    type="date"
                                    min={minimumBookingDate}
                                    max={maximumBookingDate}
                                    value={bookingDate}
                                    onChange={(event) => setBookingDate(event.target.value)}
                                    required
                                    disabled={!selectedDoctor}
                                    className="w-full rounded-lg border border-[#dce7e9] px-3 py-2.5 text-sm text-[#23465b] outline-none focus:border-[#0e8b8c] disabled:opacity-60"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label htmlFor="booking-slot" className="text-xs font-semibold text-[#55717e]">
                                    Créneau disponible
                                </label>
                                <select
                                    id="booking-slot"
                                    value={selectedSlot}
                                    onChange={(event) => setSelectedSlot(event.target.value)}
                                    required
                                    disabled={!bookingDate || isLoadingSlots || availableSlots.length === 0}
                                    className="w-full rounded-lg border border-[#dce7e9] bg-white px-3 py-2.5 text-sm text-[#23465b] outline-none focus:border-[#0e8b8c] disabled:opacity-60"
                                >
                                    <option value="" disabled>
                                        {isLoadingSlots ? 'Chargement des créneaux…' : 'Sélectionner un créneau'}
                                    </option>
                                    {availableSlots.map((slot) => (
                                        <option key={slot} value={slot}>{slot.split('T')[1]?.slice(0, 5) ?? slot}</option>
                                    ))}
                                </select>
                                {slotsError && <p role="alert" className="text-xs text-[#b4533c]">{slotsError}</p>}
                                {!isLoadingSlots && !slotsError && bookingDate && availableSlots.length === 0 && (
                                    <p className="text-xs text-[#879da5]">Aucun créneau disponible à cette date.</p>
                                )}
                            </div>
                            <div className="space-y-1.5">
                                <label htmlFor="booking-reason" className="text-xs font-semibold text-[#55717e]">Motif</label>
                                <input
                                    id="booking-reason"
                                    type="text"
                                    value={bookingMotif}
                                    onChange={(event) => setBookingMotif(event.target.value)}
                                    required
                                    maxLength={255}
                                    placeholder="Motif de la consultation"
                                    className="w-full rounded-lg border border-[#dce7e9] px-3 py-2.5 text-sm text-[#23465b] outline-none focus:border-[#0e8b8c]"
                                />
                            </div>
                        </div>
                        <div className="space-y-1.5">
                            <label htmlFor="booking-notes" className="text-xs font-semibold text-[#55717e]">
                                Notes complémentaires <span className="font-normal text-[#879da5]">(facultatif)</span>
                            </label>
                            <textarea
                                id="booking-notes"
                                value={bookingNotes}
                                onChange={(event) => setBookingNotes(event.target.value)}
                                rows={2}
                                placeholder="Ajoutez une précision utile pour le rendez-vous…"
                                className="w-full rounded-lg border border-[#dce7e9] px-3 py-2.5 text-sm text-[#23465b] outline-none focus:border-[#0e8b8c]"
                            />
                        </div>
                        {bookingError && <p role="alert" className="text-sm text-[#b4533c]">{bookingError}</p>}
                        <div className="flex flex-wrap justify-end gap-2 border-t border-[#edf2f2] pt-4">
                            <button
                                type="button"
                                onClick={() => handleBookingDialogChange(false)}
                                disabled={isCreatingAppointment}
                                className="rounded-lg border border-[#dce7e9] px-4 py-2 text-sm font-semibold text-[#55717e] hover:bg-[#f7fafa] disabled:opacity-50"
                            >
                                Annuler
                            </button>
                            <button
                                type="submit"
                                disabled={isCreatingAppointment || isLoadingDoctors || isLoadingPatients || isLoadingSlots
                                    || Boolean(doctorLoadError || patientLoadError) || !patientOptions.length || !doctors.length}
                                className="rounded-lg bg-[#0e8b8c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0a7778] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {isCreatingAppointment ? 'Enregistrement…' : 'Créer et confirmer'}
                            </button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>

            <div className="grid gap-4 sm:grid-cols-3">
                <PlanningStat icon={CalendarDays} label="Tous les rendez-vous" value={isLoading ? '…' : String(appointments.length)}/>
                <PlanningStat icon={Clock3} label="À confirmer" value={isLoading ? '…' : String(pendingCount)} tone="orange"/>
                <PlanningStat icon={CircleCheck} label="Confirmés" value={isLoading ? '…' : String(confirmedCount)} tone="blue"/>
            </div>

            <section className="overflow-hidden rounded-2xl border border-[#e7eef0] bg-white shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
                <div className="flex flex-col gap-4 border-b border-[#edf2f2] p-5 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h2 className="text-base font-bold text-[#183b50]">Liste des rendez-vous</h2>
                        <p className="mt-1 text-xs text-[#879da5]">
                            {isLoading ? 'Chargement…' : `${filteredAppointments.length} rendez-vous affiché${filteredAppointments.length > 1 ? 's' : ''}`}
                        </p>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                        <label className="sr-only" htmlFor="appointments-search">Rechercher un rendez-vous</label>
                        <input
                            id="appointments-search"
                            type="search"
                            value={search}
                            onChange={(event) => {
                                setSearch(event.target.value)
                                setCurrentPage(1)
                            }}
                            placeholder="Patient, médecin, motif…"
                            className="rounded-lg border border-[#dce7e9] px-3 py-2 text-sm text-[#23465b] outline-none focus:border-[#0e8b8c]"
                        />
                        <label className="sr-only" htmlFor="appointments-weekday">Filtrer par jour de la semaine</label>
                        <select
                            id="appointments-weekday"
                            value={weekdayFilter}
                            onChange={(event) => {
                                setWeekdayFilter(event.target.value === '' ? '' : Number(event.target.value))
                                setCurrentPage(1)
                            }}
                            className="rounded-lg border border-[#dce7e9] bg-white px-3 py-2 text-sm text-[#23465b] outline-none focus:border-[#0e8b8c]"
                        >
                            <option value="">Tous les jours</option>
                            {WEEKDAYS.map(({value, label}) => <option key={value} value={value}>{label}</option>)}
                        </select>
                        <label className="sr-only" htmlFor="appointments-status">Filtrer par statut</label>
                        <select
                            id="appointments-status"
                            value={statusFilter}
                            onChange={(event) => {
                                setStatusFilter(event.target.value as AppointmentStatus | '')
                                setCurrentPage(1)
                            }}
                            className="rounded-lg border border-[#dce7e9] bg-white px-3 py-2 text-sm text-[#23465b] outline-none focus:border-[#0e8b8c]"
                        >
                            {STATUS_FILTERS.map(({value, label}) => <option key={value || 'all'} value={value}>{label}</option>)}
                        </select>
                    </div>
                </div>

                {isLoading ? (
                    <p className="p-10 text-center text-sm text-[#78909c]">Chargement des rendez-vous…</p>
                ) : loadError ? (
                    <div className="p-10 text-center text-sm text-[#b4533c]">
                        <p>{loadError}</p>
                        <button
                            type="button"
                            onClick={() => setReloadKey((key) => key + 1)}
                            className="mt-2 font-semibold underline"
                        >
                            Réessayer
                        </button>
                    </div>
                ) : filteredAppointments.length === 0 ? (
                    <p className="p-10 text-center text-sm text-[#78909c]">
                        {appointments.length === 0 ? 'Aucun rendez-vous.' : 'Aucun rendez-vous ne correspond aux filtres.'}
                    </p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[850px] text-left text-sm">
                            <thead className="bg-[#f8fbfb] text-xs text-[#829aa3]">
                                <tr>
                                    <th className="px-5 py-3 font-medium">Date et heure</th>
                                    <th className="px-5 py-3 font-medium">Patient</th>
                                    <th className="px-5 py-3 font-medium">Médecin</th>
                                    <th className="px-5 py-3 font-medium">Motif</th>
                                    <th className="px-5 py-3 font-medium">Statut</th>
                                    <th className="px-5 py-3 font-medium">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {paginatedAppointments.map((appointment) => {
                                    const patientName = [appointment.prenomPatient, appointment.nomPatient]
                                        .filter(Boolean).join(' ') || 'Patient inconnu'
                                    const doctorName = [appointment.prenomMedecin, appointment.nomMedecin]
                                        .filter(Boolean).join(' ')
                                    const isUpdating = updatingAppointmentId === appointment.id

                                    return (
                                        <tr key={appointment.id} className="border-t border-[#f0f4f4] align-top">
                                            <td className="whitespace-nowrap px-5 py-4 font-medium text-[#23465b]">
                                                {formatAppointmentDateTime(appointment.dateHeure)}
                                            </td>
                                            <td className="px-5 py-4 font-semibold text-[#23465b]">{patientName}</td>
                                            <td className="px-5 py-4 text-[#78909c]">{doctorName ? `Dr. ${doctorName}` : '—'}</td>
                                            <td className="px-5 py-4 text-[#78909c]">{appointment.motif || '—'}</td>
                                            <td className="px-5 py-4">
                                                <span className={`whitespace-nowrap rounded-full px-2 py-1 text-[10px] font-semibold ${getAppointmentStatusClasses(appointment.statut)}`}>
                                                    {getAppointmentStatusLabel(appointment.statut)}
                                                </span>
                                            </td>
                                            <td className="px-5 py-4">
                                                {appointment.statut === 'PLANIFIE' ? (
                                                    <div className="flex gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleStatusChange(appointment.id, 'confirm')}
                                                            disabled={updatingAppointmentId !== null}
                                                            className="rounded-lg bg-[#e4f6f4] px-3 py-1.5 text-xs font-semibold text-[#0e8b8c] disabled:opacity-50"
                                                        >
                                                            {isUpdating ? 'Mise à jour…' : 'Confirmer'}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleStatusChange(appointment.id, 'cancel')}
                                                            disabled={updatingAppointmentId !== null}
                                                            className="rounded-lg bg-[#fff0e9] px-3 py-1.5 text-xs font-semibold text-[#d77652] disabled:opacity-50"
                                                        >
                                                            Annuler
                                                        </button>
                                                    </div>
                                                ) : <span className="text-xs text-[#a2b2b7]">—</span>}
                                                {actionErrors[appointment.id] && (
                                                    <p role="alert" className="mt-2 max-w-48 text-xs text-[#b4533c]">
                                                        {actionErrors[appointment.id]}
                                                    </p>
                                                )}
                                            </td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
                {!isLoading && !loadError && filteredAppointments.length > 0 && (
                    <div className="flex flex-col gap-3 border-t border-[#edf2f2] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-xs text-[#78909c]" aria-live="polite">
                            Affichage de {firstVisibleAppointment} à {lastVisibleAppointment} sur {filteredAppointments.length} rendez-vous
                        </p>
                        <nav aria-label="Pagination des rendez-vous" className="flex items-center justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setCurrentPage((current) => Math.max(1, current - 1))}
                                disabled={page <= 1}
                                aria-label="Page précédente"
                                className="inline-flex items-center gap-1 rounded-lg border border-[#dce7e9] px-3 py-2 text-xs font-semibold text-[#55717e] hover:bg-[#f7fafa] disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                <ChevronLeft size={15}/>
                                Précédent
                            </button>
                            <span className="min-w-20 text-center text-xs font-medium text-[#55717e]">
                                Page {page} / {Math.max(totalPages, 1)}
                            </span>
                            <button
                                type="button"
                                onClick={() => setCurrentPage((current) => Math.min(totalPages, current + 1))}
                                disabled={page >= totalPages}
                                aria-label="Page suivante"
                                className="inline-flex items-center gap-1 rounded-lg border border-[#dce7e9] px-3 py-2 text-xs font-semibold text-[#55717e] hover:bg-[#f7fafa] disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                Suivant
                                <ChevronRight size={15}/>
                            </button>
                        </nav>
                    </div>
                )}
            </section>
        </div>
    )
}

function PlanningStat({icon: Icon, label, value, tone = 'teal'}: {
    icon: LucideIcon
    label: string
    value: string
    tone?: 'teal' | 'orange' | 'blue'
}) {
    const colors = {
        teal: 'bg-[#e4f6f4] text-[#0e8b8c]',
        orange: 'bg-[#fff1e8] text-[#e9864c]',
        blue: 'bg-[#e4f6f4] text-[#0e8b8c]',
    }

    return (
        <section className="rounded-2xl border border-[#e7eef0] bg-white p-5 shadow-[0_4px_18px_rgba(30,76,95,0.03)]">
            <div className={`mb-4 flex h-10 w-10 items-center justify-center rounded-xl text-lg font-bold ${colors[tone]}`}>
                <Icon size={19}/>
            </div>
            <p className="text-sm text-[#7c949d]">{label}</p>
            <p className="mt-1 text-2xl font-bold text-[#183b50]">{value}</p>
        </section>
    )
}
