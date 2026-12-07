// routes/deliveryFeeRoute.js
const express = require("express");
const router = express.Router();
const DeliveryFee = require("../models/deliveryFeeModel");
const Activity = require("../models/activityModel");
const authMiddleware = require("../middlewares/authMiddleware");
const adminMiddleware = require("../middlewares/adminMiddleware");

const normalizeKey = (value) => (value || "").trim().toLowerCase();

const mergeZoneStates = (existingStates = [], incomingStates = []) => {
  const stateMap = new Map();
  for (const item of [...existingStates, ...incomingStates]) {
    const stateName = normalizeKey(item?.state);
    if (!stateName) continue;
    stateMap.set(stateName, {
      state: stateName,
      fee: Math.max(0, Number(item?.fee) || 0),
      estimatedDays:
        typeof item?.estimatedDays === "string" && item.estimatedDays.trim()
          ? item.estimatedDays.trim()
          : "2-5 business days",
    });
  }
  return Array.from(stateMap.values());
};

const mergeZonesByCountry = (zones = []) => {
  const countryMap = new Map();
  for (const zone of zones) {
    const countryKey = normalizeKey(zone.country);
    if (!countryKey) continue;
    const plain = typeof zone.toObject === "function" ? zone.toObject() : zone;
    const existing = countryMap.get(countryKey);
    if (!existing) {
      countryMap.set(countryKey, {
        ...plain,
        country: countryKey,
        states: mergeZoneStates([], plain.states || []),
      });
    } else {
      existing.states = mergeZoneStates(existing.states, plain.states || []);
    }
  }
  return Array.from(countryMap.values());
};

// Public: Get all delivery fee zones
router.get("/", async (req, res) => {
  try {
    const zones = await DeliveryFee.find().sort({ country: 1, createdAt: 1 });
    res.json({ success: true, data: mergeZonesByCountry(zones) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Public: Calculate delivery fee for a country & state
router.get("/calculate", async (req, res) => {
  try {
    const country = normalizeKey(req.query.country || "nigeria");
    const state = normalizeKey(req.query.state);

    const zones = await DeliveryFee.find({ country });
    if (!zones.length) {
      return res.json({
        success: true,
        data: { country, state, fee: 0, estimatedDays: "TBD", found: false },
      });
    }

    const mergedStates = zones.flatMap((z) => z.states || []);
    const stateObj = mergedStates.find((s) => normalizeKey(s.state) === state);
    res.json({
      success: true,
      data: {
        country: zones[0].country,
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

// Admin: Create or append to delivery fee zone by country
router.post(
  "/admin/create",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const { country, states } = req.body;
      const normalizedCountry = normalizeKey(country);
      if (!normalizedCountry) {
        return res
          .status(400)
          .json({ success: false, message: "Country is required" });
      }

      const incomingStates = mergeZoneStates([], Array.isArray(states) ? states : []);
      const existingZones = await DeliveryFee.find({
        country: normalizedCountry,
      }).sort({ createdAt: 1 });

      if (existingZones.length > 0) {
        const primaryZone = existingZones[0];
        const existingCombinedStates = existingZones.flatMap(
          (z) => z.states || []
        );
        primaryZone.states = mergeZoneStates(
          existingCombinedStates,
          incomingStates
        );
        await primaryZone.save();

        if (existingZones.length > 1) {
          await DeliveryFee.deleteMany({
            _id: { $in: existingZones.slice(1).map((z) => z._id) },
          });
        }

        await new Activity({
          user: req.user.userId,
          action: "DELIVERY_FEE_UPDATED",
          details: `Updated delivery fee zone for ${primaryZone.country}`,
          ipAddress: req.ip,
        }).save();

        return res.status(200).json({
          success: true,
          message: "Delivery fee zone updated successfully",
          data: primaryZone,
        });
      }

      const zone = new DeliveryFee({
        country: normalizedCountry,
        states: incomingStates,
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
      const payload = { ...req.body };
      if (typeof payload.country === "string") {
        payload.country = normalizeKey(payload.country);
      }
      if (Array.isArray(payload.states)) {
        payload.states = mergeZoneStates([], payload.states);
      }

      const updated = await DeliveryFee.findByIdAndUpdate(
        req.params.id,
        payload,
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
