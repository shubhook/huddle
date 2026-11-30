import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import { env } from "./utils/env";
import { appRouter } from "./routes";
import { setupWebSocket } from "./socket";
import { securityHeaders } from "./utils/security-headers";
import { rejectCrossSiteWrites } from "./utils/csrf";

/** The HTTP server with every route and the websocket attached, not yet listening. Tests start it on port 0. */
export function createServer() {
    const app = express();
    const server = setupWebSocket(app);

    // Do not announce the framework, and only believe X-Forwarded-For from a proxy we were told about.
    app.disable("x-powered-by");
    app.set("trust proxy", env.trustProxy);

    app.use(securityHeaders);
    app.use(express.json());
    app.use(cors({
        origin: env.clientOrigins,
        credentials: true,
    }));
    // After CORS, so preflights still get their headers. Before every route that changes data.
    app.use(rejectCrossSiteWrites);

    app.get('/health', (req, res) => {
        res.status(200).json({
            status: "ok"
        });
    });

    app.use(cookieParser());
    app.use(appRouter);

    return server;
}
