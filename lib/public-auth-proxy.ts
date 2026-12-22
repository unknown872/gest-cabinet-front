const backendBaseUrl = process.env.BACKEND_API_BASE_URL ?? 'http://localhost:8080'

export async function proxyPublicAuthRequest(
    request: Request,
    backendPath: string,
    unavailableMessage: string,
) {
    try {
        const backendResponse = await fetch(`${backendBaseUrl}/api/auth/${backendPath}`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: await request.text(),
            cache: 'no-store',
        })

        const responseBody = await backendResponse.arrayBuffer()
        return new Response(responseBody.byteLength ? responseBody : null, {
            status: backendResponse.status,
            headers: {
                'Content-Type': backendResponse.headers.get('Content-Type') ?? 'application/json',
                'Cache-Control': 'no-store',
            },
        })
    } catch (error) {
        console.error('Public auth API proxy request failed:', error instanceof Error ? error.name : 'UnknownError')
        return Response.json({message: unavailableMessage}, {status: 502})
    }
}
