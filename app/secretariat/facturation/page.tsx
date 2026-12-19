import {redirect} from 'next/navigation'
import {DashboardLayout} from '@/components/dashboard-layout'
import {SecretariatBilling} from '@/components/secretariat-billing'
import {getCurrentUser} from '@/lib/session'

const PATHNAME = '/secretariat/facturation'

export default async function SecretariatFacturationPage() {
    const user = await getCurrentUser()
    if (!user) redirect(`/connexion?returnTo=${encodeURIComponent(PATHNAME)}`)
    if (user.role !== 'secretariat') redirect('/403')

    return (
        <DashboardLayout role="secretariat" user={user}>
            <SecretariatBilling />
        </DashboardLayout>
    )
}
