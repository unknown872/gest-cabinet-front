import type {Metadata} from 'next'
import {AccountActivationForm} from '@/components/account-activation-form'

type AccountActivationPageProps = {
    searchParams: Promise<{token?: string}>
}

export const metadata: Metadata = {
    referrer: 'no-referrer',
}

export default async function AccountActivationPage({searchParams}: AccountActivationPageProps) {
    const {token} = await searchParams
    return <AccountActivationForm initialToken={token ?? ''}/>
}
