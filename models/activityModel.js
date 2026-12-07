// models/activityModel.js
const mongoose = require("mongoose");

const activitySchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "users",
      required: true,
    },
    action: {
      type: String,
      required: true,
      enum: [
        "LOGIN",
        "ADMIN_LOGIN",
        "ORDER_CREATED",
        "PAYMENT_COMPLETED",
        "WISHLIST_UPDATED",
        "LOGOUT",
        "PROFILE_UPDATED",
        "PASSWORD_CHANGED",
        "NEWSLETTER_SENT",
        "INQUIRY_CREATED",
        "INQUIRY_UPDATED",
        "INQUIRY_DELETED",
        "FAQ_CREATED",
        "FAQ_UPDATED",
        "FAQ_DELETED",
        "DELIVERY_FEE_UPDATED",
        "BLOG_CREATED",
        "BLOG_UPDATED",
        "BLOG_DELETED",
        "GIFT_CARD_ACTIVATED",
        "GIFT_CARD_REDEEMED",
        "ORDER_CANCELLED",
        "ORDER_REFUNDED",
        "PAYMENT_FAILED",
      ],
    },
    details: { type: String, required: true },
    ipAddress: String,
  },
  { timestamps: true }
);

module.exports = mongoose.model("activities", activitySchema);
