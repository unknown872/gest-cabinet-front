import {redirect} from 'next/navigation'
import {DashboardLayout} from '@/components/dashboard-layout'
import {DoctorConsultations} from '@/components/doctor-consultations'
import {getCurrentUser} from '@/lib/session'

const PATHNAME = '/medecin/consultations'

export default async function MedecinConsultationsPage() {
    const user = await getCurrentUser()
    if (!user) redirect(`/connexion?returnTo=${encodeURIComponent(PATHNAME)}`)
    if (user.role !== 'medecin') redirect('/403')

    return (
        <DashboardLayout role="medecin" user={user}>
            <DoctorConsultations />
        </DashboardLayout>
    )
}
