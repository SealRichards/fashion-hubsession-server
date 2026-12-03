// routes/inquiriesRoute.js
const express = require("express");
const router = express.Router();
const Inquiry = require("../models/inquiryModel");
const User = require("../models/userModel");
const Notification = require("../models/notificationsModel");
const Activity = require("../models/activityModel");
const authMiddleware = require("../middlewares/authMiddleware");
const adminMiddleware = require("../middlewares/adminMiddleware");
const emailServices = require("../utils/emailServices");

// Public: Submit Contact / Custom Order Inquiry
router.post("/submit", async (req, res) => {
  try {
    const {
      fullName,
      email,
      phone,
      whatsappNumber,
      inquiryType,
      subject,
      message,
    } = req.body;

    if (!fullName || !email || !message) {
      return res.status(400).json({
        success: false,
        message: "Full name, email, and message are required",
      });
    }

    const inquiry = new Inquiry({
      fullName: fullName.trim(),
      email: email.trim().toLowerCase(),
      phone: phone || "",
      whatsappNumber: whatsappNumber || phone || "",
      inquiryType: inquiryType || "general",
      subject: subject || "",
      message: message.trim(),
      ipAddress: req.ip,
    });

    await inquiry.save();

    await emailServices.sendInquiryConfirmation(inquiry);
    await emailServices.sendAdminInquiryNotification(inquiry);

    const admins = await User.find({ role: "admin" }).select("_id");
    for (const admin of admins) {
      const notif = new Notification({
        user: admin._id,
        title: "New Customer Inquiry",
        description: `${inquiry.fullName} submitted a ${inquiry.inquiryType} inquiry.`,
        type: "inquiry",
        onClick: "/inquiries",
      });
      await notif.save();
      if (req.io) {
        req.io.to(admin._id.toString()).emit("new-notification", notif);
      }
    }

    res.status(201).json({
      success: true,
      message: "Inquiry submitted successfully. We will respond shortly!",
      data: inquiry,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Admin: Get all inquiries
router.get(
  "/admin/all",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const { status, inquiryType } = req.query;
      const filter = {};
      if (status) filter.status = status;
      if (inquiryType) filter.inquiryType = inquiryType;

      const inquiries = await Inquiry.find(filter).sort({ createdAt: -1 });
      res.json({ success: true, data: inquiries });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

// Admin: Get single inquiry
router.get(
  "/admin/:id",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const inquiry = await Inquiry.findById(req.params.id);
      if (!inquiry) {
        return res
          .status(404)
          .json({ success: false, message: "Inquiry not found" });
      }
      res.json({ success: true, data: inquiry });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

// Admin: Update inquiry status / notes
router.put(
  "/admin/update/:id",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const { status, adminNotes } = req.body;
      const updatePayload = {};
      if (status !== undefined) updatePayload.status = status;
      if (adminNotes !== undefined) updatePayload.adminNotes = adminNotes;

      const updated = await Inquiry.findByIdAndUpdate(
        req.params.id,
        updatePayload,
        { new: true }
      );
      if (!updated) {
        return res
          .status(404)
          .json({ success: false, message: "Inquiry not found" });
      }

      await new Activity({
        user: req.user.userId,
        action: "INQUIRY_UPDATED",
        details: `Updated inquiry from ${updated.fullName} to "${updated.status}"`,
        ipAddress: req.ip,
      }).save();

      res.json({
        success: true,
        message: "Inquiry updated successfully",
        data: updated,
      });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

// Admin: Delete inquiry
router.delete(
  "/admin/delete/:id",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const deleted = await Inquiry.findByIdAndDelete(req.params.id);
      if (!deleted) {
        return res
          .status(404)
          .json({ success: false, message: "Inquiry not found" });
      }

      await new Activity({
        user: req.user.userId,
        action: "INQUIRY_DELETED",
        details: `Deleted inquiry from ${deleted.fullName}`,
        ipAddress: req.ip,
      }).save();

      res.json({ success: true, message: "Inquiry deleted successfully" });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

module.exports = router;
