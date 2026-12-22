import {proxyPublicAuthRequest} from '@/lib/public-auth-proxy'

export async function POST(request: Request) {
    return proxyPublicAuthRequest(
        request,
        'activation/confirm',
        'Impossible d’activer le compte. Veuillez réessayer plus tard.',
    )
}
