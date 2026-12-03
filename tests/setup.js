// tests/setup.js
process.env.JWT_SECRET =
  process.env.JWT_SECRET || "test_jwt_secret_for_fashion_hubsession_ci";
process.env.FRONTEND_URL =
  process.env.FRONTEND_URL || "http://localhost:3000";
process.env.ADMIN_URL = process.env.ADMIN_URL || "http://localhost:3001";
process.env.RESEND_FROM_EMAIL =
  process.env.RESEND_FROM_EMAIL || "noreply@fashionhubsession.com";
process.env.RESEND_FROM_NAME =
  process.env.RESEND_FROM_NAME || "Fashion Hubsession";
process.env.RESEND_TO_EMAIL =
  process.env.RESEND_TO_EMAIL || "fashionhubsession@gmail.com";
process.env.WHATSAPP_NUMBER = process.env.WHATSAPP_NUMBER || "2348021175935";
