import {redirect} from 'next/navigation'
import {DashboardLayout} from '@/components/dashboard-layout'
import {DoctorConsultations} from '@/components/doctor-consultations'
import {getCurrentUser} from '@/lib/session'

const PATHNAME = '/medecin/consultations'

type MedecinConsultationsPageProps = {
    searchParams: Promise<{consultationId?: string}>
}

export default async function MedecinConsultationsPage({
    searchParams,
}: MedecinConsultationsPageProps) {
    const user = await getCurrentUser()
    if (!user) redirect(`/connexion?returnTo=${encodeURIComponent(PATHNAME)}`)
    if (user.role !== 'medecin') redirect('/403')

    const {consultationId} = await searchParams
    const parsedId = consultationId ? Number(consultationId) : null
    const initialConsultationId =
        parsedId !== null && Number.isFinite(parsedId) ? parsedId : null

    return (
        <DashboardLayout role="medecin" user={user}>
            <DoctorConsultations initialConsultationId={initialConsultationId} />
        </DashboardLayout>
    )
}
