// models/productModel.js
const mongoose = require("mongoose");

const productSchema = new mongoose.Schema(
  {
    productName: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      trim: true,
      lowercase: true,
    },
    sku: {
      type: String,
      trim: true,
      default: "",
    },
    productType: {
      type: String,
      trim: true,
      required: true,
      default: "bags",
    },
    collectionName: {
      type: String,
      trim: true,
      default: "",
    },
    collectionRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Collection",
      required: false,
    },
    availabilityStatus: {
      type: String,
      enum: ["in_store", "pre_order"],
      default: "in_store",
    },
    material: {
      type: String,
      trim: true,
      default: "",
    },
    description: {
      type: String,
      required: true,
      maxLength: 5000,
    },
    careInstructions: {
      type: String,
      trim: true,
      default: "",
    },
    dimensions: {
      type: String,
      trim: true,
      default: "",
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    compareAtPrice: {
      type: Number,
      min: 0,
      default: null,
    },
    categories: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Category",
      },
    ],
    subcategoryId: {
      type: mongoose.Schema.Types.ObjectId,
      required: false,
    },
    discounts: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "discounts",
    },
    quantity: {
      type: Number,
      default: 0,
      min: 0,
    },
    color: {
      type: [String],
      default: [],
    },
    size: {
      type: [String],
      default: [],
    },
    shipping: {
      type: Boolean,
      default: true,
    },
    isHandcrafted: {
      type: Boolean,
      default: true,
    },
    isNewArrival: {
      type: Boolean,
      default: false,
    },
    isBestseller: {
      type: Boolean,
      default: false,
    },
    sold: {
      type: Number,
      default: 0,
    },
    attachments: {
      type: [String],
      default: [],
    },
    isFeatured: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("products", productSchema);
