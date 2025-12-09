export interface User {
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  oldPasswords: string[];
  workspaces?: string[];
  lastLogin?: string;
  otp?: string;
  forgotPasswordToken?: string;
  createdAt: string;
  lastUpdated: string;
  googleAuth?: boolean;
  profileImage?: string;
  newAccount?: boolean;
  isBlocked?: boolean;
  isGoogleAuth?: boolean;
}

export interface SignupRequest {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

export interface LoginRequest {
  email: string;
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
  iat: number;
  exp: number;
}

export interface AuthResponse {
  message: string;
  token?: string;
  user?: Partial<User>;
}
