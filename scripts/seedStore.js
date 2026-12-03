// scripts/seedStore.js
require("dotenv").config();
const mongoose = require("mongoose");
const Category = require("../models/categoryModel");
const DeliveryFee = require("../models/deliveryFeeModel");
const FAQ = require("../models/faqModel");

const CATEGORIES = [
  {
    categoryName: "Handcrafted Bags",
    slug: "handcrafted-bags",
    description:
      "Unique, elegant and beautifully designed handbags made with quality materials, including Aso-oke, leather and velvet.",
    categoryType: "bags",
    subcategories: [
      { subcategoryName: "Aso-Oke Bags", slug: "aso-oke-bags" },
      { subcategoryName: "Leather Bags", slug: "leather-bags" },
      { subcategoryName: "Velvet Bags", slug: "velvet-bags" },
      { subcategoryName: "Tote Bags", slug: "tote-bags" },
      {
        subcategoryName: "Crossbody & Shoulder Bags",
        slug: "crossbody-shoulder-bags",
      },
      { subcategoryName: "Clutches & Mini Bags", slug: "clutches-mini-bags" },
    ],
  },
  {
    categoryName: "Shoes",
    slug: "shoes",
    description:
      "Stylish footwear designed to add sophistication and comfort to your look.",
    categoryType: "shoes_accessories",
    subcategories: [
      { subcategoryName: "Heels", slug: "heels" },
      { subcategoryName: "Flats & Sandals", slug: "flats-sandals" },
      { subcategoryName: "Loafers & Mules", slug: "loafers-mules" },
    ],
  },
  {
    categoryName: "Belts",
    slug: "belts",
    description: "Fashionable finishing touches that bring every outfit together.",
    categoryType: "shoes_accessories",
    subcategories: [
      { subcategoryName: "Leather Belts", slug: "leather-belts" },
      { subcategoryName: "Statement Belts", slug: "statement-belts" },
    ],
  },
  {
    categoryName: "Wallets",
    slug: "wallets",
    description:
      "Functional and stylish wallets designed for everyday convenience.",
    categoryType: "shoes_accessories",
    subcategories: [
      { subcategoryName: "Leather Wallets", slug: "leather-wallets" },
      { subcategoryName: "Cardholders", slug: "cardholders" },
    ],
  },
  {
    categoryName: "Purses",
    slug: "purses",
    description: "Beautiful purses and statement pieces for every occasion.",
    categoryType: "bags",
    subcategories: [
      { subcategoryName: "Evening Purses", slug: "evening-purses" },
      { subcategoryName: "Everyday Purses", slug: "everyday-purses" },
    ],
  },
  {
    categoryName: "Other Fashion Accessories",
    slug: "other-fashion-accessories",
    description:
      "Carefully selected accessories to complete your personal style.",
    categoryType: "shoes_accessories",
    subcategories: [
      { subcategoryName: "Silk & Velvet Scarves", slug: "silk-velvet-scarves" },
      { subcategoryName: "Hair Accessories", slug: "hair-accessories" },
      { subcategoryName: "Bag Charms & Straps", slug: "bag-charms-straps" },
    ],
  },
];

const DELIVERY_ZONES = [
  {
    country: "nigeria",
    states: [
      { state: "lagos island", fee: 4000, estimatedDays: "1-2 business days" },
      { state: "lagos mainland", fee: 3500, estimatedDays: "1-2 business days" },
      { state: "lagos", fee: 3500, estimatedDays: "1-2 business days" },
      { state: "abuja fct", fee: 6500, estimatedDays: "2-4 business days" },
      { state: "ogun", fee: 4500, estimatedDays: "2-3 business days" },
      { state: "oyo", fee: 5000, estimatedDays: "2-4 business days" },
      { state: "rivers", fee: 6500, estimatedDays: "2-4 business days" },
      { state: "enugu", fee: 6500, estimatedDays: "3-5 business days" },
      { state: "kano", fee: 7000, estimatedDays: "3-5 business days" },
      { state: "delta", fee: 6000, estimatedDays: "3-5 business days" },
      { state: "other", fee: 7000, estimatedDays: "3-6 business days" },
    ],
  },
  {
    country: "united kingdom",
    states: [{ state: "all", fee: 45000, estimatedDays: "5-7 business days" }],
  },
  {
    country: "united states",
    states: [{ state: "all", fee: 55000, estimatedDays: "5-8 business days" }],
  },
  {
    country: "canada",
    states: [{ state: "all", fee: 55000, estimatedDays: "5-8 business days" }],
  },
  {
    country: "ghana",
    states: [{ state: "all", fee: 25000, estimatedDays: "3-5 business days" }],
  },
  {
    country: "south africa",
    states: [{ state: "all", fee: 35000, estimatedDays: "4-6 business days" }],
  },
];

const FAQS = [
  {
    question: "How can I place an order on Fashion Hubsession?",
    answer:
      "You can shop directly online and pay securely with Paystack (cards, bank transfer, USSD), or select WhatsApp Checkout to complete your order directly with our concierge on 08021175935.",
    category: "Orders & Payment",
    order: 1,
  },
  {
    question: "Do you deliver across Nigeria and internationally?",
    answer:
      "Yes! We deliver within Lagos in 1-2 business days, nationwide across Nigeria in 2-5 business days, and ship internationally via DHL Express.",
    category: "Shipping & Delivery",
    order: 2,
  },
  {
    question: "How do I care for my Aso-oke, leather, and velvet bags?",
    answer:
      "Store your handcrafted bags in the provided dust bag away from direct moisture and sunlight. Wipe leather gently with a soft dry cloth, and spot-clean Aso-oke and velvet without soaking.",
    category: "Product Care",
    order: 3,
  },
  {
    question: "Can I request a custom or bespoke colour combination?",
    answer:
      "Yes! Send us a Custom Order inquiry through our Contact page or message us on WhatsApp at 08021175935 with your preferred silhouette, colour, and material.",
    category: "Custom Orders",
    order: 4,
  },
  {
    question: "What is your return and exchange policy?",
    answer:
      "Unused items in original packaging with tags intact may be exchanged within 7 days of delivery. Bespoke or custom-made pieces are final sale unless damaged in transit.",
    category: "Returns & Exchanges",
    order: 5,
  },
];

const seedStore = async () => {
  if (!process.env.MONGO_URL) {
    console.error("MONGO_URL is not set in .env");
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URL);
  console.log("Connected to MongoDB for Fashion Hubsession store seeding...");

  for (const cat of CATEGORIES) {
    await Category.findOneAndUpdate(
      { slug: cat.slug },
      { $set: cat },
      { upsert: true, new: true }
    );
  }
  console.log(`Seeded ${CATEGORIES.length} categories.`);

  for (const zone of DELIVERY_ZONES) {
    await DeliveryFee.findOneAndUpdate(
      { country: zone.country },
      { $set: zone },
      { upsert: true, new: true }
    );
  }
  console.log(`Seeded ${DELIVERY_ZONES.length} delivery fee zones.`);

  for (const faq of FAQS) {
    await FAQ.findOneAndUpdate(
      { question: faq.question },
      { $set: faq },
      { upsert: true, new: true }
    );
  }
  console.log(`Seeded ${FAQS.length} FAQs.`);

  await mongoose.disconnect();
  console.log("Fashion Hubsession store seed complete.");
};

seedStore().catch((err) => {
  console.error("Seed error:", err);
  process.exit(1);
});
