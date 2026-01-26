import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'default-secret-key';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

export const generateToken = (userId: string, email: string, expiresIn?: string): string => {
  return jwt.sign(
    {
      userId,
      email,
    },
    JWT_SECRET,
    { expiresIn: expiresIn || JWT_EXPIRES_IN } as jwt.SignOptions
  );
};
