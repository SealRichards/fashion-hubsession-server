// models/giftCardModel.js
const mongoose = require("mongoose");
const crypto = require("crypto");

const generateGiftCardCode = () => {
  const part1 = crypto.randomBytes(2).toString("hex").toUpperCase();
  const part2 = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `FH-GIFT-${part1}-${part2}`;
};

const giftCardSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      unique: true,
      uppercase: true,
      trim: true,
      default: generateGiftCardCode,
    },
    amount: {
      type: Number,
      required: true,
      min: 1000,
    },
    balance: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      default: "NGN",
    },
    cardType: {
      type: String,
      enum: ["digital", "physical"],
      default: "digital",
    },
    recipientName: {
      type: String,
      required: true,
      trim: true,
    },
    recipientEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    senderName: {
      type: String,
      required: true,
      trim: true,
    },
    senderEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    message: {
      type: String,
      trim: true,
      default: "",
    },
    deliveryDate: {
      type: Date,
      default: Date.now,
    },
    status: {
      type: String,
      enum: ["pending", "active", "redeemed", "expired", "cancelled"],
      default: "pending",
    },
    paymentMethod: {
      type: String,
      enum: ["paystack"],
      default: "paystack",
    },
    paymentStatus: {
      type: String,
      enum: ["pending", "completed"],
      default: "pending",
    },
    paystackReference: {
      type: String,
      default: "",
    },
    transactionId: {
      type: String,
      default: "",
    },
    activatedAt: {
      type: Date,
    },
    recipientUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "users",
      required: false,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "users",
      required: false,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("giftCards", giftCardSchema);

