interface PasswordChangedTemplateParams {
  firstName?: string;
}

export const getPasswordChangedTemplate = ({ firstName }: PasswordChangedTemplateParams) => {
  const htmlBody = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Password Changed Successfully</title>
</head>
<body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f4f4f4;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
    <tr>
      <td align="center" style="padding: 40px 0;">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="background-color: #ffffff; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
          <!-- Header -->
          <tr>
            <td align="center" style="padding: 40px 40px 20px 40px;">
              <div style="width: 60px; height: 60px; background-color: #28a745; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; margin-bottom: 20px;">
                <span style="color: #ffffff; font-size: 30px;">✓</span>
              </div>
              <h1 style="margin: 0; color: #333333; font-size: 28px; font-weight: 600;">Password Changed Successfully</h1>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding: 0 40px 20px 40px;">
              ${firstName ? `<p style="margin: 0 0 20px 0; color: #666666; font-size: 16px; line-height: 24px;">
                Hi ${firstName},
              </p>` : ''}
              <p style="margin: 0 0 20px 0; color: #666666; font-size: 16px; line-height: 24px;">
                Your password has been successfully changed. You can now use your new password to log in to your account.
              </p>
              <p style="margin: 0 0 20px 0; color: #666666; font-size: 16px; line-height: 24px;">
                If you did not make this change, please contact our support team immediately.
              </p>
            </td>
          </tr>
          <!-- Security Notice -->
          <tr>
            <td style="padding: 20px 40px 40px 40px; border-top: 1px solid #eeeeee;">
              <p style="margin: 0 0 10px 0; color: #999999; font-size: 12px; line-height: 18px;">
                <strong>Security Tip:</strong> Keep your password safe and never share it with anyone.
              </p>
              <p style="margin: 0; color: #999999; font-size: 12px; line-height: 18px;">
                For your security, we recommend using a strong, unique password that you don't use on other websites.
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
Password Changed Successfully
${firstName ? `
Hi ${firstName},
` : ''}
Your password has been successfully changed. You can now use your new password to log in to your account.

If you did not make this change, please contact our support team immediately.

Security Tip: Keep your password safe and never share it with anyone.

For your security, we recommend using a strong, unique password that you don't use on other websites.

© ${new Date().getFullYear()} Pepcut. All rights reserved.
  `;

  return {
    subject: 'Password Changed Successfully - Pepcut',
    htmlBody,
    textBody,
  };
};
