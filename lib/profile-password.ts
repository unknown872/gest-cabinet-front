export class ProfilePasswordError extends Error {
    constructor(message: string) {
        super(message)
        this.name = 'ProfilePasswordError'
    }
}

export async function changeProfilePassword(input: {
    currentPassword: string
    newPassword: string
}): Promise<void> {
    let response: Response
    try {
        response = await fetch('/api/backend/profile/password', {
            method: 'PUT',
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(input),
            cache: 'no-store',
        })
    } catch {
        throw new ProfilePasswordError('Impossible de contacter le serveur. Veuillez réessayer plus tard.')
    }

    if (!response.ok) {
        let message = 'Impossible de modifier le mot de passe. Veuillez réessayer.'
        try {
            const body: unknown = await response.json()
            if (
                typeof body === 'object'
                && body !== null
                && 'message' in body
                && typeof body.message === 'string'
                && body.message
            ) {
                message = body.message
            }
        } catch {
            // Some API errors may not include a JSON body.
        }
        throw new ProfilePasswordError(message)
    }
}
