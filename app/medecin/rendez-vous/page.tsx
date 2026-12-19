import {redirect} from 'next/navigation'
import {DashboardLayout} from '@/components/dashboard-layout'
import {DoctorAppointments} from '@/components/doctor-appointments'
import {getCurrentUser} from '@/lib/session'

const PATHNAME = '/medecin/rendez-vous'

export default async function MedecinRendezVousPage() {
    const user = await getCurrentUser()
    if (!user) redirect(`/connexion?returnTo=${encodeURIComponent(PATHNAME)}`)
    if (user.role !== 'medecin') redirect('/403')

    return (
        <DashboardLayout role="medecin" user={user}>
            <DoctorAppointments />
        </DashboardLayout>
    )
}
