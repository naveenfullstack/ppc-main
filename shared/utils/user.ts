import { User } from '../types/authTypes';

export const sanitizeUser = (user: User): Partial<User> => {
  const { password, oldPasswords, ...sanitized } = user;
  return sanitized;
};
