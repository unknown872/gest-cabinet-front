import {redirect} from 'next/navigation'
import {DashboardLayout} from '@/components/dashboard-layout'
import {PatientInvoices} from '@/components/patient-invoices'
import {getCurrentUser} from '@/lib/session'

const PATHNAME = '/patient/factures'

export default async function PatientFacturesPage() {
    const user = await getCurrentUser()
    if (!user) redirect(`/connexion?returnTo=${encodeURIComponent(PATHNAME)}`)
    if (user.role !== 'patient') redirect('/403')

    return (
        <DashboardLayout role="patient" user={user}>
            <PatientInvoices />
        </DashboardLayout>
    )
}
