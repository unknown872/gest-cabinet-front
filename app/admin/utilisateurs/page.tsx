import {redirect} from 'next/navigation'
import {AdminUsers} from '@/components/admin-users'
import {DashboardLayout} from '@/components/dashboard-layout'
import {getCurrentUser} from '@/lib/session'

export default async function AdminUsersPage() {
    const user = await getCurrentUser()
    if (!user) redirect('/connexion?returnTo=%2Fadmin%2Futilisateurs')
    if (user.role !== 'admin') redirect('/403')

    return (
        <DashboardLayout role="admin" user={user}>
            <AdminUsers/>
        </DashboardLayout>
    )
}
