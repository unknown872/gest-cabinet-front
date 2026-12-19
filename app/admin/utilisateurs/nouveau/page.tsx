import {redirect} from 'next/navigation'
import {AdminUserCreate} from '@/components/admin-user-create'
import {DashboardLayout} from '@/components/dashboard-layout'
import {getCurrentUser} from '@/lib/session'

export default async function AdminUserCreatePage() {
    const user = await getCurrentUser()
    if (!user) redirect('/connexion?returnTo=%2Fadmin%2Futilisateurs%2Fnouveau')
    if (user.role !== 'admin') redirect('/403')

    return (
        <DashboardLayout role="admin" user={user}>
            <AdminUserCreate/>
        </DashboardLayout>
    )
}
