export interface Workspace {
  workspaceId: string;
  userId: string; // User who created the workspace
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
}
