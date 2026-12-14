import {redirect} from 'next/navigation'
import {DashboardLayout} from '@/components/dashboard-layout'
import {PatientPrescriptions} from '@/components/patient-prescriptions'
import {getCurrentUser} from '@/lib/session'

const PATHNAME = '/patient/prescriptions'

export default async function PatientPrescriptionsPage() {
    const user = await getCurrentUser()
    if (!user) redirect(`/connexion?returnTo=${encodeURIComponent(PATHNAME)}`)
    if (user.role !== 'patient') redirect('/403')

    return (
        <DashboardLayout role="patient" user={user}>
            <PatientPrescriptions />
        </DashboardLayout>
    )
}
