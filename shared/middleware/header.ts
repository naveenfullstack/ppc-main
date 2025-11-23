import { Request, Response, NextFunction } from 'express';

const REQUIRED_API_KEY = process.env.REQUIRED_API_KEY;
const REQUIRED_CLIENT_ID = process.env.REQUIRED_CLIENT_ID;

export const validateHeaders = (req: Request, res: Response, next: NextFunction): void => {
    const apiKey = req.headers['x-api-key'] || req.headers['apikey'];
    const clientId = req.headers['x-client-id'] || req.headers['clientid'];

    if (!apiKey || apiKey !== REQUIRED_API_KEY || !clientId || clientId !== REQUIRED_CLIENT_ID) {
        res.status(401).json({ error: 'Invalid or missing API key or client ID' });
        return;
    }

    next();
};