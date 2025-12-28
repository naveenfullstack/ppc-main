export interface Workspace {
  workspaceId: string;
  superAdmins: string[]; // Array of user IDs who are super admins
  assetId?: string; // URL or base64 encoded image
  s3Url: string;
  companyName: string;
  subscriptionId?: string; // Reference to subscription in subscriptions table
  createdAt: string;
  updatedAt: string;
}

export interface CreateWorkspaceInput {
  assetId?: string;
  s3Url: string;
  companyName: string;
  businessType: string;
  industry: string;
  country: string;
  websiteURL?: string;
  address: string;
  primaryContactNumber: string;
  secondaryContactNumber?: string;
  googleMapsURL?: string;
  billingDate?: string;
  billingID: string;
  planID: string;
}

export interface UpdateWorkspaceInput {
  assetId?: string;
  companyName?: string;
  businessType?: string;
  industry?: string;
  country?: string;
  websiteURL?: string;
  address?: string;
  primaryContactNumber?: string;
  secondaryContactNumber?: string;
  googleMapsURL?: string;
  superAdmins?: string[];
  s3Url?: string;
}
