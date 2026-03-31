import { Request, Response } from 'express';
import { sendEmail as sendEmailUtil } from '../../shared/utils/ses';

interface SendEmailRequestBody {
    sendTo: string | string[];
    subject: string;
    body: string;
    isHtml?: boolean;
}

export const sendEmail = async (req: Request, res: Response): Promise<void> => {
    try {
        const { sendTo, subject, body, isHtml = true } = req.body as SendEmailRequestBody;

        if (!sendTo || !subject || !body) {
            res.status(400).json({
                success: false,
                error: 'Missing required fields: sendTo, subject, body'
            });
            return;
        }

        await sendEmailUtil({
            to: sendTo,
            subject: subject,
            htmlBody: isHtml ? body : '',
            textBody: isHtml ? '' : body,
            from: 'Pepcut <noreply@pepcut.com>'
        });

        res.status(200).json({
            success: true,
            message: 'Email sent successfully'
        });

    } catch (error: any) {
        console.error('Error sending email:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to send email',
            message: error.message
        });
    }
};
