import {proxyPublicAuthRequest} from '@/lib/public-auth-proxy'

export async function POST(request: Request) {
    return proxyPublicAuthRequest(
        request,
        'password-reset/confirm',
        'Impossible de réinitialiser le mot de passe. Veuillez réessayer plus tard.',
    )
}
