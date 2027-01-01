import {redirect} from 'next/navigation'
import {AdminSpecialties} from '@/components/admin-specialties'
import {DashboardLayout} from '@/components/dashboard-layout'
import {getCurrentUser} from '@/lib/session'

export default async function AdminDoctorSpecialtiesPage() {
    const user = await getCurrentUser()
    if (!user) redirect('/connexion?returnTo=%2Fadmin%2Fmedecins%2Fspecialites')
    if (user.role !== 'admin') redirect('/403')

    return <DashboardLayout role="admin" user={user}><AdminSpecialties/></DashboardLayout>
}
