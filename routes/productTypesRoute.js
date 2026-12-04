// routes/productTypesRoute.js
const express = require("express");
const router = express.Router();
const ProductType = require("../models/productTypeModel");
const authMiddleware = require("../middlewares/authMiddleware");
const adminMiddleware = require("../middlewares/adminMiddleware");

const toSlug = (value = "") =>
  String(value)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

// Public: Get active product types
router.get("/", async (req, res) => {
  try {
    const types = await ProductType.find({ isActive: true }).sort({
      createdAt: -1,
    });
    res.json({ success: true, data: types });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Admin: Get all product types
router.get(
  "/admin/all",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const types = await ProductType.find().sort({ createdAt: -1 });
      res.json({ success: true, data: types });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

// Admin: Create unique product type
router.post(
  "/admin/create",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const { name, isActive } = req.body;
      if (!name || !String(name).trim()) {
        return res
          .status(400)
          .json({ success: false, message: "Product type name is required" });
      }
      const trimmedName = String(name).trim();
      const slug = toSlug(trimmedName);

      const existing = await ProductType.findOne({ slug });
      if (existing) {
        return res.status(409).json({
          success: false,
          message: `Product type "${trimmedName}" already exists`,
        });
      }

      const productType = new ProductType({
        name: trimmedName,
        slug,
        isActive: isActive !== undefined ? Boolean(isActive) : true,
      });
      await productType.save();

      res.status(201).json({
        success: true,
        message: "Product type created successfully",
        data: productType,
      });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

// Admin: Delete product type
router.delete(
  "/admin/delete/:id",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const deleted = await ProductType.findByIdAndDelete(req.params.id);
      if (!deleted) {
        return res
          .status(404)
          .json({ success: false, message: "Product type not found" });
      }
      res.json({ success: true, message: "Product type deleted successfully" });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

module.exports = router;

