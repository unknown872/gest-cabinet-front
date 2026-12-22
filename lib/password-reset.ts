async function postPasswordResetRequest(path: string, payload: Record<string, string>) {
    let response: Response
    try {
        response = await fetch(path, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(payload),
        })
    } catch {
        throw new Error('Impossible de contacter le serveur. Veuillez réessayer plus tard.')
    }

    if (response.ok) return

    let message = response.status >= 500
        ? 'Impossible de contacter le serveur. Veuillez réessayer plus tard.'
        : 'La demande n’a pas pu être traitée. Vérifiez les informations saisies.'
    try {
        const body: unknown = await response.json()
        if (typeof body === 'object' && body !== null && !Array.isArray(body)) {
            const record = body as {message?: unknown}
            if (typeof record.message === 'string' && record.message.trim()) message = record.message
        }
    } catch {
        // The API may return a response without a JSON body.
    }
    throw new Error(message)
}

export function requestPasswordReset(email: string) {
    return postPasswordResetRequest('/api/auth/password-reset/request', {email})
}

export function confirmPasswordReset(token: string, newPassword: string) {
    return postPasswordResetRequest('/api/auth/password-reset/confirm', {token, newPassword})
}
