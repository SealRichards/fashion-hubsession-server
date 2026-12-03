// utils/emailServices.js
const { Resend } = require("resend");

const BRAND_NAME = "Fashion Hubsession";
const BRAND_TAGLINE = "Style. Elegance. Confidence.";
const BRAND_COLOR = "#C6A15B"; // Champagne Gold
const SECONDARY_COLOR = "#0B0B0B"; // Luxury Black
const IVORY_BG = "#F5F0E6"; // Soft Ivory
const TAUPE_TEXT = "#A58B72"; // Warm Taupe
const WHATSAPP_DISPLAY = "08021175935";
const INSTAGRAM_HANDLE = "@fashionhubsessionbyomodunni";

const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:3000";
const ADMIN_FRONTEND_URL =
  process.env.ADMIN_URL ||
  process.env.ADMIN_FRONTEND_URL ||
  "http://localhost:3001";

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

const emailWrapper = (content) => `
  <div style="font-family: 'Georgia', Arial, sans-serif; max-width: 600px; margin: auto; border: 1px solid #e5dfd3; border-radius: 8px; overflow: hidden; background-color: #ffffff;">
    <div style="background-color: ${SECONDARY_COLOR}; padding: 26px 20px; text-align: center; border-bottom: 3px solid ${BRAND_COLOR};">
      <h1 style="color: ${BRAND_COLOR}; margin: 0; letter-spacing: 3px; font-size: 21px; text-transform: uppercase;">${BRAND_NAME}</h1>
      <p style="color: ${IVORY_BG}; margin: 6px 0 0 0; font-size: 11px; letter-spacing: 2px; text-transform: uppercase;">${BRAND_TAGLINE}</p>
    </div>
    <div style="padding: 30px; color: #222222; line-height: 1.65; background-color: #ffffff; font-family: Arial, sans-serif;">
      ${content}
    </div>
    <div style="background-color: ${IVORY_BG}; padding: 20px; text-align: center; font-size: 12px; color: ${TAUPE_TEXT}; border-top: 1px solid #e5dfd3; font-family: Arial, sans-serif;">
      <p style="margin: 0 0 6px 0; color: ${SECONDARY_COLOR}; font-weight: bold;">${BRAND_NAME} &mdash; More Than Fashion, It's a Statement.</p>
      <p style="margin: 0 0 6px 0;">WhatsApp: ${WHATSAPP_DISPLAY} &bull; Instagram: ${INSTAGRAM_HANDLE}</p>
      <p style="margin: 0;">&copy; ${new Date().getFullYear()} ${BRAND_NAME}. All rights reserved.</p>
    </div>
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

    const response = await resend.emails.send({
      from: `${fromName} <${fromEmail}>`,
      to,
      subject,
      html: useWrapper ? emailWrapper(html) : html,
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
      <h2 style="color: ${SECONDARY_COLOR};">Welcome to ${BRAND_NAME}, ${name}!</h2>
      <p>Thank you for joining <strong>${BRAND_NAME}</strong>. We are delighted to welcome you into a world where creativity meets craftsmanship.</p>
      <p>Explore our curated collection of handcrafted Aso-oke, leather, and velvet handbags, stylish shoes, belts, wallets, purses, and timeless fashion accessories.</p>
      <div style="margin-top: 24px;">
        <a href="${FRONTEND_URL}/shop" style="background: ${SECONDARY_COLOR}; color: ${BRAND_COLOR}; border: 1px solid ${BRAND_COLOR}; padding: 12px 26px; text-decoration: none; border-radius: 4px; display: inline-block; font-weight: bold; letter-spacing: 1px;">Explore the Collection</a>
      </div>
    `;
    await sendEmail(email, `Welcome to ${BRAND_NAME}`, html);
  },

  sendOTP: async (email, otp) => {
    if (!process.env.RESEND_API_KEY || process.env.NODE_ENV !== "production") {
      console.log(`[AUTH OTP] User: ${email} | OTP: ${otp}`);
    }
    const html = `
      <h2 style="color: ${SECONDARY_COLOR};">Verify Your Email</h2>
      <p>Use the verification code below to complete your registration. This code is valid for 10 minutes.</p>
      <div style="background: ${IVORY_BG}; padding: 20px; text-align: center; font-size: 32px; font-weight: bold; letter-spacing: 8px; color: ${SECONDARY_COLOR}; border: 1px solid ${BRAND_COLOR}; border-radius: 5px; margin: 20px 0;">
        ${otp}
      </div>
      <p>If you didn't request this, please ignore this email.</p>
    `;
    await sendEmail(email, `Your ${BRAND_NAME} Verification Code`, html);
  },

  sendAdminOTP: async (email, otp) => {
    if (!process.env.RESEND_API_KEY || process.env.NODE_ENV !== "production") {
      console.log(`[ADMIN AUTH OTP] Admin: ${email} | OTP: ${otp}`);
    }
    const html = `
      <h2 style="color: ${SECONDARY_COLOR};">Admin Authentication Code</h2>
      <p>An admin sign-in attempt was initiated for your <strong>${BRAND_NAME} Admin</strong> account. Enter the OTP below within 5 minutes:</p>
      <div style="background: ${SECONDARY_COLOR}; padding: 20px; text-align: center; font-size: 32px; font-weight: bold; letter-spacing: 8px; color: ${BRAND_COLOR}; border-radius: 5px; margin: 20px 0;">
        ${otp}
      </div>
      <p style="color: #666666; font-size: 13px;">If you did not attempt to sign in, please reset your password immediately.</p>
    `;
    await sendEmail(email, `${BRAND_NAME} Admin Login OTP`, html);
  },

  sendPasswordReset: async (email, token) => {
    if (!process.env.RESEND_API_KEY || process.env.NODE_ENV !== "production") {
      console.log(`[PASSWORD RESET] User: ${email} | Token: ${token}`);
    }
    const resetLink = `${FRONTEND_URL}/reset-password/${token}`;
    const html = `
      <h2 style="color: ${SECONDARY_COLOR};">Password Reset Request</h2>
      <p>We received a request to reset your password. Click the button below to set a new one:</p>
      <div style="margin: 30px 0; text-align: center;">
        <a href="${resetLink}" style="background: ${SECONDARY_COLOR}; color: ${BRAND_COLOR}; border: 1px solid ${BRAND_COLOR}; padding: 15px 30px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold;">Reset Password</a>
      </div>
      <p>If you did not request this, your password will remain unchanged. This link expires in 1 hour.</p>
      <p style="font-size: 12px; color: #999999;">If the button above doesn't work, copy and paste this link into your browser:<br>${resetLink}</p>
    `;
    await sendEmail(email, `Reset Your ${BRAND_NAME} Password`, html);
  },

  sendOrderConfirmation: async (email, order) => {
    const formattedTotal = formatCurrency(order.amount, order.currency);
    const html = `
      <h2 style="color: ${SECONDARY_COLOR};">Order Received!</h2>
      <p>Thank you for shopping with <strong>${BRAND_NAME}</strong>. Your order <strong>#${order._id.toString().slice(-8).toUpperCase()}</strong> has been created.</p>
      <div style="background-color: ${IVORY_BG}; padding: 15px; border-left: 4px solid ${BRAND_COLOR}; border-radius: 5px; margin: 20px 0;">
        <p style="margin: 5px 0;"><strong>Order Channel:</strong> ${order.orderChannel || "online"}</p>
        <p style="margin: 5px 0;"><strong>Payment Method:</strong> ${order.paymentMethod || "paystack"}</p>
        <p style="margin: 5px 0;"><strong>Total Amount:</strong> ${formattedTotal}</p>
        <p style="margin: 5px 0;"><strong>Status:</strong> ${order.status}</p>
      </div>
      <p>We will notify you on every step as your pieces are prepared and dispatched.</p>
    `;
    await sendEmail(email, `Order Confirmation — ${BRAND_NAME}`, html);
  },

  sendAdminOrderNotification: async (order) => {
    if (!process.env.RESEND_TO_EMAIL) return;
    const formattedTotal = formatCurrency(order.amount, order.currency);
    const html = `
      <h2 style="color: ${SECONDARY_COLOR};">New Order Received</h2>
      <p>A new order has been placed on the <strong>${BRAND_NAME}</strong> store.</p>
      <div style="background-color: ${IVORY_BG}; padding: 15px; border-left: 4px solid ${BRAND_COLOR}; border-radius: 5px; margin: 20px 0;">
        <p style="margin: 5px 0;"><strong>Customer Email:</strong> ${order.email}</p>
        <p style="margin: 5px 0;"><strong>Order ID:</strong> ${order._id}</p>
        <p style="margin: 5px 0;"><strong>Channel:</strong> ${order.orderChannel || "online"}</p>
        <p style="margin: 5px 0;"><strong>Total Amount:</strong> ${formattedTotal}</p>
      </div>
      <a href="${ADMIN_FRONTEND_URL}/orders" style="background: ${SECONDARY_COLOR}; color: ${BRAND_COLOR}; padding: 10px 18px; text-decoration: none; border-radius: 4px; display: inline-block; font-weight: bold;">View Order in Admin Dashboard</a>
    `;
    await sendEmail(
      process.env.RESEND_TO_EMAIL,
      `New ${BRAND_NAME} Order Alert!`,
      html
    );
  },

  sendPaymentConfirmation: async (email, order) => {
    const formattedTotal = formatCurrency(order.paidAmount || order.amount, order.currency);
    const html = `
      <h2 style="color: ${SECONDARY_COLOR};">Payment Confirmed!</h2>
      <p>We have received your payment for order <strong>#${order._id.toString().slice(-8).toUpperCase()}</strong>.</p>
      <div style="background-color: ${IVORY_BG}; padding: 15px; border-left: 4px solid ${BRAND_COLOR}; border-radius: 5px; margin: 20px 0;">
        <p style="margin: 5px 0;"><strong>Amount Paid:</strong> ${formattedTotal}</p>
        <p style="margin: 5px 0;"><strong>Reference:</strong> ${order.paystackReference || order.transactionRef || order._id}</p>
        <p style="margin: 5px 0;"><strong>Status:</strong> ${order.status}</p>
      </div>
      <p>Our artisans and fulfilment team are preparing your order with care.</p>
    `;
    await sendEmail(email, `Payment Confirmed — ${BRAND_NAME}`, html);
  },

  sendOrderStatusUpdate: async (email, status, orderId, trackingNumber = "") => {
    const trackingNote = trackingNumber
      ? `<p style="margin: 10px 0;"><strong>Tracking Number:</strong> ${trackingNumber}</p>`
      : "";
    const html = `
      <h2 style="color: ${SECONDARY_COLOR};">Order Update</h2>
      <p>The status of your order <strong>#${orderId.toString().slice(-8).toUpperCase()}</strong> has been updated:</p>
      <div style="margin: 20px 0; padding: 15px; background-color: ${IVORY_BG}; border-left: 4px solid ${BRAND_COLOR};">
        <p style="margin: 0; font-size: 18px;">New Status: <strong>${status}</strong></p>
        ${trackingNote}
      </div>
      <p>Log in to your account to view full details.</p>
    `;
    await sendEmail(email, `Update on your ${BRAND_NAME} Order`, html);
  },

  sendNewsletterWelcome: async (email, unsubscribeToken) => {
    const unsubscribeLink = `${FRONTEND_URL}/newsletter/unsubscribe?token=${unsubscribeToken}`;
    const html = `
      <h2 style="color: ${SECONDARY_COLOR};">Welcome to the ${BRAND_NAME} VIP Circle!</h2>
      <p>Thank you for subscribing to the official <strong>${BRAND_NAME}</strong> newsletter.</p>
      <p>Be the first to discover new handcrafted Aso-oke &amp; leather bag drops, limited-edition accessories, style lookbooks, and private seasonal offers.</p>
      <div style="margin-top: 24px;">
        <a href="${FRONTEND_URL}/shop" style="background: ${SECONDARY_COLOR}; color: ${BRAND_COLOR}; border: 1px solid ${BRAND_COLOR}; padding: 12px 24px; text-decoration: none; border-radius: 4px; display: inline-block; font-weight: bold;">Shop New Arrivals</a>
      </div>
      <p style="margin-top: 24px; font-size: 11px; color: #888888;">
        Don't want to receive these emails? <a href="${unsubscribeLink}" style="color: #888888;">Unsubscribe here</a>.
      </p>
    `;
    await sendEmail(email, `Welcome to ${BRAND_NAME}`, html);
  },

  sendNewsletterCampaign: async (email, subject, htmlContent, unsubscribeToken) => {
    const unsubscribeLink = `${FRONTEND_URL}/newsletter/unsubscribe?token=${unsubscribeToken}`;
    const footerHtml = `
      ${htmlContent}
      <p style="margin-top: 28px; padding-top: 16px; border-top: 1px solid #eeeeee; font-size: 11px; color: #888888; text-align: center;">
        You received this email because you subscribed to ${BRAND_NAME} updates.
        <br />
        <a href="${unsubscribeLink}" style="color: #888888;">Unsubscribe</a>
      </p>
    `;
    return sendEmail(email, subject, footerHtml, true);
  },

  sendInquiryConfirmation: async (inquiry) => {
    const html = `
      <h2 style="color: ${SECONDARY_COLOR};">We Received Your Message!</h2>
      <p>Hi <strong>${inquiry.fullName}</strong>,</p>
      <p>Thank you for contacting <strong>${BRAND_NAME}</strong>. Our team has received your ${inquiry.inquiryType.replace("_", " ")} inquiry and will respond shortly.</p>
      <div style="background-color: ${IVORY_BG}; padding: 15px; border-left: 4px solid ${BRAND_COLOR}; border-radius: 5px; margin: 20px 0;">
        <p style="margin: 5px 0;"><strong>Subject:</strong> ${inquiry.subject || inquiry.inquiryType}</p>
        <p style="margin: 5px 0;"><strong>Status:</strong> ${inquiry.status}</p>
      </div>
      <p style="color: #666; font-size: 13px;">Need immediate assistance? Reach us directly on WhatsApp at ${WHATSAPP_DISPLAY}.</p>
    `;
    return sendEmail(inquiry.email, `Inquiry Received — ${BRAND_NAME}`, html);
  },

  sendAdminInquiryNotification: async (inquiry) => {
    const adminEmail =
      process.env.RESEND_TO_EMAIL || "fashionhubsession@gmail.com";
    const html = `
      <h2 style="color: ${SECONDARY_COLOR};">New Customer Inquiry</h2>
      <p>A new inquiry has been submitted on the <strong>${BRAND_NAME}</strong> website.</p>
      <div style="background-color: ${IVORY_BG}; padding: 15px; border-left: 4px solid ${BRAND_COLOR}; border-radius: 5px; margin: 20px 0;">
        <p style="margin: 5px 0;"><strong>Name:</strong> ${inquiry.fullName}</p>
        <p style="margin: 5px 0;"><strong>Email:</strong> ${inquiry.email}</p>
        ${inquiry.phone ? `<p style="margin: 5px 0;"><strong>Phone:</strong> ${inquiry.phone}</p>` : ""}
        <p style="margin: 5px 0;"><strong>Type:</strong> ${inquiry.inquiryType}</p>
        ${inquiry.subject ? `<p style="margin: 5px 0;"><strong>Subject:</strong> ${inquiry.subject}</p>` : ""}
        <p style="margin: 10px 0 5px 0;"><strong>Message:</strong></p>
        <div style="background: #ffffff; padding: 10px; border-left: 3px solid ${BRAND_COLOR}; font-style: italic;">
          ${inquiry.message}
        </div>
      </div>
      <p><a href="${ADMIN_FRONTEND_URL}/inquiries" style="display: inline-block; background-color: ${SECONDARY_COLOR}; color: ${BRAND_COLOR}; padding: 10px 18px; text-decoration: none; border-radius: 4px; font-weight: bold;">View Inquiries in Admin Dashboard</a></p>
    `;
    return sendEmail(
      adminEmail,
      `New ${BRAND_NAME} Inquiry from ${inquiry.fullName}`,
      html
    );
  },
};

module.exports = emailServices;
