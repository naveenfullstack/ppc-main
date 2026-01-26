import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';

const sesClient = new SESClient({ region: process.env.REGION || 'us-east-1' });

interface SendEmailParams {
  to: string | string[];
  subject: string;
  htmlBody: string;
  textBody: string;
  from?: string;
}

export const sendEmail = async ({ 
  to, 
  subject, 
  htmlBody, 
  textBody,
  from = 'Pepcut <noreply@pepcut.com>' 
}: SendEmailParams): Promise<void> => {
  const params = {
    Source: from,
    Destination: {
      ToAddresses: Array.isArray(to) ? to : [to],
    },
    Message: {
      Subject: {
        Data: subject,
        Charset: 'UTF-8',
      },
      Body: {
        Html: {
          Data: htmlBody,
          Charset: 'UTF-8',
        },
        Text: {
          Data: textBody,
          Charset: 'UTF-8',
        },
      },
    },
  };

  try {
    const command = new SendEmailCommand(params);
    await sesClient.send(command);
    console.log(`Email sent successfully to ${Array.isArray(to) ? to.join(', ') : to}`);
  } catch (error) {
    console.error('Error sending email:', error);
    throw new Error('Failed to send email');
  }
};
