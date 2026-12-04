// models/giftCardTierModel.js
const mongoose = require("mongoose");

const giftCardTierSchema = new mongoose.Schema(
  {
    amount: {
      type: Number,
      required: true,
      unique: true,
      min: 1000,
    },
    label: {
      type: String,
      trim: true,
      default: "",
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("giftCardTiers", giftCardTierSchema);

