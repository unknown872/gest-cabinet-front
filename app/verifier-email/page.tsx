import type {Metadata} from 'next'
import {EmailVerificationConfirmForm} from '@/components/email-verification-forms'

type EmailVerificationPageProps = {
    searchParams: Promise<{token?: string}>
}

export const metadata: Metadata = {
    referrer: 'no-referrer',
}

export default async function EmailVerificationPage({searchParams}: EmailVerificationPageProps) {
    const {token} = await searchParams
    return <EmailVerificationConfirmForm initialToken={token ?? ''}/>
}
