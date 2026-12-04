// models/orderModel.js
const mongoose = require("mongoose");

const OrderSchema = new mongoose.Schema(
  {
    products: [
      {
        _id: { type: mongoose.Schema.Types.ObjectId, ref: "products" },
        productName: String,
        productType: {
          type: String,
          trim: true,
        },
        material: String,
        price: Number,
        quantity: Number,
        size: String,
        color: String,
        attachments: [String],
      },
    ],
    orderChannel: {
      type: String,
      enum: ["online", "whatsapp"],
      default: "online",
    },
    transaction_id: { type: mongoose.Schema.Types.Mixed },
    transactionRef: { type: String, index: true },
    paystackReference: { type: String, default: "" },
    paystackAccessCode: { type: String, default: "" },
    paystackAuthorizationUrl: { type: String, default: "" },
    paymentMethod: {
      type: String,
      enum: [
        "paystack",
        "whatsapp",
        "bank_transfer",
        "manual",
        "gift_card",
        "gift_card_and_paystack",
      ],
      default: "paystack",
    },
    paymentStatus: {
      type: String,
      enum: ["pending", "completed", "failed", "refunded"],
      default: "pending",
    },
    currency: { type: String, default: "NGN" },
    subtotal: { type: Number, default: 0 },
    deliveryFee: { type: Number, default: 0 },
    discountCode: { type: String, default: "" },
    discountAmount: { type: Number, default: 0 },
    giftCardCode: { type: String, default: "" },
    giftCardAmount: { type: Number, default: 0 },
    amount: { type: Number, required: true },
    paidAmount: { type: Number, default: 0 },
    customerName: { type: String, default: "" },
    email: { type: String, required: true },
    phone: String,
    whatsappNumber: { type: String, default: "" },
    address: String,
    city: String,
    state: String,
    country: { type: String, default: "Nigeria" },
    postalCode: String,
    additionalInfo: String,
    trackingNumber: { type: String, default: "" },
    status: {
      type: String,
      default: "Processing",
      enum: [
        "Processing",
        "Payment Confirmed",
        "Handcrafting",
        "On the way",
        "Delivered",
        "Cancelled",
      ],
    },
    updated: Date,
    user: { type: mongoose.Schema.Types.ObjectId, ref: "users", required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("orders", OrderSchema);
