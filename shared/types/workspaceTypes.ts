export interface Workspace {
  workspaceId: string;
  superAdmins: string[]; // Array of user IDs who are super admins
  assetId?: string; // URL or base64 encoded image
  companyName: string;
  billingDate: string;
  billingID: string;
  planID: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateWorkspaceInput {
  assetId?: string;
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
  billingDate?: string;
  billingID?: string;
  planID?: string;
  superAdmins?: string[];
}
