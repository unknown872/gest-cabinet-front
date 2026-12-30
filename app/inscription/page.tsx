import {MedicabOnboarding} from '@/components/medicab-onboarding'

export const dynamic = 'force-dynamic'

export default function SignupPage() {
    return <MedicabOnboarding googleClientId={process.env.GOOGLE_CLIENT_ID ?? ''}/>
}
