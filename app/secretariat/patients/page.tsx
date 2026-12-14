import {getCurrentUser} from "@/lib/session";
import {redirect} from "next/navigation";
import {DashboardLayout} from "@/components/dashboard-layout";

const PATHNAME = '/secretariat/patient'

export default async function SecretariatPatientPage() {
    const user = await getCurrentUser()
    if (!user) redirect(`/connexion?returnTo=${encodeURIComponent(PATHNAME)}`)
    if (user.role !== 'secretariat') redirect('/403')

    return (
        <DashboardLayout role="secretariat" user={user}>
            Patients Page
        </DashboardLayout>
    )
}