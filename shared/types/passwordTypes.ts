export interface Password {
  passwordId: string;
  workspaceId: string;
  name: string;
  username: string;
  url: string;
  password: string; // This will be encrypted
  backupCodes: string[];
  googleAuth: boolean;
  email: string;
  notes: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CreatePasswordInput {
  workspaceId: string;
  name: string;
  username: string;
  url: string;
  password: string;
  backupCodes?: string[];
  googleAuth?: boolean;
  email: string;
  notes?: string;
  tags?: string[];
}

export interface UpdatePasswordInput {
  name?: string;
  username?: string;
  url?: string;
  password?: string;
  backupCodes?: string[];
  googleAuth?: boolean;
  email?: string;
  notes?: string;
  tags?: string[];
}
