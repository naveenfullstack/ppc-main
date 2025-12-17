export interface Workspace {
  workspaceId: string;
  superAdmins: string[]; // Array of user IDs who are super admins
  logo?: string; // URL or base64 encoded image
  companyName: string;
  businessType: string;
  industry: string;
  country: string;
  websiteURL?: string;
  address: string;
  primaryContactNumber: string;
  secondaryContactNumber?: string;
  googleMapsURL?: string;
  billingDate: string;
  billingID: string;
  planID: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateWorkspaceInput {
  logo?: string;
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
  logo?: string;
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
