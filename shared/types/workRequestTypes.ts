export interface Attachment {
  s3Url: string;
  assetId: string;
  fileType: string;
  FileName: string;
}

export interface Process {
  processId: string;
  name: string;
  domain: string;
  createdDate: string;
  lastUpdatedDate: string;
  isCompleted: boolean;
  attachments: Attachment[];
  approval: boolean;
  approvalReq: boolean;
}

export interface Requirement {
  notes?: string;
  attachments: Attachment[];
  designURL?: string;
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  expectedFunctionalities: string[];
}

export interface WorkRequest {
  requestId: string;
  projectName: string;
  type: string;
  description?: string;
  workspaceId: string;
  isCompleted: boolean;
  expectedDeliveryDate?: string;
  budget?: number;
  noBudget: boolean;
  requirement: Requirement;
  process: Process[];
  createdAt: string;
  updatedAt: string;
  projectId: string;
}

export interface CreateWorkRequestBody {
  projectId: any;
  projectName: string;
  type: string;
  description?: string;
  workspaceId: string;
  expectedDeliveryDate?: string;
  budget?: number;
  noBudget?: boolean;
  requirement: {
    notes?: string;
    attachments?: Attachment[];
    designURL?: string;
    priority?: 'low' | 'medium' | 'high' | 'urgent';
    expectedFunctionalities: string[];
  };
  process?: Array<{
    name: string;
    domain: string;
    createdDate?: string;
    lastUpdatedDate?: string;
    isCompleted?: boolean;
    attachments?: Attachment[];
    approval?: boolean;
    approvalReq?: boolean;
  }>;
}

export interface UpdateWorkRequestBody {
  projectName?: string;
  type?: string;
  description?: string;
  isCompleted?: boolean;
  expectedDeliveryDate?: string;
  budget?: number;
  noBudget?: boolean;
  requirement?: Requirement;
}

export interface AddProcessBody {
  name: string;
  domain: string;
  isCompleted?: boolean;
  attachments?: Attachment[];
  approval?: boolean;
  approvalReq?: boolean;
}
