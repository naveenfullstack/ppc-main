export interface User {
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
  username: string;
  password: string;
  oldPasswords: string[];
  lastLogin?: string;
  otp?: string;
  forgotPasswordToken?: string;
  createdAt: string;
  lastUpdated: string;
}

export interface SignupRequest {
  firstName: string;
  lastName: string;
  email: string;
  username: string;
  password: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface UpdateUserRequest {
  firstName?: string;
  lastName?: string;
  email?: string;
  password?: string;
}

export interface JWTPayload {
  userId: string;
  email: string;
  username: string;
  iat: number;
  exp: number;
}

export interface AuthResponse {
  message: string;
  token?: string;
  user?: Partial<User>;
}
