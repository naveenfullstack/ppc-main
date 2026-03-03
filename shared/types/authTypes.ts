export interface User {
  otpExpiresAt: string | number | Date;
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
  profileImage?: string; // Legacy field for Google profile images
  assetId?: string; // Asset ID for custom uploaded profile images
  newAccount?: boolean;
  isBlocked?: boolean;
  isGoogleAuth?: boolean;
  s3Url?: string; // S3 URL for profile images
  twoStepEnabled?: boolean;
  address?: string;
  city?: string;
  country?: string;
  zipCode?: string;
  contactNumber?: string;
}

export interface SignupRequest {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  country?: string;
  contactNumber?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
  rememberMe?: boolean;
}

export interface UpdateUserRequest {
  firstName?: string;
  lastName?: string;
  email?: string;
  password?: string;
  currentPassword?: string; // Required when changing password
  assetId?: string; // Asset ID for profile image
  s3Url?: string; // S3 URL for profile image
  twoStepEnabled?: boolean; // Enable/disable two-step verification
  address?: string;
  city?: string;
  country?: string;
  zipCode?: string;
  contactNumber?: string;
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
