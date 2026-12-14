import {redirect} from 'next/navigation'
import {DashboardLayout} from '@/components/dashboard-layout'
import {PatientMedicalRecord} from '@/components/patient-medical-record'
import {getCurrentUser} from '@/lib/session'

const PATHNAME = '/patient/dossier'

export default async function PatientMedicalRecordPage() {
    const user = await getCurrentUser()
    if (!user) redirect(`/connexion?returnTo=${encodeURIComponent(PATHNAME)}`)
    if (user.role !== 'patient') redirect('/403')

    return (
        <DashboardLayout role="patient" user={user}>
            <PatientMedicalRecord />
        </DashboardLayout>
    )
}
