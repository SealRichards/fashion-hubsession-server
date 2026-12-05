// routes/collectionsRoute.js
const express = require("express");
const router = express.Router();
const Collection = require("../models/collectionModel");
const authMiddleware = require("../middlewares/authMiddleware");
const adminMiddleware = require("../middlewares/adminMiddleware");

const toSlug = (value = "") =>
  String(value)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

// Public: Get active collections
router.get("/", async (req, res) => {
  try {
    const collections = await Collection.find({ isActive: true }).sort({
      createdAt: -1,
    });
    res.json({ success: true, data: collections });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Admin: Get all collections
router.get(
  "/admin/all",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const collections = await Collection.find().sort({ createdAt: -1 });
      res.json({ success: true, data: collections });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

// Admin: Create unique collection
router.post(
  "/admin/create",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const { name, description, isActive } = req.body;
      if (!name || !String(name).trim()) {
        return res
          .status(400)
          .json({ success: false, message: "Collection name is required" });
      }

      const trimmedName = String(name).trim();
      const slug = toSlug(trimmedName);

      const existing = await Collection.findOne({ slug });
      if (existing) {
        return res.status(409).json({
          success: false,
          message: `Collection "${trimmedName}" already exists`,
        });
      }

      const collection = new Collection({
        name: trimmedName,
        slug,
        description: description ? String(description).trim() : "",
        isActive: isActive !== undefined ? Boolean(isActive) : true,
      });

      await collection.save();
      res.status(201).json({
        success: true,
        message: "Collection created successfully",
        data: collection,
      });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

// Admin: Update collection
router.put(
  "/admin/update/:id",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const { name, description, isActive } = req.body;
      const update = {};

      if (name !== undefined) {
        const trimmedName = String(name).trim();
        if (!trimmedName) {
          return res
            .status(400)
            .json({ success: false, message: "Collection name cannot be empty" });
        }
        const slug = toSlug(trimmedName);
        const duplicate = await Collection.findOne({
          slug,
          _id: { $ne: req.params.id },
        });
        if (duplicate) {
          return res.status(409).json({
            success: false,
            message: `Collection "${trimmedName}" already exists`,
          });
        }
        update.name = trimmedName;
        update.slug = slug;
      }

      if (description !== undefined) {
        update.description = String(description).trim();
      }
      if (isActive !== undefined) {
        update.isActive = Boolean(isActive);
      }

      const updated = await Collection.findByIdAndUpdate(
        req.params.id,
        update,
        { new: true }
      );
      if (!updated) {
        return res
          .status(404)
          .json({ success: false, message: "Collection not found" });
      }

      res.json({
        success: true,
        message: "Collection updated successfully",
        data: updated,
      });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

// Admin: Delete collection
router.delete(
  "/admin/delete/:id",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const deleted = await Collection.findByIdAndDelete(req.params.id);
      if (!deleted) {
        return res
          .status(404)
          .json({ success: false, message: "Collection not found" });
      }
      res.json({
        success: true,
        message: "Collection deleted successfully",
      });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

module.exports = router;

