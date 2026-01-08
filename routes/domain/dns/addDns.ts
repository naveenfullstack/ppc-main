import { Request, Response } from 'express';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import axios from 'axios';

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);

interface AddDnsRecordBody {
    type: string; // DNS record type
    name: string; // DNS record name (e.g., subdomain.example.com)
    content: string; // Record content (used for simple types like A, AAAA, CNAME, TXT, NS, PTR)
    ttl?: number; // Time to live (1 for auto, default: 1)

    // Proxy settings (for A, AAAA, CNAME)
    proxied?: boolean;

    // Priority-based records (MX, SRV, URI, HTTPS, SVCB)
    priority?: number;

    // SRV, URI specific
    weight?: number;
    port?: number;
    target?: string;

    // CAA specific
    flags?: number | string;
    tag?: string;

    // CERT specific
    certificate?: string;

    // DNSKEY specific
    protocol?: number;
    algorithm?: number;
    publicKey?: string;

    // DS specific
    keyTag?: number;
    digestType?: number;
    digest?: string;

    // LOC specific (latitude, longitude, etc.) - sent as data object
    data?: any;

    // NAPTR specific
    order?: number;
    preference?: number;
    service?: string;
    regex?: string;
    replacement?: string;

    // SMIMEA, TLSA specific
    usage?: number;
    selector?: number;
    matchingType?: number;

    // SSHFP specific
    fingerprint?: string;
}

interface CloudflareDnsResponse {
    success: boolean;
    errors: Array<{
        code: number;
        message: string;
    }>;
    messages: string[];
    result: {
        id: string;
        type: string;
        name: string;
        content: string;
        proxiable: boolean;
        proxied: boolean;
        ttl: number;
        [key: string]: any;
    } | null;
}

export const addDnsRecord = async (req: Request, res: Response): Promise<void> => {
    try {
        const { workspaceId, zoneId } = req.params;
        const { type, name, content, ttl = 1, priority, proxied = false }: AddDnsRecordBody = req.body;

        // Validate required fields
        if (!type || !name || !content) {
            res.status(400).json({
                error: 'type, name, and content are required',
            });
            return;
        }

        // Validate environment variables
        if (!process.env.CLOUDFLARE_BEARER_TOKEN) {
            res.status(500).json({
                error: 'Cloudflare configuration is missing',
            });
            return;
        }

        // Verify the zone exists in the database and belongs to the workspace
        const domainQueryResult = await docClient.send(new QueryCommand({
            TableName: process.env.DOMAINS_TABLE!,
            IndexName: 'ZoneIdIndex',
            KeyConditionExpression: 'zoneId = :zoneId',
            ExpressionAttributeValues: {
                ':zoneId': zoneId,
            },
        }));

        if (!domainQueryResult.Items || domainQueryResult.Items.length === 0) {
            res.status(404).json({
                error: 'Zone not found in database',
            });
            return;
        }

        const domainResult = domainQueryResult.Items[0];

        if (domainResult.workspaceId !== workspaceId) {
            res.status(403).json({
                error: 'Zone does not belong to this workspace',
            });
            return;
        }

        // Prepare DNS record data based on record type
        const recordType = type.toUpperCase();
        const dnsRecordData: any = {
            type: recordType,
            name,
            ttl,
        };

        // Build record data based on type
        switch (recordType) {
            case 'A':
            case 'AAAA':
                dnsRecordData.content = content;
                dnsRecordData.proxied = proxied || false;
                break;

            case 'CNAME':
                dnsRecordData.content = content;
                dnsRecordData.proxied = proxied || false;
                break;

            case 'MX':
                dnsRecordData.content = content;
                if (priority !== undefined) dnsRecordData.priority = priority;
                break;

            case 'TXT':
            case 'NS':
            case 'PTR':
                dnsRecordData.content = content;
                break;

            case 'SRV':
                if (priority !== undefined) dnsRecordData.priority = priority;
                if (req.body.weight !== undefined) dnsRecordData.data = {
                    ...dnsRecordData.data,
                    weight: req.body.weight,
                };
                if (req.body.port !== undefined) dnsRecordData.data = {
                    ...dnsRecordData.data,
                    port: req.body.port,
                };
                if (req.body.target) dnsRecordData.data = {
                    ...dnsRecordData.data,
                    target: req.body.target,
                };
                dnsRecordData.data = {
                    service: req.body.target || content,
                    proto: '_tcp',
                    name,
                    priority: priority || 0,
                    weight: req.body.weight || 0,
                    port: req.body.port || 0,
                    target: req.body.target || content,
                };
                break;

            case 'CAA':
                dnsRecordData.data = {
                    flags: req.body.flags || 0,
                    tag: req.body.tag || 'issue',
                    value: content,
                };
                break;

            case 'CERT':
                dnsRecordData.data = {
                    type: req.body.certType || 0,
                    key_tag: req.body.keyTag || 0,
                    algorithm: req.body.algorithm || 0,
                    certificate: req.body.certificate || content,
                };
                break;

            case 'DNSKEY':
                dnsRecordData.data = {
                    flags: req.body.flags || 257,
                    protocol: req.body.protocol || 3,
                    algorithm: req.body.algorithm || 13,
                    public_key: req.body.publicKey || content,
                };
                break;

            case 'DS':
                dnsRecordData.data = {
                    key_tag: req.body.keyTag || 0,
                    algorithm: req.body.algorithm || 13,
                    digest_type: req.body.digestType || 2,
                    digest: req.body.digest || content,
                };
                break;

            case 'HTTPS':
            case 'SVCB':
                if (priority !== undefined) dnsRecordData.priority = priority;
                dnsRecordData.data = {
                    priority: priority || 0,
                    target: req.body.target || content,
                    value: req.body.value || '',
                };
                break;

            case 'LOC':
                // LOC records have complex data structure
                dnsRecordData.data = req.body.data || {
                    lat_degrees: 0,
                    lat_minutes: 0,
                    lat_seconds: 0,
                    lat_direction: 'N',
                    long_degrees: 0,
                    long_minutes: 0,
                    long_seconds: 0,
                    long_direction: 'E',
                    altitude: 0,
                    size: 1,
                    precision_horz: 10000,
                    precision_vert: 10,
                };
                break;

            case 'NAPTR':
                dnsRecordData.data = {
                    order: req.body.order || 0,
                    preference: req.body.preference || 0,
                    flags: req.body.flags || '',
                    service: req.body.service || '',
                    regexp: req.body.regex || '',
                    replacement: req.body.replacement || content,
                };
                break;

            case 'OPENPGPKEY':
                dnsRecordData.data = {
                    public_key: req.body.publicKey || content,
                };
                break;

            case 'SMIMEA':
                dnsRecordData.data = {
                    usage: req.body.usage || 0,
                    selector: req.body.selector || 0,
                    matching_type: req.body.matchingType || 0,
                    certificate: req.body.certificate || content,
                };
                break;

            case 'SSHFP':
                dnsRecordData.data = {
                    algorithm: req.body.algorithm || 1,
                    type: req.body.fingerprintType || 1,
                    fingerprint: req.body.fingerprint || content,
                };
                break;

            case 'TLSA':
                dnsRecordData.data = {
                    usage: req.body.usage || 0,
                    selector: req.body.selector || 0,
                    matching_type: req.body.matchingType || 0,
                    certificate: req.body.certificate || content,
                };
                break;

            case 'URI':
                if (priority !== undefined) dnsRecordData.priority = priority;
                dnsRecordData.data = {
                    priority: priority || 0,
                    weight: req.body.weight || 0,
                    target: req.body.target || content,
                };
                break;

            default:
                // For any other record type, use content directly
                dnsRecordData.content = content;
        }

        // Create DNS record in Cloudflare
        const cloudflareResponse = await axios.post<CloudflareDnsResponse>(
            `${process.env.CLOUDFLARE_API_URL || 'https://api.cloudflare.com/client/v4'}/zones/${zoneId}/dns_records`,
            dnsRecordData,
            {
                headers: {
                    'Authorization': `Bearer ${process.env.CLOUDFLARE_BEARER_TOKEN}`,
                    'Content-Type': 'application/json',
                },
            }
        );

        const cloudflareData = cloudflareResponse.data;

        // Handle Cloudflare errors
        if (!cloudflareData.success || !cloudflareData.result) {
            res.status(400).json({
                success: false,
                errors: cloudflareData.errors,
                messages: cloudflareData.messages,
                result: null,
            });
            return;
        }

        // Return success response
        res.status(201).json({
            success: true,
            message: 'DNS record created successfully',
            result: cloudflareData.result,
        });
    } catch (error) {
        // Handle axios errors specifically
        if (axios.isAxiosError(error)) {
            const status = error.response?.status || 500;
            const errorData = error.response?.data;

            // If Cloudflare returned error details, return them
            if (errorData && errorData.errors) {
                res.status(status).json({
                    success: false,
                    error: 'Cloudflare API error',
                    errors: errorData.errors,
                    messages: errorData.messages || [],
                });
                return;
            }

            res.status(status).json({
                error: 'Failed to add DNS record to Cloudflare',
                details: error.message,
            });
            return;
        }

        res.status(500).json({
            error: 'Failed to add DNS record',
            details: error instanceof Error ? error.message : 'Unknown error',
        });
    }
};