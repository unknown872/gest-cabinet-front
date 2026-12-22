import {proxyPublicAuthRequest} from '@/lib/public-auth-proxy'

export async function POST(request: Request) {
    return proxyPublicAuthRequest(
        request,
        'activation/request',
        'Impossible d’envoyer le lien d’activation. Veuillez réessayer plus tard.',
    )
}
