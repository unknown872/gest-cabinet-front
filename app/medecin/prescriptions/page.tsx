import {redirect} from 'next/navigation'
import {DashboardLayout} from '@/components/dashboard-layout'
import {DoctorPrescriptions} from '@/components/doctor-prescriptions'
import {getCurrentUser} from '@/lib/session'

const PATHNAME = '/medecin/prescriptions'

type MedecinPrescriptionsPageProps = {
    searchParams: Promise<{consultationId?: string}>
}

export default async function MedecinPrescriptionsPage({
    searchParams,
}: MedecinPrescriptionsPageProps) {
    const user = await getCurrentUser()
    if (!user) redirect(`/connexion?returnTo=${encodeURIComponent(PATHNAME)}`)
    if (user.role !== 'medecin') redirect('/403')

    const {consultationId} = await searchParams
    const parsedId = consultationId ? Number(consultationId) : null
    const initialConsultationId =
        parsedId !== null && Number.isFinite(parsedId) ? parsedId : null

    return (
        <DashboardLayout role="medecin" user={user}>
            <DoctorPrescriptions
                initialConsultationId={initialConsultationId}
                user={user}
            />
        </DashboardLayout>
    )
}
