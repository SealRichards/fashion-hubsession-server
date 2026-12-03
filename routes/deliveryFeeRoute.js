// routes/deliveryFeeRoute.js
const express = require("express");
const router = express.Router();
const DeliveryFee = require("../models/deliveryFeeModel");
const Activity = require("../models/activityModel");
const authMiddleware = require("../middlewares/authMiddleware");
const adminMiddleware = require("../middlewares/adminMiddleware");

// Public: Get all delivery fee zones
router.get("/", async (req, res) => {
  try {
    const zones = await DeliveryFee.find().sort({ country: 1 });
    res.json({ success: true, data: zones });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Public: Calculate delivery fee for a country & state
router.get("/calculate", async (req, res) => {
  try {
    const country = (req.query.country || "nigeria").trim().toLowerCase();
    const state = (req.query.state || "").trim().toLowerCase();

    const zone = await DeliveryFee.findOne({ country });
    if (!zone) {
      return res.json({
        success: true,
        data: { country, state, fee: 0, estimatedDays: "TBD", found: false },
      });
    }

    const stateObj = zone.states.find((s) => s.state === state);
    res.json({
      success: true,
      data: {
        country: zone.country,
        state: stateObj ? stateObj.state : state,
        fee: stateObj ? stateObj.fee : 0,
        estimatedDays: stateObj ? stateObj.estimatedDays : "3-7 business days",
        found: Boolean(stateObj),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Admin: Create delivery fee zone
router.post(
  "/admin/create",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const { country, states } = req.body;
      if (!country) {
        return res
          .status(400)
          .json({ success: false, message: "Country is required" });
      }

      const zone = new DeliveryFee({
        country: country.trim().toLowerCase(),
        states: Array.isArray(states) ? states : [],
      });
      await zone.save();

      await new Activity({
        user: req.user.userId,
        action: "DELIVERY_FEE_UPDATED",
        details: `Created delivery fee zone for ${zone.country}`,
        ipAddress: req.ip,
      }).save();

      res.status(201).json({
        success: true,
        message: "Delivery fee zone created successfully",
        data: zone,
      });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

// Admin: Update delivery fee zone
router.put(
  "/admin/update/:id",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const updated = await DeliveryFee.findByIdAndUpdate(
        req.params.id,
        req.body,
        { new: true }
      );
      if (!updated) {
        return res
          .status(404)
          .json({ success: false, message: "Delivery fee zone not found" });
      }

      await new Activity({
        user: req.user.userId,
        action: "DELIVERY_FEE_UPDATED",
        details: `Updated delivery fee zone for ${updated.country}`,
        ipAddress: req.ip,
      }).save();

      res.json({
        success: true,
        message: "Delivery fee zone updated successfully",
        data: updated,
      });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

// Admin: Delete delivery fee zone
router.delete(
  "/admin/delete/:id",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const deleted = await DeliveryFee.findByIdAndDelete(req.params.id);
      if (!deleted) {
        return res
          .status(404)
          .json({ success: false, message: "Delivery fee zone not found" });
      }
      res.json({
        success: true,
        message: "Delivery fee zone deleted successfully",
      });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

module.exports = router;
