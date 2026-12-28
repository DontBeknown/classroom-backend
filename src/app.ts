import cors from "cors";
import express, { type RequestHandler } from "express";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./lib/auth.js";
import securityMiddleware from "./middleware/security.js";
import { handleApiError, loadSession, router } from "./routes/classroom.js";

export function createApp(protect: RequestHandler = securityMiddleware) {
    const app = express();
    app.use(cors({
        origin: process.env.FRONTEND_URL,
        methods: ["GET", "POST", "PUT", "DELETE"],
        credentials: true,
    }));

    app.use("/api", loadSession, protect);
    app.all("/api/auth/*splat", toNodeHandler(auth));
    app.use("/api", express.json(), router);
    app.use(handleApiError);

    app.get("/", (_req, res) => {
        res.send("Classroom API is running.");
    });
    return app;
}
