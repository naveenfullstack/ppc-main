export interface Attachment {
  assetId: string;
  s3Url: string;
  fileName: string;
  fileType: string;
}

export interface PaymentInfo {
  id: string;
  amount: number;
}


export interface Requirement {
  notes?: string;
  attachments: Attachment[];
  designURL?: string;
  priority?: string;
  expectedFunctionalities: string[];
}

export interface Process {
  processId: string;
  name: string;
  createdDate: string;
  lastUpdatedDate: string;
  isCompleted: boolean;
  attachments: Attachment[];
  url?: string;
  approvelRequired?: boolean;
  userApprovelResponce?: boolean | null;
  userInputRequred?: boolean;
  userComment?: string;
}

export interface WorkRequest {
  requestId: string;
  projectName: string;
  type: string;
  description?: string;
  workspaceId: string;
  projectId: string;
  isCompleted: boolean;
  amount?: number;
  paymentInfo: PaymentInfo[];
  requirement: Requirement;
  process: Process[];
  createdAt: string;
  updatedAt: string;
  noBudget?: boolean;
}

export interface CreateWorkRequestBody {
  projectName: string;
  type: string;
  description?: string;
  workspaceId: string;
  projectId: string;
  isCompleted: boolean;
  amount?: number;
  paymentInfo: PaymentInfo[];
  requirement: Requirement;
  process?: Process[];
  noBudget?: boolean;
}

export interface UpdateWorkRequestBody {
  projectName?: string;
  type?: string;
  description?: string;
  isCompleted?: boolean;
  amount?: number;
  noBudget?: boolean;
  paymentInfo?: PaymentInfo[];
  requirement?: Requirement;
}

export interface AddProcessBody {
  name: string;
  isCompleted?: boolean;
  attachments?: Attachment[];
  url?: string;
  approvelRequired?: boolean;
  userApprovelResponce?: boolean | null;
  userInputRequred?: boolean;
  userComment?: string;
}

export interface UpdateProcessBody {
  name?: string;
  isCompleted?: boolean;
  attachments?: Attachment[];
  approvelRequired?: boolean;
  userApprovelResponce?: boolean | null;
  userInputRequred?: boolean;
  userComment?: string;
}
