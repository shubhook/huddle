declare global {
    namespace Express {
        interface Request {
            userId: string
            /** The Session row behind the JWT. Set by requireAuth. */
            sessionId: string
            /** Whether the session's user is a guest. Set by requireAuth, read by rejectGuests. */
            isGuest: boolean
            userRole: string
        }
    }
}

export {};