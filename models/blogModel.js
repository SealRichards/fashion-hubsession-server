// models/blogModel.js
const mongoose = require("mongoose");

const blogSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    excerpt: { type: String, required: true, trim: true },
    content: { type: String, required: true },
    category: {
      type: String,
      default: "Style Guide",
      trim: true,
    },
    coverImage: { type: String, default: "" },
    authorName: { type: String, default: "Omodunni Alawale" },
    authorRole: { type: String, default: "Creative Director" },
    readTime: { type: String, default: "4 min read" },
    tags: [{ type: String, trim: true }],
    published: { type: Boolean, default: true },
    featured: { type: Boolean, default: false },
    publishedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Blog", blogSchema);

