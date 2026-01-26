import { User } from '../types/authTypes';

export const sanitizeUser = (user: User): Partial<User> => {
  const { password, oldPasswords, userId, otp, otpExpiresAt, ...sanitized } = user;
  return sanitized;
};
