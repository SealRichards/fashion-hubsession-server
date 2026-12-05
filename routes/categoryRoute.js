// routes/categoryRoute.js
const express = require("express");
const router = express.Router();
const Category = require("../models/categoryModel");
const Collection = require("../models/collectionModel");
const authMiddleware = require("../middlewares/authMiddleware");
const adminMiddleware = require("../middlewares/adminMiddleware");

const toSlug = (value = "") =>
  String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

// Public: Get all categories
router.get("/get-all-categories", async (req, res) => {
  try {
    const { categoryType } = req.query;
    const filter = categoryType ? { categoryType } : {};
    const categories = await Category.find(filter).sort({ createdAt: -1 });
    res.json({ success: true, data: categories });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Admin: Create category
router.post("/create", authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const {
      categoryName,
      slug,
      description,
      image,
      categoryType,
      collectionId,
      collectionName,
      subcategories,
    } = req.body;
    const normalizedSubcategories = Array.isArray(subcategories)
      ? subcategories.map((sub) => ({
          ...sub,
          slug: sub.slug || toSlug(sub.subcategoryName),
        }))
      : [];

    let resolvedCollectionRef = undefined;
    let resolvedCollectionName = collectionName || "";
    let resolvedCategoryType = categoryType || "general";

    if (collectionId) {
      const foundCollection = await Collection.findById(collectionId);
      if (foundCollection) {
        resolvedCollectionRef = foundCollection._id;
        resolvedCollectionName = foundCollection.name;
        resolvedCategoryType = foundCollection.slug;
      }
    }

    const newCategory = new Category({
      categoryName,
      slug: slug || toSlug(categoryName),
      description: description || "",
      image: image || "",
      categoryType: resolvedCategoryType,
      collectionRef: resolvedCollectionRef,
      collectionName: resolvedCollectionName,
      subcategories: normalizedSubcategories,
    });
    await newCategory.save();
    res.status(201).json({
      success: true,
      message: "Category created successfully",
      data: newCategory,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Admin: Update category
router.put("/update/:id", authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const updatePayload = { ...req.body };
    if (updatePayload.categoryName && !updatePayload.slug) {
      updatePayload.slug = toSlug(updatePayload.categoryName);
    }
    if (Array.isArray(updatePayload.subcategories)) {
      updatePayload.subcategories = updatePayload.subcategories.map((sub) => ({
        ...sub,
        slug: sub.slug || toSlug(sub.subcategoryName),
      }));
    }

    const updatedCategory = await Category.findByIdAndUpdate(
      req.params.id,
      updatePayload,
      { new: true }
    );
    if (!updatedCategory) {
      return res
        .status(404)
        .json({ success: false, message: "Category not found" });
    }
    res.json({
      success: true,
      message: "Category updated successfully",
      data: updatedCategory,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Admin: Delete category
router.delete(
  "/delete/:id",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const deleted = await Category.findByIdAndDelete(req.params.id);
      if (!deleted) {
        return res
          .status(404)
          .json({ success: false, message: "Category not found" });
      }
      res.json({ success: true, message: "Category deleted successfully" });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

module.exports = router;
