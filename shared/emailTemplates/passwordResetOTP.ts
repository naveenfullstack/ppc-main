interface OTPTemplateParams {
    otp: string;
    firstName?: string;
}

export const getPasswordResetOTPTemplate = ({ otp, firstName }: OTPTemplateParams) => {
    const htmlBody = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Password Reset OTP</title>
</head>
<body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f4f4f4;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
    <tr>
      <td align="center" style="padding: 40px 0;">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="background-color: #ffffff; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
          <!-- Header -->
          <tr>
            <td align="center" style="padding: 40px 40px 20px 40px;">
              <h1 style="margin: 0; color: #333333; font-size: 28px; font-weight: 600;">Password Reset</h1>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding: 0 40px 20px 40px;">
              ${firstName ? `<p style="margin: 0 0 20px 0; color: #666666; font-size: 16px; line-height: 24px;">
                Hi ${firstName},
              </p>` : ''}
              <p style="margin: 0 0 20px 0; color: #666666; font-size: 16px; line-height: 24px;">
                We received a request to reset your password. Please use the following One-Time Password (OTP) to complete the process:
              </p>
            </td>
          </tr>
          <!-- OTP Box -->
          <tr>
            <td align="center" style="padding: 0 40px 30px 40px;">
              <div style="background-color: #f8f9fa; border: 2px dashed #dee2e6; border-radius: 8px; padding: 30px; display: inline-block;">
                <span style="font-size: 36px; font-weight: 700; color: #333333; letter-spacing: 8px; font-family: 'Courier New', monospace;">
                  ${otp}
                </span>
              </div>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding: 0 40px 20px 40px;">
              <p style="margin: 0 0 10px 0; color: #666666; font-size: 14px; line-height: 20px;">
                This OTP will expire in <strong>15 minutes</strong>.
              </p>
              <p style="margin: 0 0 20px 0; color: #666666; font-size: 14px; line-height: 20px;">
                If you didn't request this password reset, please ignore this email or contact support if you have concerns.
              </p>
            </td>
          </tr>
          <!-- Security Notice -->
          <tr>
            <td style="padding: 20px 40px 40px 40px; border-top: 1px solid #eeeeee;">
              <p style="margin: 0; color: #999999; font-size: 12px; line-height: 18px;">
                For security reasons, never share this OTP with anyone. Pepcut will never ask you for this code.
              </p>
            </td>
          </tr>
        </table>
        <!-- Footer Text -->
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0">
          <tr>
            <td align="center" style="padding: 20px 0;">
              <p style="margin: 0; color: #999999; font-size: 12px;">
                © ${new Date().getFullYear()} Pepcut. All rights reserved.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;

    const textBody = `
Password Reset OTP
${firstName ? `
Hi ${firstName},
` : ''}
We received a request to reset your password. Please use the following One-Time Password (OTP) to complete the process:

OTP: ${otp}

This OTP will expire in 15 minutes.

If you didn't request this password reset, please ignore this email or contact support if you have concerns.

For security reasons, never share this OTP with anyone. Pepcut will never ask you for this code.

© ${new Date().getFullYear()} Pepcut. All rights reserved.
  `;

    return {
        subject: 'Password Reset OTP - Pepcut',
        htmlBody,
        textBody,
    };
};
