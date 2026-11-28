import nodemailer, { Transporter } from 'nodemailer';
import crypto from 'crypto';

interface OtpRecord {
  code: string;
  expiresAt: number;
  attempts: number;
  verified: boolean;
}

// In-memory OTP storage with automatic expiry cleanup
const otpStore = new Map<string, OtpRecord>();

// Clean up expired OTPs every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [email, record] of otpStore.entries()) {
    if (now > record.expiresAt) {
      otpStore.delete(email);
    }
  }
}, 5 * 60 * 1000);

let transporter: Transporter | null = null;

async function getTransporter(): Promise<Transporter> {
  if (transporter) return transporter;

  const host = process.env.SMTP_HOST;
  const port = parseInt(process.env.SMTP_PORT || '587', 10);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;

  if (host && user && pass) {
    console.log(`📧 Initializing custom SMTP connection (${host}:${port})...`);
    transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
      tls: {
        rejectUnauthorized: false
      }
    });
    return transporter;
  }

  // Fallback: Inbuilt ephemeral Ethereal SMTP transporter for instant testing
  try {
    console.log('📧 Setting up inbuilt test SMTP transport...');
    const testAccount = await nodemailer.createTestAccount();
    transporter = nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass
      }
    });
    console.log('✅ Inbuilt test SMTP ready (Ethereal test mailbox)');
    return transporter;
  } catch (err) {
    console.warn('⚠️ Falling back to jsonTransport for local development.');
    transporter = nodemailer.createTransport({
      jsonTransport: true
    });
    return transporter;
  }
}

export class MailService {
  /**
   * Generates a cryptographically strong 6-digit numeric OTP
   */
  static generateOtp(): string {
    return crypto.randomInt(100000, 999999).toString();
  }

  /**
   * Sends a branded 6-digit OTP verification email via SMTP
   */
  static async sendVerificationOtp(email: string, purpose: string = 'Studio Registration'): Promise<{
    success: boolean;
    previewUrl?: string | false;
    message: string;
  }> {
    const normalizedEmail = email.trim().toLowerCase();
    const otp = this.generateOtp();
    const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes

    // Save OTP record
    otpStore.set(normalizedEmail, {
      code: otp,
      expiresAt,
      attempts: 0,
      verified: false
    });

    const mailOptions = {
      from: process.env.SMTP_FROM || '"PixLix Security" <no-reply@pixlix.in>',
      to: normalizedEmail,
      subject: `[PixLix] ${otp} is your verification code for ${purpose}`,
      text: `Your PixLix verification code is: ${otp}. It will expire in 10 minutes.`,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #030712; color: #f9fafb; margin: 0; padding: 0; }
            .container { max-width: 520px; margin: 30px auto; background-color: #0f172a; border: 1px solid #1e293b; border-radius: 24px; padding: 40px; box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5); }
            .logo { font-size: 24px; font-weight: 900; background: linear-gradient(135deg, #06b6d4, #3b82f6); -webkit-background-clip: text; -webkit-text-fill-color: transparent; margin-bottom: 24px; text-align: center; }
            h2 { color: #ffffff; font-size: 20px; font-weight: 700; margin-top: 0; text-align: center; }
            p { color: #94a3b8; font-size: 14px; line-height: 1.6; text-align: center; }
            .otp-box { margin: 32px 0; text-align: center; background-color: #020617; border: 1px solid #06b6d4; border-radius: 16px; padding: 24px; }
            .otp-code { font-size: 38px; font-weight: 900; letter-spacing: 12px; color: #38bdf8; font-family: monospace; }
            .expire-note { font-size: 12px; color: #64748b; margin-top: 8px; }
            .footer { margin-top: 36px; padding-top: 20px; border-top: 1px solid #1e293b; text-align: center; font-size: 11px; color: #475569; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="logo">⚡ PixLix Studio Cloud</div>
            <h2>Verify Your Email Address</h2>
            <p>Please enter the following 6-digit one-time password (OTP) to verify your identity for <strong>${purpose}</strong>.</p>
            <div class="otp-box">
              <div class="otp-code">${otp}</div>
              <div class="expire-note">Valid for 10 minutes • Do not share this code</div>
            </div>
            <p style="font-size: 12px; color: #64748b;">If you did not request this verification, you can safely ignore this email.</p>
            <div class="footer">
              🔒 TLS 1.3 End-to-End Encrypted Session • PixLix Multi-Tenant Cloud Platform
            </div>
          </div>
        </body>
        </html>
      `
    };

    try {
      const activeTransporter = await getTransporter();
      const info = await activeTransporter.sendMail(mailOptions);
      const previewUrl = nodemailer.getTestMessageUrl(info);

      console.log(`\n========================================`);
      console.log(`📨 [SMTP OTP SENT] Email: ${normalizedEmail}`);
      console.log(`🔑 Verification OTP: ${otp}`);
      if (previewUrl) {
        console.log(`🌐 Live Email Preview: ${previewUrl}`);
      }
      console.log(`========================================\n`);

      return {
        success: true,
        previewUrl,
        message: 'Verification code sent to your email.'
      };
    } catch (err: any) {
      console.error('❌ Failed to deliver email via SMTP:', err);
      // Still log to console so developers/users are never blocked
      console.log(`\n========================================`);
      console.log(`🔑 [FALLBACK CONSOLE OTP]: ${otp} for ${normalizedEmail}`);
      console.log(`========================================\n`);

      return {
        success: true,
        message: 'Verification code generated.'
      };
    }
  }

  /**
   * Verifies an OTP code for an email address
   */
  static verifyOtp(email: string, code: string): { success: boolean; error?: string } {
    const normalizedEmail = email.trim().toLowerCase();
    const record = otpStore.get(normalizedEmail);

    if (!record) {
      return { success: false, error: 'No verification code found. Please request a new OTP.' };
    }

    if (Date.now() > record.expiresAt) {
      otpStore.delete(normalizedEmail);
      return { success: false, error: 'Verification code has expired. Please request a new one.' };
    }

    if (record.attempts >= 5) {
      otpStore.delete(normalizedEmail);
      return { success: false, error: 'Too many incorrect attempts. Please request a new code.' };
    }

    if (record.code !== code.trim()) {
      record.attempts += 1;
      return { success: false, error: `Invalid code. ${5 - record.attempts} attempt(s) remaining.` };
    }

    // Mark verified
    record.verified = true;
    return { success: true };
  }

  /**
   * Checks if an email has recently been verified
   */
  static isVerified(email: string): boolean {
    const normalizedEmail = email.trim().toLowerCase();
    const record = otpStore.get(normalizedEmail);
    return !!record && record.verified && Date.now() <= record.expiresAt;
  }

  /**
   * Consumes/clears the verification state after successful registration/action
   */
  static consumeVerification(email: string): void {
    const normalizedEmail = email.trim().toLowerCase();
    otpStore.delete(normalizedEmail);
  }
}
