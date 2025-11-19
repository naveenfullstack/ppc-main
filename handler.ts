import express, { Request, Response } from "express";
import serverless from "serverless-http";
import { validateHeaders } from "./middleware/header";

// Import routes
import authRoutes from "./routes/auth/handler";

const app = express();

app.use(express.json());

// Route handlers
app.use("/auth", validateHeaders, authRoutes);

app.use((_req: Request, res: Response) => {
    return res.status(404).json({
        error: "Not Found",
    });
});

export const handler = serverless(app);
