import {redirect} from 'next/navigation'
import {AdminDoctors} from '@/components/admin-doctors'
import {DashboardLayout} from '@/components/dashboard-layout'
import {getCurrentUser} from '@/lib/session'

export default async function AdminDoctorsPage() {
    const user = await getCurrentUser()
    if (!user) redirect('/connexion?returnTo=%2Fadmin%2Fmedecins')
    if (user.role !== 'admin') redirect('/403')

    return <DashboardLayout role="admin" user={user}><AdminDoctors/></DashboardLayout>
}
