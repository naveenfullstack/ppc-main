import express, { Request, Response } from "express";
import serverless from "serverless-http";
import cors from "cors";
import { validateHeaders } from "./shared/middleware/header";
import { authenticateToken } from "./shared/middleware/auth";

// Import routes
import authRoutes from "./routes/auth/handler";
import workspaceRoutes from "./routes/workspace/handler";
import sharedRoutes from "./routes/shared/handler";
import earlyAccessRoutes from "./routes/early-access/handler";
import domainRoutes from "./routes/domain/handler";
import passwordRoutes from "./routes/passwords/handler";
import emailRoutes from "./routes/email/handler";

const app = express();

// CORS configuration
app.use(cors({
    origin: '*', // Allow all origins, or specify your frontend URL: 'http://localhost:3000'
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-api-key', 'apikey', 'x-client-id', 'clientid'],
    credentials: true
}));

app.use(express.json());

// Route handlers
app.use("/main/auth", validateHeaders, authRoutes);
app.use("/main/workplaces", validateHeaders, workspaceRoutes);
app.use("/main/shared", validateHeaders, authenticateToken, sharedRoutes);
app.use("/main/early-access", validateHeaders, earlyAccessRoutes);
app.use("/main/domain", validateHeaders, domainRoutes);
app.use("/main/passwords", validateHeaders, passwordRoutes);   
app.use("/main/email", validateHeaders, emailRoutes);

app.use((_req: Request, res: Response) => {
    return res.status(404).json({
        error: "Not Found",
    });
});

export const handler = serverless(app);

