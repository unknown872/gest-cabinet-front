import {PasswordResetConfirmForm} from '@/components/password-reset-forms'
import type {Metadata} from 'next'

type PasswordResetPageProps = {
    searchParams: Promise<{token?: string}>
}

export const metadata: Metadata = {
    referrer: 'no-referrer',
}

export default async function PasswordResetPage({searchParams}: PasswordResetPageProps) {
    const {token} = await searchParams
    return <PasswordResetConfirmForm initialToken={token ?? ''}/>
}
