import {notFound, redirect} from 'next/navigation'
import {AdminUserEdit} from '@/components/admin-user-edit'
import {DashboardLayout} from '@/components/dashboard-layout'
import {getCurrentUser} from '@/lib/session'

type AdminUserEditPageProps = {
    params: Promise<{id: string}>
}

export default async function AdminUserEditPage({params}: AdminUserEditPageProps) {
    const user = await getCurrentUser()
    if (!user) redirect('/connexion?returnTo=%2Fadmin%2Futilisateurs')
    if (user.role !== 'admin') redirect('/403')

    const {id} = await params
    const userId = Number(id)
    if (!Number.isSafeInteger(userId) || userId < 1) notFound()

    return (
        <DashboardLayout role="admin" user={user}>
            <AdminUserEdit userId={userId} />
        </DashboardLayout>
    )
}
