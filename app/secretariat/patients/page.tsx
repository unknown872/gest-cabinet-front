import {redirect} from 'next/navigation'
import {DashboardLayout} from '@/components/dashboard-layout'
import {SecretariatPatients} from '@/components/secretariat-patients'
import {getCurrentUser} from '@/lib/session'

const PATHNAME = '/secretariat/patients'

export default async function SecretariatPatientsPage() {
    const user = await getCurrentUser()
    if (!user) redirect(`/connexion?returnTo=${encodeURIComponent(PATHNAME)}`)
    if (user.role !== 'secretariat') redirect('/403')

    return (
        <DashboardLayout role="secretariat" user={user}>
            <SecretariatPatients />
        </DashboardLayout>
    )
}
