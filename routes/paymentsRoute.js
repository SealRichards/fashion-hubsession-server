// routes/paymentsRoute.js
const express = require("express");
const crypto = require("crypto");
const router = express.Router();
const Order = require("../models/orderModel");
const GiftCard = require("../models/giftCardModel");
const User = require("../models/userModel");
const Activity = require("../models/activityModel");
const Notification = require("../models/notificationsModel");
const authMiddleware = require("../middlewares/authMiddleware");
const emailServices = require("../utils/emailServices");

const PAYSTACK_BASE_URL = "https://api.paystack.co";

const isPaystackConfigured = () => {
  const key = process.env.PAYSTACK_SECRET_KEY;
  return Boolean(key && key.trim() !== "" && !key.includes("your_paystack"));
};

const buildWhatsAppOrderUrl = (order) => {
  const whatsappNumber = (
    process.env.WHATSAPP_NUMBER || "2348021175935"
  ).replace(/[^\d]/g, "");
  const shortId = order._id.toString().slice(-8).toUpperCase();
  const itemsText = (order.products || [])
    .map(
      (item, idx) =>
        `${idx + 1}. ${item.productName} x${item.quantity}${
          item.color ? ` (${item.color})` : ""
        }${item.size ? ` [Size: ${item.size}]` : ""} - ${order.currency || "NGN"} ${Number(
          item.price * item.quantity
        ).toLocaleString()}`
    )
    .join("\n");

  const message = [
    `Hello Fashion Hubsession! I would like to complete my order #${shortId}:`,
    itemsText,
    `Total: ${order.currency || "NGN"} ${Number(order.amount || 0).toLocaleString()}`,
    order.address
      ? `Delivery: ${order.address}, ${order.city || ""} ${order.state || ""}, ${order.country || ""}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;
};

const initializePaystackTransaction = async ({
  email,
  amount,
  currency = "NGN",
  reference,
  callbackUrl,
  metadata = {},
}) => {
  if (!isPaystackConfigured()) {
    const baseCallback =
      callbackUrl ||
      `${process.env.FRONTEND_URL || "http://localhost:3000"}/checkout/verify`;
    const separator = baseCallback.includes("?") ? "&" : "?";
    return {
      provider: "paystack",
      status: "DUMMY_INITIALIZED",
      reference,
      accessCode: `dummy_access_${reference}`,
      authorizationUrl: `${baseCallback}${separator}reference=${encodeURIComponent(
        reference
      )}&trxref=${encodeURIComponent(reference)}&dummy=true`,
      amount,
      currency,
      message:
        "Using dummy Paystack credentials until live Paystack keys are configured.",
    };
  }

  const response = await fetch(`${PAYSTACK_BASE_URL}/transaction/initialize`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email,
      amount: Math.round(Number(amount) * 100), // Paystack expects kobo / lowest denomination
      currency: (currency || "NGN").toUpperCase(),
      channels: ["card", "bank_transfer", "bank", "ussd"],
      reference,
      callback_url:
        callbackUrl ||
        `${process.env.FRONTEND_URL || "http://localhost:3000"}/checkout/verify`,
      metadata,
    }),
  });

  const payload = await response.json();
  if (!response.ok || !payload.status) {
    throw new Error(
      payload.message || "Failed to initialize Paystack transaction"
    );
  }

  return {
    provider: "paystack",
    status: "INITIALIZED",
    reference: payload.data.reference,
    accessCode: payload.data.access_code,
    authorizationUrl: payload.data.authorization_url,
    amount,
    currency: (currency || "NGN").toUpperCase(),
  };
};

const verifyPaystackTransaction = async (reference, expectedAmount = 0) => {
  if (!isPaystackConfigured()) {
    return {
      status: "success",
      id: `dummy_tx_${reference}`,
      amount: Math.round(Number(expectedAmount || 0) * 100),
      reference,
      channel: "dummy_paystack",
    };
  }

  const response = await fetch(
    `${PAYSTACK_BASE_URL}/transaction/verify/${encodeURIComponent(reference)}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
      },
    }
  );

  const payload = await response.json();
  if (!response.ok || !payload.status) {
    throw new Error(
      payload.message || "Failed to verify Paystack transaction"
    );
  }

  return payload.data;
};

const markOrderAsPaid = async ({
  order,
  transactionId,
  paidAmount,
  reference,
  req,
}) => {
  if (order.paymentStatus === "completed") {
    return order;
  }

  order.paymentStatus = "completed";
  order.status = "Payment Confirmed";
  order.paidAmount = paidAmount !== undefined ? paidAmount : order.amount;
  order.transaction_id = transactionId || order.transaction_id;
  order.paystackReference = reference || order.paystackReference;
  order.updated = new Date();
  await order.save();

  await new Activity({
    user: order.user,
    action: "PAYMENT_COMPLETED",
    details: `Payment confirmed for Order #${order._id
      .toString()
      .slice(-8)
      .toUpperCase()}`,
    ipAddress: req?.ip || "",
  }).save();

  const notification = new Notification({
    user: order.user,
    title: "Payment Confirmed",
    description: `Your payment for Order #${order._id
      .toString()
      .slice(-8)
      .toUpperCase()} is confirmed. Your pieces are being prepared!`,
    type: "payment",
    onClick: `/orders/${order._id}`,
  });
  await notification.save();
  if (req?.io) {
    req.io.to(order.user.toString()).emit("new-notification", notification);
  }

  const admins = await User.find({ role: "admin" }).select("_id");
  for (const admin of admins) {
    const adminNotif = new Notification({
      user: admin._id,
      title: "Order Payment Confirmed",
      description: `Paystack payment confirmed for Order #${order._id
        .toString()
        .slice(-8)
        .toUpperCase()}`,
      type: "payment",
      onClick: "/orders",
    });
    await adminNotif.save();
    if (req?.io) {
      req.io.to(admin._id.toString()).emit("new-notification", adminNotif);
    }
  }

  await emailServices.sendPaymentConfirmation(order.email, order);
  return order;
};

const markGiftCardAsPaid = async ({
  giftCard,
  transactionId,
  reference,
  req,
}) => {
  if (giftCard.paymentStatus === "completed" && giftCard.status === "active") {
    return giftCard;
  }

  giftCard.paymentStatus = "completed";
  giftCard.status = "active";
  giftCard.balance = giftCard.amount;
  giftCard.transactionId = transactionId ? String(transactionId) : giftCard.transactionId;
  giftCard.paystackReference = reference || giftCard.paystackReference;
  giftCard.activatedAt = new Date();
  await giftCard.save();

  const actorId = giftCard.user || giftCard.recipientUser;
  if (actorId) {
    await new Activity({
      user: actorId,
      action: "GIFT_CARD_ACTIVATED",
      details: `Gift Card ${giftCard.code} (${giftCard.currency} ${Number(
        giftCard.amount
      ).toLocaleString()}) activated via Paystack`,
      ipAddress: req?.ip || "",
    }).save();
  }

  if (giftCard.recipientUser) {
    const recipientNotif = new Notification({
      user: giftCard.recipientUser,
      title: "You Received a Gift Card!",
      description: `${giftCard.senderName} sent you a ${giftCard.currency} ${Number(
        giftCard.amount
      ).toLocaleString()} Fashion Hubsession Gift Card (${giftCard.code}).`,
      type: "payment",
      onClick: "/account",
    });
    await recipientNotif.save();
    if (req?.io) {
      req.io
        .to(giftCard.recipientUser.toString())
        .emit("new-notification", recipientNotif);
    }
  }

  const admins = await User.find({ role: "admin" }).select("_id");
  for (const admin of admins) {
    const adminNotif = new Notification({
      user: admin._id,
      title: "Gift Card Payment Credited",
      description: `Paystack credited ${giftCard.currency} ${Number(
        giftCard.amount
      ).toLocaleString()} for Gift Card ${giftCard.code}`,
      type: "payment",
      onClick: "/gift-cards",
    });
    await adminNotif.save();
    if (req?.io) {
      req.io.to(admin._id.toString()).emit("new-notification", adminNotif);
    }
  }

  await emailServices.sendGiftCardActivated(giftCard);
  return giftCard;
};

// Public: Get Payment Gateway Configuration (Safe Public Info)
router.get("/config", (req, res) => {
  res.json({
    success: true,
    data: {
      provider: "paystack",
      publicKey: process.env.PAYSTACK_PUBLIC_KEY || "",
      currency: "NGN",
      whatsappNumber: process.env.WHATSAPP_NUMBER || "2348021175935",
      isConfigured: isPaystackConfigured(),
    },
  });
});

// Protected: Initialize Paystack Transaction for an Existing Order
router.post("/paystack/initialize", authMiddleware, async (req, res) => {
  try {
    const { orderId, callbackUrl } = req.body;
    const order = await Order.findById(orderId);

    if (!order) {
      return res
        .status(404)
        .json({ success: false, message: "Order not found" });
    }

    if (
      order.user.toString() !== req.user.userId &&
      req.user.role !== "admin"
    ) {
      return res.status(403).json({ success: false, message: "Access denied" });
    }

    const isRetry =
      order.paymentStatus === "failed" || Boolean(req.body?.forceNewReference);
    const reference = isRetry
      ? `fh_retry_${order._id.toString().slice(-6)}_${Date.now()}`
      : order.paystackReference || order.transactionRef || `fh_${Date.now()}`;

    const paymentSession = await initializePaystackTransaction({
      email: order.email,
      amount: order.amount,
      currency: order.currency || "NGN",
      reference,
      callbackUrl,
      metadata: {
        orderId: order._id.toString(),
        userId: order.user.toString(),
      },
    });

    order.paystackReference = paymentSession.reference;
    order.paystackAccessCode = paymentSession.accessCode || "";
    order.paystackAuthorizationUrl = paymentSession.authorizationUrl || "";
    await order.save();

    res.json({
      success: true,
      data: paymentSession,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Protected: Verify Paystack Payment by Reference (supports Order or Gift Card)
router.get("/paystack/verify/:reference", authMiddleware, async (req, res) => {
  try {
    const { reference } = req.params;
    const order = await Order.findOne({
      $or: [{ paystackReference: reference }, { transactionRef: reference }],
    });

    if (order) {
      if (
        order.user.toString() !== req.user.userId &&
        req.user.role !== "admin"
      ) {
        return res.status(403).json({ success: false, message: "Access denied" });
      }

      const txData = await verifyPaystackTransaction(reference, order.amount);
      if (txData.status !== "success") {
        if (
          order.paymentStatus !== "completed" &&
          (txData.status === "failed" || txData.status === "reversed")
        ) {
          order.paymentStatus = "failed";
          order.updated = new Date();
          await order.save();
          await Activity.create({
            user: order.user,
            action: "PAYMENT_FAILED",
            details: `Paystack payment ${txData.status} for Order #${order._id
              .toString()
              .slice(-8)
              .toUpperCase()} (${txData.gateway_response || reference})`,
          });
        }
        return res.status(400).json({
          success: false,
          message:
            txData.gateway_response ||
            `Payment not successful (status: ${txData.status})`,
          data: {
            kind: "order",
            orderId: order._id,
            reference,
            paymentStatus: txData.status,
            gatewayResponse: txData.gateway_response || "",
            channel: txData.channel || "",
            amount: order.amount,
            currency: order.currency || "NGN",
          },
        });
      }

      const expectedKobo = Math.round(Number(order.amount) * 100);
      if (Number(txData.amount) < expectedKobo) {
        return res.status(400).json({
          success: false,
          message: "Verified payment amount is less than order total",
        });
      }

      const updatedOrder = await markOrderAsPaid({
        order,
        transactionId: txData.id,
        paidAmount: Number(txData.amount) / 100,
        reference,
        req,
      });

      return res.json({
        success: true,
        message: "Payment verified successfully",
        data: updatedOrder,
      });
    }

    const giftCard = await GiftCard.findOne({ paystackReference: reference });
    if (giftCard) {
      const txData = await verifyPaystackTransaction(reference, giftCard.amount);
      if (txData.status !== "success") {
        if (
          giftCard.paymentStatus !== "completed" &&
          (txData.status === "failed" || txData.status === "reversed")
        ) {
          giftCard.paymentStatus = "failed";
          await giftCard.save();
        }
        return res.status(400).json({
          success: false,
          message:
            txData.gateway_response ||
            `Payment not successful (status: ${txData.status})`,
          data: {
            kind: "gift-card",
            giftCardId: giftCard._id,
            reference,
            paymentStatus: txData.status,
            gatewayResponse: txData.gateway_response || "",
            channel: txData.channel || "",
            amount: giftCard.amount,
            currency: giftCard.currency || "NGN",
          },
        });
      }

      const activatedCard = await markGiftCardAsPaid({
        giftCard,
        transactionId: txData.id,
        reference,
        req,
      });

      return res.json({
        success: true,
        message: "Gift card payment verified and card activated!",
        data: activatedCard,
      });
    }

    return res
      .status(404)
      .json({ success: false, message: "Order or gift card not found for reference" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Protected: Get Logged-in User's Transactions (Orders + Gift Card Purchases)
router.get("/my-transactions", authMiddleware, async (req, res) => {
  try {
    const userDoc = await User.findById(req.user.userId).select("email");
    const userEmail = userDoc?.email?.toLowerCase() || "";

    const [orders, giftCards] = await Promise.all([
      Order.find({ user: req.user.userId }).sort({ createdAt: -1 }),
      GiftCard.find({
        $or: [
          { user: req.user.userId },
          ...(userEmail ? [{ senderEmail: userEmail }] : []),
        ],
      }).sort({ createdAt: -1 }),
    ]);

    const orderTx = orders.map((o) => ({
      _id: o._id,
      kind: "order",
      reference: o.paystackReference || o.transactionRef || o._id.toString(),
      description: `Order #${o._id.toString().slice(-8).toUpperCase()}`,
      amount: o.amount,
      paidAmount: o.paidAmount || 0,
      giftCardAmount: o.giftCardAmount || 0,
      currency: o.currency || "NGN",
      paymentMethod: o.paymentMethod,
      paymentStatus: o.paymentStatus,
      createdAt: o.createdAt,
    }));

    const giftCardTx = giftCards.map((g) => ({
      _id: g._id,
      kind: "gift_card",
      reference: g.paystackReference || g.code,
      description: `Gift Card ${g.code} for ${g.recipientName}`,
      amount: g.amount,
      paidAmount: g.paymentStatus === "completed" ? g.amount : 0,
      giftCardAmount: 0,
      currency: g.currency || "NGN",
      paymentMethod: g.paymentMethod,
      paymentStatus: g.paymentStatus,
      createdAt: g.createdAt,
    }));

    const combined = [...orderTx, ...giftCardTx].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    res.json({ success: true, data: combined });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Public: Paystack Webhook Endpoint (HMAC-SHA512 Verified)
router.post("/webhook", async (req, res) => {
  try {
    if (!isPaystackConfigured()) {
      return res.status(200).json({
        success: true,
        message: "Paystack webhook endpoint ready (awaiting PAYSTACK_SECRET_KEY)",
      });
    }

    const signature = req.headers["x-paystack-signature"];
    const payloadString = req.rawBody
      ? req.rawBody.toString("utf8")
      : JSON.stringify(req.body);

    const expectedSignature = crypto
      .createHmac("sha512", process.env.PAYSTACK_SECRET_KEY)
      .update(payloadString)
      .digest("hex");

    if (!signature || signature !== expectedSignature) {
      return res
        .status(401)
        .json({ success: false, message: "Invalid Paystack signature" });
    }

    const event = req.body;
    if (event?.event === "charge.success" && event?.data?.reference) {
      const ref = event.data.reference;
      const order = await Order.findOne({
        $or: [{ paystackReference: ref }, { transactionRef: ref }],
      });

      if (order) {
        await markOrderAsPaid({
          order,
          transactionId: event.data.id,
          paidAmount: Number(event.data.amount || 0) / 100,
          reference: ref,
          req,
        });
      } else {
        const giftCard = await GiftCard.findOne({ paystackReference: ref });
        if (giftCard) {
          await markGiftCardAsPaid({
            giftCard,
            transactionId: event.data.id,
            reference: ref,
            req,
          });
        }
      }
    } else if (event?.event === "charge.failed" && event?.data?.reference) {
      const ref = event.data.reference;
      const order = await Order.findOne({
        $or: [{ paystackReference: ref }, { transactionRef: ref }],
      });
      if (order && order.paymentStatus !== "completed") {
        order.paymentStatus = "failed";
        order.updated = new Date();
        await order.save();
      } else {
        const giftCard = await GiftCard.findOne({ paystackReference: ref });
        if (giftCard && giftCard.paymentStatus !== "completed") {
          giftCard.paymentStatus = "failed";
          await giftCard.save();
        }
      }
    }

    res.status(200).json({ success: true, message: "Webhook processed" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = {
  router,
  isPaystackConfigured,
  initializePaystackTransaction,
  verifyPaystackTransaction,
  buildWhatsAppOrderUrl,
  markGiftCardAsPaid,
};
