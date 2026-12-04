// routes/giftCardsRoute.js
const express = require("express");
const router = express.Router();
const GiftCard = require("../models/giftCardModel");
const authMiddleware = require("../middlewares/authMiddleware");
const adminMiddleware = require("../middlewares/adminMiddleware");
const { initializePaystackTransaction } = require("./paymentsRoute");

// Public / Authenticated: Purchase a Gift Card (Digital or Physical)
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

    const reference = `fh_gift_${Date.now()}_${Math.random()
      .toString(36)
      .slice(2, 7)}`;
    const resolvedMethod = paymentMethod || "paystack";
    const resolvedCurrency = (currency || "NGN").toUpperCase();

    const giftCard = new GiftCard({
      amount: numericAmount,
      balance: numericAmount,
      currency: resolvedCurrency,
      cardType: cardType || "digital",
      recipientName: recipientName.trim(),
      recipientEmail: recipientEmail.trim().toLowerCase(),
      senderName: senderName.trim(),
      senderEmail: senderEmail.trim().toLowerCase(),
      message: message || "",
      deliveryDate: deliveryDate ? new Date(deliveryDate) : new Date(),
      paymentMethod: resolvedMethod,
      paymentStatus: "pending",
      status: "pending",
      paystackReference: resolvedMethod === "paystack" ? reference : "",
      user: userId || undefined,
    });

    await giftCard.save();

    let payment = null;
    if (resolvedMethod === "paystack") {
      payment = await initializePaystackTransaction({
        email: giftCard.senderEmail,
        amount: numericAmount,
        currency: resolvedCurrency,
        reference,
        metadata: { giftCardId: giftCard._id.toString(), code: giftCard.code },
      });
    }

    const whatsappNumber = (
      process.env.WHATSAPP_NUMBER || "2348021175935"
    ).replace(/[^\d]/g, "");
    const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
      `Hello Fashion Hubsession! I just ordered a ${resolvedCurrency} ${numericAmount.toLocaleString()} ${giftCard.cardType} Gift Card (${giftCard.code}) for ${giftCard.recipientName}.`
    )}`;

    res.status(201).json({
      success: true,
      message: "Gift card order created successfully",
      data: {
        giftCard,
        payment,
        whatsappUrl,
      },
    });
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

