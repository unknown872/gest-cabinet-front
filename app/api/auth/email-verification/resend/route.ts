import {proxyPublicAuthRequest} from '@/lib/public-auth-proxy'

export async function POST(request: Request) {
    return proxyPublicAuthRequest(
        request,
        'email-verification/resend',
        'Impossible de renvoyer l’e-mail de confirmation. Veuillez réessayer plus tard.',
    )
}
