// routes/giftCardsRoute.js
const express = require("express");
const router = express.Router();
const GiftCard = require("../models/giftCardModel");
const GiftCardTier = require("../models/giftCardTierModel");
const User = require("../models/userModel");
const authMiddleware = require("../middlewares/authMiddleware");
const adminMiddleware = require("../middlewares/adminMiddleware");
const {
  initializePaystackTransaction,
  verifyPaystackTransaction,
  markGiftCardAsPaid,
} = require("./paymentsRoute");

// Public: Get active dynamic gift card tiers (amounts)
router.get("/tiers", async (req, res) => {
  try {
    const tiers = await GiftCardTier.find({ isActive: true }).sort({ amount: 1 });
    res.json({ success: true, data: tiers });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Admin: Get all gift card tiers
router.get("/admin/tiers", authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const tiers = await GiftCardTier.find().sort({ amount: 1 });
    res.json({ success: true, data: tiers });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Admin: Create dynamic gift card amount tier
router.post("/admin/tiers", authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const numericAmount = Number(req.body.amount);
    if (!numericAmount || numericAmount < 1000) {
      return res.status(400).json({
        success: false,
        message: "Gift card amount must be at least 1,000 NGN",
      });
    }

    const existing = await GiftCardTier.findOne({ amount: numericAmount });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: `Gift card amount ${numericAmount.toLocaleString()} already exists`,
      });
    }

    const tier = new GiftCardTier({
      amount: numericAmount,
      label: req.body.label ? String(req.body.label).trim() : "",
      isActive: req.body.isActive !== undefined ? Boolean(req.body.isActive) : true,
    });
    await tier.save();
    res.status(201).json({
      success: true,
      message: "Gift card amount created successfully",
      data: tier,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Admin: Delete gift card tier
router.delete(
  "/admin/tiers/:id",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const deleted = await GiftCardTier.findByIdAndDelete(req.params.id);
      if (!deleted) {
        return res
          .status(404)
          .json({ success: false, message: "Gift card amount not found" });
      }
      res.json({ success: true, message: "Gift card amount deleted" });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

// Public / Authenticated: Purchase a Gift Card (Paystack-only activation, registered recipient)
router.post("/purchase", async (req, res) => {
  try {
    const {
      amount,
      currency,
      cardType,
      recipientName,
      recipientEmail,
      senderName,
      senderEmail,
      message,
      deliveryDate,
      paymentMethod,
      callbackUrl,
      userId,
    } = req.body;

    const numericAmount = Number(amount);
    if (!numericAmount || numericAmount < 1000) {
      return res.status(400).json({
        success: false,
        message: "Gift card amount must be at least 1,000 NGN",
      });
    }

    if (!recipientName || !recipientEmail || !senderName || !senderEmail) {
      return res.status(400).json({
        success: false,
        message:
          "Recipient name/email and sender name/email are required",
      });
    }

    if (paymentMethod && paymentMethod !== "paystack") {
      return res.status(400).json({
        success: false,
        message: "Gift cards must be paid and activated via Paystack",
      });
    }

    const normalizedRecipientEmail = recipientEmail.trim().toLowerCase();
    const recipientUser = await User.findOne({ email: normalizedRecipientEmail });
    if (!recipientUser) {
      return res.status(400).json({
        success: false,
        message:
          "Recipient must be a registered Fashion Hubsession user to receive a gift card.",
      });
    }

    const reference = `fh_gift_${Date.now()}_${Math.random()
      .toString(36)
      .slice(2, 7)}`;
    const resolvedCurrency = (currency || "NGN").toUpperCase();

    const giftCard = new GiftCard({
      amount: numericAmount,
      balance: numericAmount,
      currency: resolvedCurrency,
      cardType: cardType || "digital",
      recipientName: recipientName.trim(),
      recipientEmail: normalizedRecipientEmail,
      recipientUser: recipientUser._id,
      senderName: senderName.trim(),
      senderEmail: senderEmail.trim().toLowerCase(),
      message: message || "",
      deliveryDate: deliveryDate ? new Date(deliveryDate) : new Date(),
      paymentMethod: "paystack",
      paymentStatus: "pending",
      status: "pending",
      paystackReference: reference,
      user: userId || undefined,
    });

    await giftCard.save();

    const payment = await initializePaystackTransaction({
      email: giftCard.senderEmail,
      amount: numericAmount,
      currency: resolvedCurrency,
      reference,
      callbackUrl:
        callbackUrl ||
        `${process.env.FRONTEND_URL || "http://localhost:3000"}/checkout/verify?type=gift-card`,
      metadata: { giftCardId: giftCard._id.toString(), code: giftCard.code },
    });

    res.status(201).json({
      success: true,
      message: "Gift card order created. Complete Paystack payment to activate.",
      data: {
        giftCard,
        payment,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Public / Authenticated: Verify Gift Card Paystack Payment & Activate Card
router.post("/verify/:reference", async (req, res) => {
  try {
    const { reference } = req.params;
    const giftCard = await GiftCard.findOne({ paystackReference: reference });
    if (!giftCard) {
      return res
        .status(404)
        .json({ success: false, message: "Gift card not found for reference" });
    }

    const txData = await verifyPaystackTransaction(reference, giftCard.amount);
    if (txData.status !== "success") {
      return res.status(400).json({
        success: false,
        message: `Payment not successful (status: ${txData.status})`,
      });
    }

    const activatedCard = await markGiftCardAsPaid({
      giftCard,
      transactionId: txData.id,
      reference,
      req,
    });

    res.json({
      success: true,
      message: "Gift card payment verified and activated",
      data: activatedCard,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Protected: Get Logged-in User's Gift Cards (Received or Purchased)
router.get("/my-cards", authMiddleware, async (req, res) => {
  try {
    const userDoc = await User.findById(req.user.userId).select("email");
    const email = userDoc?.email?.toLowerCase() || "";
    const cards = await GiftCard.find({
      $or: [
        { recipientUser: req.user.userId },
        { user: req.user.userId },
        ...(email ? [{ recipientEmail: email }, { senderEmail: email }] : []),
      ],
    }).sort({ createdAt: -1 });

    res.json({ success: true, data: cards });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Public: Validate Gift Card Code & Balance
router.post("/validate", async (req, res) => {
  try {
    const { code } = req.body;
    if (!code) {
      return res
        .status(400)
        .json({ success: false, message: "Gift card code is required" });
    }

    const giftCard = await GiftCard.findOne({
      code: code.trim().toUpperCase(),
      status: "active",
      balance: { $gt: 0 },
    });

    if (!giftCard) {
      return res.status(404).json({
        success: false,
        message: "Gift card is invalid, inactive, or has zero balance",
      });
    }

    res.json({ success: true, data: giftCard });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Admin: Get all gift cards
router.get(
  "/admin/all",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const giftCards = await GiftCard.find().sort({ createdAt: -1 });
      res.json({ success: true, data: giftCards });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

// Admin: Update gift card status or balance
router.put(
  "/admin/update/:id",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const updated = await GiftCard.findByIdAndUpdate(
        req.params.id,
        req.body,
        { new: true }
      );
      if (!updated) {
        return res
          .status(404)
          .json({ success: false, message: "Gift card not found" });
      }
      res.json({
        success: true,
        message: "Gift card updated successfully",
        data: updated,
      });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

// Admin: Delete gift card
router.delete(
  "/admin/delete/:id",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const deleted = await GiftCard.findByIdAndDelete(req.params.id);
      if (!deleted) {
        return res
          .status(404)
          .json({ success: false, message: "Gift card not found" });
      }
      res.json({ success: true, message: "Gift card deleted successfully" });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

module.exports = router;

