export interface Asset {
  assetId: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  s3Key: string;
  s3Url: string;
  uploadedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface UploadAssetInput {
  fileName: string;
  fileType: string;
  fileSize: number;
  base64Data: string;
  workspaceId?: string;
}
