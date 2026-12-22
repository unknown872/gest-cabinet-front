import {proxyPublicAuthRequest} from '@/lib/public-auth-proxy'

export async function POST(request: Request) {
    return proxyPublicAuthRequest(
        request,
        'email-verification/confirm',
        'Impossible de confirmer l’adresse e-mail. Veuillez réessayer plus tard.',
    )
}
