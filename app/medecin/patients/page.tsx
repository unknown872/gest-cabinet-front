import {redirect} from 'next/navigation'
import {DashboardLayout} from '@/components/dashboard-layout'
import {DoctorPatients} from '@/components/doctor-patients'
import {getCurrentUser} from '@/lib/session'

const PATHNAME = '/medecin/patients'

type MedecinPatientsPageProps = {
    searchParams: Promise<{patientId?: string}>
}

export default async function MedecinPatientsPage({
    searchParams,
}: MedecinPatientsPageProps) {
    const user = await getCurrentUser()
    if (!user) redirect(`/connexion?returnTo=${encodeURIComponent(PATHNAME)}`)
    if (user.role !== 'medecin') redirect('/403')

    const {patientId} = await searchParams
    const parsedId = patientId ? Number(patientId) : null
    const initialPatientId =
        parsedId !== null && Number.isFinite(parsedId) ? parsedId : null

    return (
        <DashboardLayout role="medecin" user={user}>
            <DoctorPatients initialPatientId={initialPatientId} user={user} />
        </DashboardLayout>
    )
}
