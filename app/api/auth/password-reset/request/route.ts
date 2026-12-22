import {proxyPublicAuthRequest} from '@/lib/public-auth-proxy'

export async function POST(request: Request) {
    return proxyPublicAuthRequest(
        request,
        'password-reset/request',
        'Impossible d’envoyer la demande de réinitialisation. Veuillez réessayer plus tard.',
    )
}
