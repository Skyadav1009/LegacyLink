import nodemailer from 'nodemailer';
import dotenv from 'dotenv';

dotenv.config();

// Create a reusable transporter object using environment configuration
const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST || process.env.SMTP_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.EMAIL_PORT || process.env.SMTP_PORT || '587', 10),
  secure: false, // true for 465, false for 587/other
  auth: {
    user: process.env.EMAIL_USERNAME || process.env.SMTP_USER,
    pass: process.env.EMAIL_PASSWORD || process.env.SMTP_PASS
  },
  tls: {
    rejectUnauthorized: false
  }
});

// Simple template renderer fallback if template/context provided
function renderTemplate(subject, template, context = {}) {
  const entries = Object.entries(context)
    .map(([k, v]) => `<div><strong>${k}:</strong> ${String(v)}</div>`) 
    .join('');
  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <div style="background: #0d6efd; color: #fff; padding: 16px;">
        <h2 style="margin: 0;">${process.env.APP_NAME || 'Alumni Portal'}</h2>
      </div>
      <div style="padding: 16px; background: #f8f9fa;">
        <h3 style="margin-top: 0;">${subject}</h3>
        ${template ? `<p style=\"color:#555\">Template: ${template}</p>` : ''}
        ${entries}
      </div>
      <div style="text-align:center; color:#888; font-size:12px; padding: 12px;">
        ${process.env.CLIENT_URL || process.env.FRONTEND_URL || ''}
      </div>
    </div>
  `;
}

export async function sendEmail({ to, subject, html, text, template, context }) {
  try {
    const mailOptions = {
      from: `${process.env.APP_NAME || 'Alumni Portal'} <${process.env.EMAIL_USERNAME || process.env.SMTP_USER || 'no-reply@example.com'}>`,
      to,
      subject,
      html: html || renderTemplate(subject || 'Notification', template, context),
      text: text || (template ? `${template} - ${JSON.stringify(context || {})}` : undefined)
    };

    const info = await transporter.sendMail(mailOptions);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('Email sending error:', error);
    return { success: false, error: error.message };
  }
}

export default { sendEmail };
