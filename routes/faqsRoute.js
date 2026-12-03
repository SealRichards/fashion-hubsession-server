// routes/faqsRoute.js
const express = require("express");
const router = express.Router();
const FAQ = require("../models/faqModel");
const Activity = require("../models/activityModel");
const authMiddleware = require("../middlewares/authMiddleware");
const adminMiddleware = require("../middlewares/adminMiddleware");

// Public: Get active FAQs
router.get("/", async (req, res) => {
  try {
    const { category } = req.query;
    const filter = { isActive: true };
    if (category) filter.category = category;

    const faqs = await FAQ.find(filter).sort({ order: 1, createdAt: 1 });
    res.json({ success: true, data: faqs });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Admin: Get all FAQs (including inactive)
router.get(
  "/admin/all",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const faqs = await FAQ.find().sort({ order: 1, createdAt: -1 });
      res.json({ success: true, data: faqs });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

// Admin: Create FAQ
router.post(
  "/admin/create",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const { question, answer, category, order, isActive } = req.body;
      if (!question || !answer) {
        return res.status(400).json({
          success: false,
          message: "Question and answer are required",
        });
      }

      const faq = new FAQ({
        question,
        answer,
        category: category || "General",
        order: order !== undefined ? Number(order) : 0,
        isActive: isActive !== undefined ? Boolean(isActive) : true,
      });
      await faq.save();

      await new Activity({
        user: req.user.userId,
        action: "FAQ_CREATED",
        details: `Created FAQ: "${faq.question.slice(0, 60)}"`,
        ipAddress: req.ip,
      }).save();

      res.status(201).json({
        success: true,
        message: "FAQ created successfully",
        data: faq,
      });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

// Admin: Update FAQ
router.put(
  "/admin/update/:id",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const updated = await FAQ.findByIdAndUpdate(req.params.id, req.body, {
        new: true,
      });
      if (!updated) {
        return res
          .status(404)
          .json({ success: false, message: "FAQ not found" });
      }

      await new Activity({
        user: req.user.userId,
        action: "FAQ_UPDATED",
        details: `Updated FAQ: "${updated.question.slice(0, 60)}"`,
        ipAddress: req.ip,
      }).save();

      res.json({
        success: true,
        message: "FAQ updated successfully",
        data: updated,
      });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

// Admin: Delete FAQ
router.delete(
  "/admin/delete/:id",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const deleted = await FAQ.findByIdAndDelete(req.params.id);
      if (!deleted) {
        return res
          .status(404)
          .json({ success: false, message: "FAQ not found" });
      }

      await new Activity({
        user: req.user.userId,
        action: "FAQ_DELETED",
        details: `Deleted FAQ: "${deleted.question.slice(0, 60)}"`,
        ipAddress: req.ip,
      }).save();

      res.json({ success: true, message: "FAQ deleted successfully" });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

module.exports = router;
