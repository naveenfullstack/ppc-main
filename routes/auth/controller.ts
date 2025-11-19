import { User } from './types';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'default-secret-key';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

// Helper method to generate JWT token
export const generateToken = (userId: string, email: string, username: string): string => {
  return jwt.sign(
    {
      userId,
      email,
      username,
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN } as jwt.SignOptions
  );
};

// Helper method to sanitize user data (remove password)
export const sanitizeUser = (user: User): Partial<User> => {
  const { password, oldPasswords, ...sanitized } = user;
  return sanitized;
};
