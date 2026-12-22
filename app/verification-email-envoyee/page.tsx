import type {Metadata} from 'next'
import {EmailVerificationPendingForm} from '@/components/email-verification-forms'

type VerificationEmailSentPageProps = {
    searchParams: Promise<{email?: string}>
}

export const metadata: Metadata = {
    referrer: 'no-referrer',
}

export default async function VerificationEmailSentPage({searchParams}: VerificationEmailSentPageProps) {
    const {email} = await searchParams
    return <EmailVerificationPendingForm initialEmail={email ?? ''}/>
}
