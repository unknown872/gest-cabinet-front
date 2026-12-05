import {redirect} from 'next/navigation'
import {DashboardLayout} from '@/components/dashboard-layout'
import {DoctorExams} from '@/components/doctor-exams'
import {getCurrentUser} from '@/lib/session'

const PATHNAME = '/medecin/examens'

type MedecinExamsPageProps = {
    searchParams: Promise<{consultationId?: string}>
}

export default async function MedecinExamsPage({searchParams}: MedecinExamsPageProps) {
    const user = await getCurrentUser()
    if (!user) redirect(`/connexion?returnTo=${encodeURIComponent(PATHNAME)}`)
    if (user.role !== 'medecin') redirect('/403')

    const {consultationId} = await searchParams
    const parsedId = consultationId ? Number(consultationId) : null
    const initialConsultationId =
        parsedId !== null && Number.isFinite(parsedId) ? parsedId : null

    return (
        <DashboardLayout role="medecin" user={user}>
            <DoctorExams initialConsultationId={initialConsultationId} />
        </DashboardLayout>
    )
}
