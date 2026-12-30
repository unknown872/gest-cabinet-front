import {NextResponse} from 'next/server'
import {findAccessToken, getJwtClaims, getLoginUser, SESSION_COOKIE, USER_COOKIE} from '@/lib/auth'

const backendBaseUrl = process.env.BACKEND_API_BASE_URL ?? 'http://localhost:8080'

export async function POST(request: Request) {
    let backendResponse: Response
    try {
        backendResponse = await fetch(`${backendBaseUrl}/api/auth/google`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: await request.text(),
            cache: 'no-store',
        })
    } catch (error) {
        console.error('Google auth proxy request failed:', error instanceof Error ? error.name : 'UnknownError')
        return Response.json({message: 'Impossible de contacter le serveur. Veuillez réessayer plus tard.'}, {status: 503})
    }

    let body: unknown
    try {
        body = await backendResponse.json()
    } catch {
        return Response.json({message: 'Réponse inattendue du serveur.'}, {status: 502})
    }

    if (!backendResponse.ok) {
        const record = typeof body === 'object' && body !== null ? body as Record<string, unknown> : {}
        return Response.json({message: typeof record.message === 'string' ? record.message : 'Connexion Google impossible.'}, {
            status: backendResponse.status >= 500 ? 503 : backendResponse.status,
        })
    }

    const result = typeof body === 'object' && body !== null && 'data' in body
        ? (body as {data: unknown}).data
        : body
    if (typeof result === 'object' && result !== null && (result as {profileRequired?: unknown}).profileRequired === true) {
        const profileResult = result as {email?: unknown; nom?: unknown; prenom?: unknown}
        return Response.json({
            profileRequired: true,
            profile: {
                email: typeof profileResult.email === 'string' ? profileResult.email : '',
                nom: typeof profileResult.nom === 'string' ? profileResult.nom : '',
                prenom: typeof profileResult.prenom === 'string' ? profileResult.prenom : '',
            },
        }, {status: 428, headers: {'Cache-Control': 'no-store'}})
    }

    const token = findAccessToken(body)
    if (!token) return Response.json({message: 'Réponse Google invalide.'}, {status: 502})
    const user = getLoginUser(body, token)
    const claims = getJwtClaims(token)
    if (!user || !claims || typeof claims.exp !== 'number' || !Number.isFinite(claims.exp) || claims.exp * 1000 <= Date.now()) {
        return Response.json({message: 'Réponse Google invalide.'}, {status: 502})
    }

    const response = NextResponse.json({user}, {headers: {'Cache-Control': 'no-store'}})
    const maxAge = Math.floor(claims.exp - Date.now() / 1000)
    const cookieOptions = {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax' as const,
        path: '/',
        maxAge,
    }
    response.cookies.set(SESSION_COOKIE, token, cookieOptions)
    response.cookies.set(USER_COOKIE, JSON.stringify(user), cookieOptions)
    return response
}
