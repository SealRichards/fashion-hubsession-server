// utils/emailServices.js
const fs = require("fs");
const path = require("path");
const { Resend } = require("resend");

const BRAND_NAME = "Fashion Hubsession";
const BRAND_TAGLINE = "Style. Elegance. Confidence.";
const WHATSAPP_DISPLAY = "08021175935";
const INSTAGRAM_HANDLE = "@fashionhubsessionbyomodunni";

const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:3000";
const ADMIN_FRONTEND_URL =
  process.env.ADMIN_URL ||
  process.env.ADMIN_FRONTEND_URL ||
  "http://localhost:3001";
const PRODUCTION_LOGO_URL =
  process.env.EMAIL_LOGO_URL ||
  "https://www.fashionhubsession.com/main-logo-transparent.jpeg";

const LOCAL_LOGO_PATH = path.resolve(
  __dirname,
  "../assets/main-logo-transparent.jpeg"
);

const getLogoPayload = () => {
  try {
    if (fs.existsSync(LOCAL_LOGO_PATH)) {
      return {
        src: "cid:fh-logo",
        attachments: [
          {
            filename: "main-logo-transparent.jpeg",
            content: fs.readFileSync(LOCAL_LOGO_PATH),
            contentId: "fh-logo",
          },
        ],
      };
    }
  } catch {
    // Fallback to production URL if local asset cannot be read
  }
  return { src: PRODUCTION_LOGO_URL, attachments: [] };
};

const formatCurrency = (amount, currency = "NGN") => {
  const symbols = { NGN: "₦", USD: "$", GBP: "£", EUR: "€" };
  const code = (currency || "NGN").toUpperCase();
  const symbol = symbols[code] || `${code} `;
  const formatted = Number(amount || 0).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${symbol}${formatted}`;
};

const getResendClient = () => {
  if (!process.env.RESEND_API_KEY) {
    return null;
  }
  return new Resend(process.env.RESEND_API_KEY);
};

const emailWrapper = (content, logoSrc) => `
  <div style="background-color: #f7f7f7; padding: 32px 16px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
    <div style="max-width: 580px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e5e5e5; border-radius: 8px; overflow: hidden;">
      <div style="padding: 28px 32px; text-align: center; border-bottom: 1px solid #ececec; background-color: #ffffff;">
        <img src="${logoSrc}" alt="${BRAND_NAME}" width="56" height="56" style="display: block; margin: 0 auto 12px auto; border-radius: 10px; object-fit: contain;" />
        <p style="margin: 0; font-size: 15px; font-weight: 600; letter-spacing: 3px; text-transform: uppercase; color: #111111;">${BRAND_NAME}</p>
        <p style="margin: 4px 0 0 0; font-size: 11px; letter-spacing: 1.5px; text-transform: uppercase; color: #737373;">${BRAND_TAGLINE}</p>
      </div>
      <div style="padding: 32px; color: #222222; font-size: 14px; line-height: 1.65;">
        ${content}
      </div>
      <div style="padding: 20px 32px; text-align: center; font-size: 12px; color: #737373; border-top: 1px solid #ececec; background-color: #fafafa;">
        <p style="margin: 0 0 4px 0; color: #111111; font-weight: 600;">${BRAND_NAME}</p>
        <p style="margin: 0 0 4px 0;">WhatsApp: ${WHATSAPP_DISPLAY} &bull; Instagram: ${INSTAGRAM_HANDLE}</p>
        <p style="margin: 0;">&copy; ${new Date().getFullYear()} ${BRAND_NAME}. All rights reserved.</p>
      </div>
    </div>
  </div>
`;

const infoBox = (rows) => `
  <div style="background-color: #fafafa; border: 1px solid #e5e5e5; border-radius: 6px; padding: 16px 20px; margin: 20px 0;">
    ${rows
      .map(
        ([label, value]) =>
          `<p style="margin: 4px 0; font-size: 13px; color: #333333;"><strong style="color: #111111;">${label}:</strong> ${value}</p>`
      )
      .join("")}
  </div>
`;

const ctaButton = (href, label) => `
  <div style="margin: 24px 0;">
    <a href="${href}" style="background-color: #111111; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block; font-size: 13px; font-weight: 600; letter-spacing: 0.4px;">${label}</a>
  </div>
`;

const sendEmail = async (to, subject, html, useWrapper = true) => {
  try {
    const resend = getResendClient();
    if (!resend) {
      console.warn(
        `[Resend] RESEND_API_KEY not configured. Skipping email "${subject}" to ${to}`
      );
      return null;
    }

    const fromName = process.env.RESEND_FROM_NAME || BRAND_NAME;
    const fromEmail =
      process.env.RESEND_FROM_EMAIL || "noreply@fashionhubsession.com";
    const { src, attachments } = getLogoPayload();

    const response = await resend.emails.send({
      from: `${fromName} <${fromEmail}>`,
      to,
      subject,
      html: useWrapper ? emailWrapper(html, src) : html,
      ...(useWrapper && attachments.length > 0 ? { attachments } : {}),
    });
    return response;
  } catch (error) {
    console.error("Resend Email Error:", error);
    return null;
  }
};

const emailServices = {
  sendWelcome: async (email, name) => {
    const html = `
      <h2 style="margin: 0 0 12px 0; font-size: 18px; color: #111111;">Welcome to ${BRAND_NAME}, ${name}</h2>
      <p>Thank you for verifying your account with <strong>${BRAND_NAME}</strong>.</p>
      <p>Your account is now active. Explore handcrafted Aso-oke, leather, and velvet pieces, footwear, accessories, and luxury gifting.</p>
      ${ctaButton(`${FRONTEND_URL}/shop`, "Explore the Collection")}
    `;
    await sendEmail(email, `Welcome to ${BRAND_NAME}`, html);
  },

  sendOTP: async (email, otp) => {
    if (!process.env.RESEND_API_KEY || process.env.NODE_ENV !== "production") {
      console.log(`[AUTH OTP] User: ${email} | OTP: ${otp}`);
    }
    const html = `
      <h2 style="margin: 0 0 12px 0; font-size: 18px; color: #111111;">Verify Your Email</h2>
      <p>Enter the 6-digit verification code below to complete your registration. This code is valid for 10 minutes.</p>
      <div style="background-color: #fafafa; border: 1px solid #e5e5e5; border-radius: 6px; padding: 18px; text-align: center; font-size: 28px; font-weight: 700; letter-spacing: 8px; color: #111111; margin: 20px 0;">
        ${otp}
      </div>
      <p style="font-size: 12px; color: #666666;">If you did not request this code, you can safely ignore this email.</p>
    `;
    await sendEmail(email, `Your ${BRAND_NAME} Verification Code`, html);
  },

  sendAdminOTP: async (email, otp) => {
    if (!process.env.RESEND_API_KEY || process.env.NODE_ENV !== "production") {
      console.log(`[ADMIN AUTH OTP] Admin: ${email} | OTP: ${otp}`);
    }
    const html = `
      <h2 style="margin: 0 0 12px 0; font-size: 18px; color: #111111;">Admin Verification Code</h2>
      <p>An administrator sign-in was requested for your <strong>${BRAND_NAME}</strong> console. Enter the code below within 5 minutes:</p>
      <div style="background-color: #111111; border-radius: 6px; padding: 18px; text-align: center; font-size: 28px; font-weight: 700; letter-spacing: 8px; color: #ffffff; margin: 20px 0;">
        ${otp}
      </div>
      <p style="font-size: 12px; color: #666666;">If you did not attempt to sign in, please reset your password immediately.</p>
    `;
    await sendEmail(email, `${BRAND_NAME} Admin Login OTP`, html);
  },

  sendPasswordReset: async (email, token) => {
    if (!process.env.RESEND_API_KEY || process.env.NODE_ENV !== "production") {
      console.log(`[PASSWORD RESET] User: ${email} | Token: ${token}`);
    }
    const resetLink = `${FRONTEND_URL}/reset-password/${token}`;
    const html = `
      <h2 style="margin: 0 0 12px 0; font-size: 18px; color: #111111;">Password Reset Request</h2>
      <p>We received a request to reset your password. Click the button below to choose a new one:</p>
      ${ctaButton(resetLink, "Reset Password")}
      <p style="font-size: 12px; color: #666666;">This link expires in 1 hour. If you did not request a reset, no action is needed.</p>
      <p style="font-size: 11px; color: #888888; word-break: break-all;">${resetLink}</p>
    `;
    await sendEmail(email, `Reset Your ${BRAND_NAME} Password`, html);
  },

  sendOrderConfirmation: async (email, order) => {
    const formattedTotal = formatCurrency(order.amount, order.currency);
    const shortId = order._id.toString().slice(-8).toUpperCase();
    const html = `
      <h2 style="margin: 0 0 12px 0; font-size: 18px; color: #111111;">Order Received — #${shortId}</h2>
      <p>Thank you for shopping with <strong>${BRAND_NAME}</strong>. We have received your order and will keep you updated as it is prepared.</p>
      ${infoBox([
        ["Order ID", `#${shortId}`],
        ["Order Channel", order.orderChannel || "online"],
        ["Payment Method", (order.paymentMethod || "paystack").replace(/_/g, " ")],
        ["Total Payable", formattedTotal],
        ["Status", order.status],
      ])}
      ${ctaButton(`${FRONTEND_URL}/track-order`, "Track Your Order")}
    `;
    await sendEmail(email, `Order Confirmation — ${BRAND_NAME}`, html);
  },

  sendAdminOrderNotification: async (order) => {
    if (!process.env.RESEND_TO_EMAIL) return;
    const formattedTotal = formatCurrency(order.amount, order.currency);
    const html = `
      <h2 style="margin: 0 0 12px 0; font-size: 18px; color: #111111;">New Order Received</h2>
      <p>A new order has been placed on the <strong>${BRAND_NAME}</strong> storefront.</p>
      ${infoBox([
        ["Customer Email", order.email],
        ["Order ID", order._id],
        ["Channel", order.orderChannel || "online"],
        ["Total Amount", formattedTotal],
      ])}
      ${ctaButton(`${ADMIN_FRONTEND_URL}/orders`, "View Order in Console")}
    `;
    await sendEmail(
      process.env.RESEND_TO_EMAIL,
      `New ${BRAND_NAME} Order Alert`,
      html
    );
  },

  sendPaymentConfirmation: async (email, order) => {
    const formattedTotal = formatCurrency(
      order.paidAmount || order.amount,
      order.currency
    );
    const shortId = order._id.toString().slice(-8).toUpperCase();
    const html = `
      <h2 style="margin: 0 0 12px 0; font-size: 18px; color: #111111;">Payment Confirmed — #${shortId}</h2>
      <p>We have received your payment for order <strong>#${shortId}</strong>. Our artisans are preparing your pieces.</p>
      ${infoBox([
        ["Amount Paid", formattedTotal],
        ["Reference", order.paystackReference || order.transactionRef || order._id],
        ["Status", order.status],
      ])}
      ${ctaButton(`${FRONTEND_URL}/account`, "View Order in Account")}
    `;
    await sendEmail(email, `Payment Confirmed — ${BRAND_NAME}`, html);
  },

  sendOrderStatusUpdate: async (email, status, orderId, trackingNumber = "") => {
    const shortId = orderId.toString().slice(-8).toUpperCase();
    const rows = [["Order ID", `#${shortId}`], ["New Status", status]];
    if (trackingNumber) rows.push(["Tracking Number", trackingNumber]);
    const html = `
      <h2 style="margin: 0 0 12px 0; font-size: 18px; color: #111111;">Order Status Update</h2>
      <p>Your order <strong>#${shortId}</strong> has a new status update:</p>
      ${infoBox(rows)}
      ${ctaButton(`${FRONTEND_URL}/track-order`, "Track Shipment")}
    `;
    await sendEmail(email, `Update on your ${BRAND_NAME} Order`, html);
  },

  sendGiftCardActivated: async (giftCard) => {
    const formattedAmount = formatCurrency(giftCard.amount, giftCard.currency);
    const recipientHtml = `
      <h2 style="margin: 0 0 12px 0; font-size: 18px; color: #111111;">You Received a ${BRAND_NAME} Gift Card</h2>
      <p>Hi <strong>${giftCard.recipientName}</strong>, <strong>${giftCard.senderName}</strong> sent you a luxury gift card to shop at ${BRAND_NAME}.</p>
      <div style="background-color: #111111; color: #ffffff; border-radius: 8px; padding: 20px; text-align: center; margin: 20px 0;">
        <p style="margin: 0 0 6px 0; font-size: 12px; color: #cccccc; text-transform: uppercase; letter-spacing: 2px;">Gift Card Code</p>
        <p style="margin: 0 0 10px 0; font-size: 22px; font-weight: 700; letter-spacing: 3px; font-family: monospace;">${giftCard.code}</p>
        <p style="margin: 0; font-size: 16px; font-weight: 600;">Balance: ${formattedAmount}</p>
      </div>
      ${giftCard.message ? `<p style="font-style: italic; color: #444444;">"${giftCard.message}"</p>` : ""}
      ${ctaButton(`${FRONTEND_URL}/shop`, "Redeem at Checkout")}
    `;
    await sendEmail(
      giftCard.recipientEmail,
      `You Received a ${BRAND_NAME} Gift Card`,
      recipientHtml
    );
  },

  sendNewsletterWelcome: async (email, unsubscribeToken) => {
    const unsubscribeLink = `${FRONTEND_URL}/newsletter/unsubscribe?token=${unsubscribeToken}`;
    const html = `
      <h2 style="margin: 0 0 12px 0; font-size: 18px; color: #111111;">Welcome to the ${BRAND_NAME} VIP Circle</h2>
      <p>Thank you for subscribing. You will be the first to hear about new Aso-oke, leather, and velvet drops and private seasonal offers.</p>
      ${ctaButton(`${FRONTEND_URL}/shop`, "Shop New Arrivals")}
      <p style="margin-top: 24px; font-size: 11px; color: #888888;">
        <a href="${unsubscribeLink}" style="color: #888888;">Unsubscribe</a>
      </p>
    `;
    await sendEmail(email, `Welcome to ${BRAND_NAME}`, html);
  },

  sendNewsletterCampaign: async (email, subject, htmlContent, unsubscribeToken) => {
    const unsubscribeLink = `${FRONTEND_URL}/newsletter/unsubscribe?token=${unsubscribeToken}`;
    const footerHtml = `
      ${htmlContent}
      <p style="margin-top: 28px; padding-top: 16px; border-top: 1px solid #eeeeee; font-size: 11px; color: #888888; text-align: center;">
        You received this email because you subscribed to ${BRAND_NAME} updates.<br />
        <a href="${unsubscribeLink}" style="color: #888888;">Unsubscribe</a>
      </p>
    `;
    return sendEmail(email, subject, footerHtml, true);
  },

  sendInquiryConfirmation: async (inquiry) => {
    const html = `
      <h2 style="margin: 0 0 12px 0; font-size: 18px; color: #111111;">We Received Your Message</h2>
      <p>Hi <strong>${inquiry.fullName}</strong>,</p>
      <p>Thank you for contacting <strong>${BRAND_NAME}</strong>. Our client concierge will respond shortly.</p>
      ${infoBox([
        ["Subject", inquiry.subject || inquiry.inquiryType],
        ["Status", inquiry.status],
      ])}
      <p style="font-size: 12px; color: #666666;">For immediate assistance, reach us on WhatsApp at ${WHATSAPP_DISPLAY}.</p>
    `;
    return sendEmail(inquiry.email, `Inquiry Received — ${BRAND_NAME}`, html);
  },

  sendAdminInquiryNotification: async (inquiry) => {
    const adminEmail =
      process.env.RESEND_TO_EMAIL || "fashionhubsession@gmail.com";
    const rows = [
      ["Name", inquiry.fullName],
      ["Email", inquiry.email],
      ["Type", inquiry.inquiryType],
    ];
    if (inquiry.phone) rows.push(["Phone", inquiry.phone]);
    if (inquiry.subject) rows.push(["Subject", inquiry.subject]);
    const html = `
      <h2 style="margin: 0 0 12px 0; font-size: 18px; color: #111111;">New Customer Inquiry</h2>
      ${infoBox(rows)}
      <p style="background: #fafafa; border: 1px solid #e5e5e5; padding: 12px; border-radius: 6px; font-style: italic;">${inquiry.message}</p>
      ${ctaButton(`${ADMIN_FRONTEND_URL}/inquiries`, "View Inquiries in Console")}
    `;
    return sendEmail(
      adminEmail,
      `New ${BRAND_NAME} Inquiry from ${inquiry.fullName}`,
      html
    );
  },
};

module.exports = emailServices;
