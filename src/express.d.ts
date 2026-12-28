declare global {
    namespace Express {
        interface Request {
            user?: {
                rolle?: "admin" | "teacher" | "student";
            };
        }
    }
}

export { };