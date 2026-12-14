import {redirect} from 'next/navigation'
import {DashboardLayout} from '@/components/dashboard-layout'
import {PatientExams} from '@/components/patient-exams'
import {getCurrentUser} from '@/lib/session'

const PATHNAME = '/patient/examens'

export default async function PatientExamsPage() {
    const user = await getCurrentUser()
    if (!user) redirect(`/connexion?returnTo=${encodeURIComponent(PATHNAME)}`)
    if (user.role !== 'patient') redirect('/403')

    return (
        <DashboardLayout role="patient" user={user}>
            <PatientExams />
        </DashboardLayout>
    )
}
