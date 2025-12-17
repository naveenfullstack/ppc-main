import { Request, Response } from "express";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { v4 as uuidv4 } from "uuid";
import multer from "multer";

const s3Client = new S3Client({
    region: process.env.REGION || "us-east-1",
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID || "",
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || "",
    }
});

const S3_BUCKET = process.env.S3_BUCKET_NAME || "";

// Configure multer for memory storage
const storage = multer.memoryStorage();
export const upload = multer({
    storage: storage,
    limits: {
        fileSize: 50 * 1024 * 1024, // 50MB limit
    },
});

export const uploadAsset = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).userId;

        if (!userId) {
            return res.status(401).json({ error: "Unauthorized - userId not found" });
        }

        const file = req.file;

        if (!file) {
            return res.status(400).json({
                error: "No file uploaded",
                message: "Please upload a file using the 'file' field in form-data",
            });
        }

        const fileName = file.originalname;
        const fileType = file.mimetype;
        const fileSize = file.size;
        const buffer = file.buffer;

        const assetId = uuidv4();
        const timestamp = new Date().toISOString();
        const fileExtension = fileName.split(".").pop();
        const s3Key = `assets/${assetId}.${fileExtension}`;

        try {
            const uploadParams = {
                Bucket: S3_BUCKET,
                Key: s3Key,
                Body: buffer,
                ContentType: fileType,
                Metadata: {
                    assetid: assetId,
                    filename: fileName,
                    filesize: fileSize.toString(),
                    filetype: fileType,
                    uploadedby: userId,
                    uploadedat: timestamp,
                }
            };

            await s3Client.send(new PutObjectCommand(uploadParams));

            const s3Url = `https://${S3_BUCKET}.s3.${process.env.REGION || "us-east-1"}.amazonaws.com/${s3Key}`;

            return res.status(201).json({
                message: "Asset uploaded successfully. Metadata will be saved automatically.",
                asset: {
                    assetId,
                    fileName,
                    fileSize,
                    fileType,
                    s3Key,
                    s3Url,
                    uploadedBy: userId,
                    createdAt: timestamp,
                }
            });
        } catch (s3Error) {
            console.error("S3 upload error:", s3Error);
            return res.status(500).json({
                error: "Failed to upload file to S3",
                details: s3Error instanceof Error ? s3Error.message : "Unknown error",
            });
        }
    } catch (error) {
        console.error("Error uploading asset:", error);
        return res.status(500).json({
            error: "Could not upload asset",
            details: error instanceof Error ? error.message : "Unknown error",
        });
    }
};
