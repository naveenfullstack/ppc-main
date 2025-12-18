import { User } from '../types/authTypes';

export const sanitizeUser = (user: User): Partial<User> => {
  const { password, oldPasswords, userId, ...sanitized } = user;
  return sanitized;
};
