import { Resend } from 'resend';
import { env } from '../config/env';

export interface BookingReceiptPayload {
  bookingRef: string;
  branchName: string;
  branchAddress: string;
  branchPhone: string;
  categoryName: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  whatsappNumber?: string | null;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  totalAmount: number;
  paymentMethod: string;
  paymentStatus: string;
}

class NotificationService {
  private resend: Resend | null = null;

  constructor() {
    if (env.RESEND_API_KEY && !env.RESEND_API_KEY.includes('xxx')) {
      this.resend = new Resend(env.RESEND_API_KEY);
    }
  }

  public async sendBookingConfirmation(payload: BookingReceiptPayload): Promise<{
    emailSent: boolean;
    smsSent: boolean;
    whatsappSent: boolean;
  }> {
    const [emailSent, smsSent, whatsappSent] = await Promise.all([
      this.sendResendEmailReceipt(payload),
      this.sendSmsAlert(payload),
      this.sendWhatsAppAlert(payload),
    ]);

    return { emailSent, smsSent, whatsappSent };
  }

  private async sendResendEmailReceipt(payload: BookingReceiptPayload): Promise<boolean> {
    const formattedTotal = `₦${new Intl.NumberFormat('en-NG').format(payload.totalAmount)}`;
    const qrPayload = encodeURIComponent(payload.bookingRef);
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${qrPayload}`;

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Reservation Receipt - ${payload.bookingRef}</title>
</head>
<body style="margin:0;padding:24px 12px;background:#FAF8F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#091E32;">
  <div style="max-width:580px;margin:0 auto;background:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E6E2DA;">
    <div style="background:#091E32;padding:28px 24px;text-align:center;border-bottom:3px solid #166970;">
      <div style="color:#EAF3F3;font-size:11px;letter-spacing:3px;font-weight:700;text-transform:uppercase;">Travel View Hotels</div>
      <h1 style="margin:8px 0 0;color:#FFFFFF;font-size:22px;font-weight:700;">Reservation Confirmed</h1>
      <div style="margin-top:6px;color:#FAF8F5;font-size:13px;opacity:0.85;">${payload.branchName}</div>
    </div>

    <div style="padding:24px;">
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#091E32;">
        Dear <strong>${payload.guestName}</strong>,<br/>
        Thank you for reserving with Travel View Hotels. Present your booking reference at Front Desk upon arrival for instant room assignment and check-in.
      </p>

      <div style="background:#FAF8F5;border:2px dashed #E6E2DA;border-radius:12px;padding:18px;text-align:center;margin:20px 0;">
        <div style="font-size:10px;letter-spacing:2px;text-transform:uppercase;color:#525C68;font-weight:700;">Official Booking Reference</div>
        <div style="font-family:monospace;font-size:26px;font-weight:900;color:#091E32;letter-spacing:3px;margin:6px 0;">${payload.bookingRef}</div>
        <img src="${qrUrl}" alt="Check-in QR ${payload.bookingRef}" width="110" height="110" style="margin:8px auto 0;display:block;border-radius:8px;" />
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:13.5px;">
        <tr><td style="padding:10px 0;color:#525C68;border-bottom:1px solid #E6E2DA;">Branch</td><td style="padding:10px 0;text-align:right;font-weight:700;color:#091E32;border-bottom:1px solid #E6E2DA;">${payload.branchName}</td></tr>
        <tr><td style="padding:10px 0;color:#525C68;border-bottom:1px solid #E6E2DA;">Room Category</td><td style="padding:10px 0;text-align:right;font-weight:700;color:#091E32;border-bottom:1px solid #E6E2DA;">${payload.categoryName}</td></tr>
        <tr><td style="padding:10px 0;color:#525C68;border-bottom:1px solid #E6E2DA;">Check-In</td><td style="padding:10px 0;text-align:right;font-weight:700;color:#091E32;border-bottom:1px solid #E6E2DA;">${payload.checkInDate}</td></tr>
        <tr><td style="padding:10px 0;color:#525C68;border-bottom:1px solid #E6E2DA;">Check-Out</td><td style="padding:10px 0;text-align:right;font-weight:700;color:#091E32;border-bottom:1px solid #E6E2DA;">${payload.checkOutDate} (${payload.nights} night${payload.nights > 1 ? 's' : ''})</td></tr>
        <tr><td style="padding:10px 0;color:#525C68;border-bottom:1px solid #E6E2DA;">Payment</td><td style="padding:10px 0;text-align:right;font-weight:700;color:#091E32;border-bottom:1px solid #E6E2DA;">${payload.paymentMethod} • ${payload.paymentStatus}</td></tr>
        <tr><td style="padding:14px 0;font-weight:800;font-size:15px;color:#091E32;">Total Amount</td><td style="padding:14px 0;text-align:right;font-weight:900;font-size:17px;color:#166970;">${formattedTotal}</td></tr>
      </table>

      <div style="margin-top:18px;padding:12px 14px;background:#EAF3F3;border-left:4px solid #166970;border-radius:0 8px 8px 0;font-size:12.5px;color:#091E32;">
        <strong>Branch Address:</strong> ${payload.branchAddress}<br/>
        <strong>Front Desk Hotline:</strong> ${payload.branchPhone}
      </div>
    </div>

    <div style="background:#FAF8F5;padding:16px;text-align:center;font-size:11px;color:#525C68;border-top:1px solid #E6E2DA;">
      Travel View Hotels • Multi-Branch Hospitality Group
    </div>
  </div>
</body>
</html>`;

    if (!this.resend) {
      console.log(
        `[NotificationService:Email:Simulated] To=${payload.guestEmail} Ref=${payload.bookingRef} Branch=${payload.branchName} Total=${formattedTotal}`
      );
      return false;
    }

    try {
      const { error } = await this.resend.emails.send({
        from: env.EMAIL_FROM,
        to: [payload.guestEmail],
        subject: `Booking Confirmed (${payload.bookingRef}) — ${payload.branchName}`,
        html,
      });
      if (error) {
        console.error('[NotificationService:Resend] Error:', error);
        return false;
      }
      return true;
    } catch (err) {
      console.error('[NotificationService:Resend] Exception:', err);
      return false;
    }
  }

  private async sendSmsAlert(payload: BookingReceiptPayload): Promise<boolean> {
    const message =
      `Travel View Hotel ${payload.branchName}: Reservation ${payload.bookingRef} confirmed for ${payload.categoryName} ` +
      `(${payload.checkInDate} to ${payload.checkOutDate}). Payment: ${payload.paymentStatus}. Hotline: ${payload.branchPhone}`;

    if (env.SMS_PROVIDER === 'termii' && env.TERMII_API_KEY) {
      try {
        const res = await fetch('https://api.ng.termii.com/api/sms/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: payload.guestPhone,
            from: env.TERMII_SENDER_ID,
            sms: message,
            type: 'plain',
            channel: 'generic',
            api_key: env.TERMII_API_KEY,
          }),
        });
        return res.ok;
      } catch (err) {
        console.error('[NotificationService:Termii] SMS error:', err);
        return false;
      }
    }

    console.log(`[NotificationService:SMS:${env.SMS_PROVIDER}] To=${payload.guestPhone} | ${message}`);
    return false;
  }

  private async sendWhatsAppAlert(payload: BookingReceiptPayload): Promise<boolean> {
    const target = payload.whatsappNumber || payload.guestPhone;
    const message =
      `Travel View Hotel (${payload.branchName}) — Booking Ref: ${payload.bookingRef}\n` +
      `Category: ${payload.categoryName}\nDates: ${payload.checkInDate} -> ${payload.checkOutDate}\n` +
      `Status: ${payload.paymentStatus}`;

    console.log(`[NotificationService:WhatsApp] To=${target} | ${message.replace(/\n/g, ' | ')}`);
    return false;
  }

  public async sendStaffInviteEmail(payload: {
    email: string;
    fullName: string;
    roleLabel: string;
    branchName?: string | null;
    inviteUrl: string;
    logoUrl?: string | null;
    websiteName?: string | null;
  }): Promise<boolean> {
    const brandName = payload.websiteName || 'Travel View Hotels';
    const logoCell = payload.logoUrl
      ? `<td style="width:48px;vertical-align:middle;padding-right:12px;">
          <img src="${payload.logoUrl}" alt="${brandName}" width="44" height="44" style="display:block;width:44px;height:44px;object-fit:contain;background:#FFFFFF;border-radius:10px;padding:3px;" />
        </td>`
      : '';
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Welcome to ${brandName}</title>
</head>
<body style="margin:0;padding:24px 12px;background:#FAF8F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#091E32;">
  <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E6E2DA;">
    <div style="background:#091E32;padding:22px 24px;border-bottom:3px solid #166970;">
      <table role="presentation" style="width:100%;border-collapse:collapse;">
        <tr>
          ${logoCell}
          <td style="vertical-align:middle;text-align:left;">
            <div style="color:#EAF3F3;font-size:11px;letter-spacing:2.5px;font-weight:700;text-transform:uppercase;">${brandName}</div>
            <h1 style="margin:4px 0 0;color:#FFFFFF;font-size:20px;font-weight:700;">Welcome to the Team!</h1>
          </td>
        </tr>
      </table>
    </div>
    <div style="padding:26px;">
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;">
        Hello <strong>${payload.fullName}</strong>,
      </p>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#334155;">
        We are delighted to welcome you to <strong>Travel View Hotels</strong>. Your staff portal account has been authorized as
        <strong>${payload.roleLabel}</strong>${payload.branchName ? ` at <strong>${payload.branchName}</strong>` : ' (Corporate HQ)'}.
      </p>
      <div style="text-align:center;margin:26px 0;">
        <a href="${payload.inviteUrl}" style="display:inline-block;padding:14px 28px;background:#166970;color:#FFFFFF;text-decoration:none;border-radius:12px;font-weight:700;font-size:14px;">
          Create Password &amp; Activate Account
        </a>
      </div>
      <p style="margin:0;font-size:12px;color:#64748B;line-height:1.5;">
        This invitation link expires in 72 hours. If the button doesn't open, copy this link:<br/>
        <span style="word-break:break-all;color:#091E32;">${payload.inviteUrl}</span>
      </p>
    </div>
  </div>
</body>
</html>`;

    if (!this.resend) {
      console.log(`[NotificationService:StaffInvite:Simulated] To=${payload.email} | URL=${payload.inviteUrl}`);
      return false;
    }

    try {
      const { error } = await this.resend.emails.send({
        from: env.EMAIL_FROM,
        to: payload.email,
        subject: `Welcome to Travel View Hotels — Activate Your ${payload.roleLabel} Account`,
        html,
      });
      if (error) {
        console.error('[NotificationService:Resend:StaffInvite] Error:', error);
        return false;
      }
      return true;
    } catch (err) {
      console.error('[NotificationService:Resend:StaffInvite] Failed:', err);
      return false;
    }
  }

  public async sendPasswordResetEmail(payload: {
    email: string;
    fullName: string;
    resetUrl: string;
  }): Promise<boolean> {
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Reset Your Password — Travel View Hotels</title>
</head>
<body style="margin:0;padding:24px 12px;background:#FAF8F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#091E32;">
  <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E6E2DA;">
    <div style="background:#091E32;padding:28px 24px;text-align:center;border-bottom:3px solid #166970;">
      <div style="color:#EAF3F3;font-size:11px;letter-spacing:3px;font-weight:700;text-transform:uppercase;">Travel View Hotels</div>
      <h1 style="margin:8px 0 0;color:#FFFFFF;font-size:22px;font-weight:700;">Password Reset Request</h1>
    </div>
    <div style="padding:26px;">
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;">
        Hello <strong>${payload.fullName}</strong>,
      </p>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#334155;">
        We received a request to reset your Travel View Hotels portal password. Click the button below to choose a new password.
      </p>
      <div style="text-align:center;margin:26px 0;">
        <a href="${payload.resetUrl}" style="display:inline-block;padding:14px 28px;background:#166970;color:#FFFFFF;text-decoration:none;border-radius:12px;font-weight:700;font-size:14px;">
          Reset My Password
        </a>
      </div>
      <p style="margin:0;font-size:12px;color:#64748B;line-height:1.5;">
        This link expires in 1 hour. If you did not request a password reset, you can safely ignore this email.<br/>
        <span style="word-break:break-all;color:#091E32;">${payload.resetUrl}</span>
      </p>
    </div>
  </div>
</body>
</html>`;

    if (!this.resend) {
      console.log(`[NotificationService:PasswordReset:Simulated] To=${payload.email} | URL=${payload.resetUrl}`);
      return false;
    }

    try {
      const { error } = await this.resend.emails.send({
        from: env.EMAIL_FROM,
        to: payload.email,
        subject: 'Reset Your Travel View Hotels Portal Password',
        html,
      });
      if (error) {
        console.error('[NotificationService:Resend:PasswordReset] Error:', error);
        return false;
      }
      return true;
    } catch (err) {
      console.error('[NotificationService:Resend:PasswordReset] Failed:', err);
      return false;
    }
  }
}

export const notificationService = new NotificationService();
