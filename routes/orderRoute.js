// routes/orderRoute.js
const express = require("express");
const router = express.Router();
const mongoose = require("mongoose");
const Order = require("../models/orderModel");
const Product = require("../models/productModel");
const DeliveryFee = require("../models/deliveryFeeModel");
const Discount = require("../models/discountModel");
const GiftCard = require("../models/giftCardModel");
const Activity = require("../models/activityModel");
const Notification = require("../models/notificationsModel");
const User = require("../models/userModel");
const authMiddleware = require("../middlewares/authMiddleware");
const adminMiddleware = require("../middlewares/adminMiddleware");
const emailServices = require("../utils/emailServices");
const {
  initializePaystackTransaction,
  buildWhatsAppOrderUrl,
} = require("./paymentsRoute");

// User: Create Order (Paystack Online Checkout or WhatsApp Order)
router.post("/create-order", authMiddleware, async (req, res) => {
  const {
    products: itemsFromClient,
    customerName,
    phone,
    whatsappNumber,
    address,
    city,
    state,
    country,
    postalCode,
    email,
    additionalInfo,
    discountCode,
    giftCardCode,
    currency,
    paymentMethod,
    orderChannel,
    callbackUrl,
  } = req.body;
  const userId = req.user.userId;

  if (!Array.isArray(itemsFromClient) || itemsFromClient.length === 0) {
    return res
      .status(400)
      .json({ success: false, message: "No order items provided" });
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const enrichedProducts = [];
    const lowStockProducts = [];
    let itemsSubtotal = 0;
    let requiresShipping = false;

    for (const item of itemsFromClient) {
      const productDoc = await Product.findById(item._id).session(session);
      if (!productDoc) {
        throw new Error(`Product ${item._id} not found`);
      }

      const qty = Number(item.quantity || 1);
      if (productDoc.quantity < qty) {
        throw new Error(`Insufficient stock for ${productDoc.productName}`);
      }

      if (productDoc.shipping !== false) {
        requiresShipping = true;
      }

      productDoc.quantity -= qty;
      productDoc.sold += qty;
      await productDoc.save({ session });
      if (productDoc.quantity < 5) {
        lowStockProducts.push({
          _id: productDoc._id,
          productName: productDoc.productName,
          quantity: productDoc.quantity,
        });
      }

      const unitPrice = productDoc.price;
      itemsSubtotal += unitPrice * qty;

      enrichedProducts.push({
        _id: productDoc._id,
        productName: productDoc.productName,
        productType: productDoc.productType,
        material: productDoc.material || "",
        price: unitPrice,
        quantity: qty,
        size: item.size || "",
        color: item.color || "",
        attachments: productDoc.attachments,
      });
    }

    // Calculate shipping delivery fee by country & state
    let deliveryFee = 0;
    const resolvedCountry = country || "Nigeria";
    if (requiresShipping && resolvedCountry) {
      const deliveryFeeRecords = await DeliveryFee.find({
        country: resolvedCountry.trim().toLowerCase(),
      });
      const normalizedState = state?.trim().toLowerCase();
      const deliveryFeeObj = deliveryFeeRecords
        .flatMap((record) => record.states || [])
        .find((s) => s.state?.trim().toLowerCase() === normalizedState);
      deliveryFee = deliveryFeeObj ? deliveryFeeObj.fee : 0;
    }

    // Apply optional discount code
    let discountAmount = 0;
    let appliedDiscountCode = "";
    if (discountCode) {
      const discount = await Discount.findOne({
        discountCode: discountCode.trim().toUpperCase(),
        isActive: true,
        expiryDate: { $gt: new Date() },
      });
      if (discount) {
        discountAmount = Number(
          ((itemsSubtotal * discount.discountPercentage) / 100).toFixed(2)
        );
        appliedDiscountCode = discount.discountCode;
      }
    }

    const amountBeforeGiftCard = Math.max(
      0,
      Number((itemsSubtotal - discountAmount + deliveryFee).toFixed(2))
    );

    let giftCardAmount = 0;
    let appliedGiftCardCode = "";
    let redeemedGiftCard = null;
    const requestedMethod = paymentMethod || "paystack";

    if (requestedMethod === "gift_card" && (!giftCardCode || !String(giftCardCode).trim())) {
      throw new Error("Please provide an active gift card code to pay by gift card");
    }

    if (giftCardCode && String(giftCardCode).trim() && requestedMethod !== "paystack") {
      const normalizedCode = String(giftCardCode).trim().toUpperCase();
      redeemedGiftCard = await GiftCard.findOne({
        code: normalizedCode,
        status: "active",
        balance: { $gt: 0 },
      }).session(session);

      if (!redeemedGiftCard) {
        throw new Error("Gift card is invalid, inactive, or has zero balance");
      }

      if (Number(redeemedGiftCard.balance) < amountBeforeGiftCard) {
        throw new Error(
          `Gift card balance (${redeemedGiftCard.balance}) must cover the full order total including delivery fee (${amountBeforeGiftCard}). Please choose another card or pay via Paystack.`
        );
      }

      giftCardAmount = amountBeforeGiftCard;
      appliedGiftCardCode = redeemedGiftCard.code;
      redeemedGiftCard.balance = Number(
        Math.max(0, redeemedGiftCard.balance - giftCardAmount).toFixed(2)
      );
      if (redeemedGiftCard.balance <= 0) {
        redeemedGiftCard.balance = 0;
        redeemedGiftCard.status = "expired";
      }
      await redeemedGiftCard.save({ session });
    }

    const remainingPayableAmount = Math.max(
      0,
      Number((amountBeforeGiftCard - giftCardAmount).toFixed(2))
    );
    const totalAmount = remainingPayableAmount;
    const txRef = `fh_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const resolvedPaymentMethod =
      giftCardAmount > 0 && remainingPayableAmount === 0
        ? "gift_card"
        : requestedMethod;
    const isFullyPaidByGiftCard = resolvedPaymentMethod === "gift_card";
    const resolvedChannel =
      orderChannel ||
      (resolvedPaymentMethod === "whatsapp" ? "whatsapp" : "online");
    const resolvedCurrency = (currency || "NGN").toUpperCase();

    let resolvedEmail = email || req.body.email;
    let resolvedName = customerName || "";
    if (!resolvedEmail || !resolvedName) {
      const orderUser = await User.findById(userId).select(
        "email firstName lastName"
      );
      if (!resolvedEmail && orderUser) {
        resolvedEmail = orderUser.email;
      }
      if (!resolvedName && orderUser) {
        resolvedName = `${orderUser.firstName} ${orderUser.lastName}`.trim();
      }
    }

    const newOrder = new Order({
      products: enrichedProducts,
      orderChannel: resolvedChannel,
      subtotal: itemsSubtotal,
      deliveryFee,
      discountCode: appliedDiscountCode,
      discountAmount,
      giftCardCode: appliedGiftCardCode,
      giftCardAmount,
      amount: totalAmount,
      currency: resolvedCurrency,
      paidAmount: isFullyPaidByGiftCard ? giftCardAmount : 0,
      customerName: resolvedName,
      phone: phone || "",
      whatsappNumber: whatsappNumber || phone || "",
      address: address || "",
      city: city || "",
      state: state || "",
      country: resolvedCountry,
      postalCode: postalCode || "",
      additionalInfo: additionalInfo || "",
      user: userId,
      email: resolvedEmail,
      transactionRef: txRef,
      paystackReference:
        resolvedPaymentMethod === "paystack" ||
        resolvedPaymentMethod === "gift_card_and_paystack"
          ? txRef
          : "",
      paymentMethod: resolvedPaymentMethod,
      paymentStatus: isFullyPaidByGiftCard ? "completed" : "pending",
      status: isFullyPaidByGiftCard ? "Payment Confirmed" : "Processing",
    });

    await newOrder.save({ session });

    await new Activity({
      user: userId,
      action: "ORDER_CREATED",
      details: `Placed a new ${resolvedChannel} order: #${newOrder._id
        .toString()
        .slice(-8)
        .toUpperCase()}`,
      ipAddress: req.ip,
    }).save({ session });

    await session.commitTransaction();
    session.endSession();

    let paymentResponse;
    const whatsappOrderUrl = buildWhatsAppOrderUrl(newOrder);

    if (isFullyPaidByGiftCard) {
      paymentResponse = {
        provider: "gift_card",
        status: "COMPLETED",
        amount: giftCardAmount,
        currency: resolvedCurrency,
        remainingGiftCardBalance: redeemedGiftCard?.balance ?? 0,
      };
    } else if (resolvedPaymentMethod === "whatsapp") {
      paymentResponse = {
        provider: "whatsapp",
        status: "WHATSAPP_REDIRECT",
        whatsappOrderUrl,
        amount: totalAmount,
        currency: resolvedCurrency,
      };
    } else {
      paymentResponse = await initializePaystackTransaction({
        email: newOrder.email,
        amount: totalAmount,
        currency: resolvedCurrency,
        reference: txRef,
        callbackUrl,
        metadata: {
          orderId: newOrder._id.toString(),
          userId: userId.toString(),
        },
      });

      newOrder.paystackAccessCode = paymentResponse.accessCode || "";
      newOrder.paystackAuthorizationUrl =
        paymentResponse.authorizationUrl || "";
      await newOrder.save();
    }

    // Notify Customer
    const customerNotification = new Notification({
      user: userId,
      title: "Order Placed Successfully",
      description: `Your order #${newOrder._id
        .toString()
        .slice(-8)
        .toUpperCase()} has been received.`,
      type: "order",
      onClick: `/orders/${newOrder._id}`,
    });
    await customerNotification.save();
    if (req.io) {
      req.io
        .to(userId.toString())
        .emit("new-notification", customerNotification);
    }

    // Notify All Admins
    const admins = await User.find({ role: "admin" });
    const orderDisplayTotal = Number(totalAmount || 0) + Number(giftCardAmount || 0);
    for (const admin of admins) {
      const adminNotification = new Notification({
        user: admin._id,
        title: "New Order Alert!",
        description: `A new ${resolvedChannel} order of ${resolvedCurrency} ${orderDisplayTotal.toLocaleString()} was placed by ${newOrder.email}`,
        type: "order",
        onClick: "/orders",
      });
      await adminNotification.save();
      if (req.io) {
        req.io
          .to(admin._id.toString())
          .emit("new-notification", adminNotification);
      }
      for (const lowProd of lowStockProducts) {
        const stockNotif = new Notification({
          user: admin._id,
          title:
            lowProd.quantity === 0
              ? "Out of Stock Alert"
              : "Low Stock Alert (< 5 left)",
          description:
            lowProd.quantity === 0
              ? `${lowProd.productName} is now out of stock (0 remaining).`
              : `${lowProd.productName} is running low with only ${lowProd.quantity} left in stock.`,
          type: "stock",
          onClick: `/products/${lowProd._id}`,
        });
        await stockNotif.save();
        if (req.io) {
          req.io.to(admin._id.toString()).emit("new-notification", stockNotif);
        }
      }
    }

    await emailServices.sendOrderConfirmation(newOrder.email, newOrder);
    await emailServices.sendAdminOrderNotification(newOrder);

    res.status(201).json({
      success: true,
      message: "Order created successfully",
      data: {
        order: newOrder,
        payment: paymentResponse,
        whatsappOrderUrl,
      },
    });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    res.status(500).json({ success: false, message: error.message });
  }
});

// User: Get My Orders
router.get("/get-user-orders", authMiddleware, async (req, res) => {
  try {
    const userOrders = await Order.find({ user: req.user.userId })
      .populate("user", "firstName lastName email")
      .sort({ createdAt: -1 });

    res.json({ success: true, data: userOrders });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Public: Track Order by Order ID (full ObjectId, 8-char short ID, or transactionRef)
router.get("/track/:id", async (req, res) => {
  try {
    const rawId = String(req.params.id || "").trim();
    const cleaned = rawId.replace(/^#/, "");
    if (!cleaned) {
      return res
        .status(400)
        .json({ success: false, message: "Order ID is required" });
    }

    let order = null;
    if (mongoose.Types.ObjectId.isValid(cleaned) && cleaned.length === 24) {
      order = await Order.findById(cleaned);
    }

    if (!order) {
      order = await Order.findOne({
        $or: [{ transactionRef: cleaned }, { paystackReference: cleaned }],
      });
    }

    if (!order && /^[a-fA-F0-9]{6,12}$/.test(cleaned)) {
      const recent = await Order.find().sort({ createdAt: -1 }).limit(200);
      order = recent.find((o) =>
        o._id.toString().toUpperCase().endsWith(cleaned.toUpperCase())
      );
    }

    if (!order) {
      return res
        .status(404)
        .json({ success: false, message: "Order not found" });
    }

    res.json({
      success: true,
      data: {
        _id: order._id,
        shortId: `#${order._id.toString().slice(-8).toUpperCase()}`,
        status: order.status,
        paymentStatus: order.paymentStatus,
        orderChannel: order.orderChannel,
        trackingNumber: order.trackingNumber || "",
        currency: order.currency,
        amount: order.amount,
        state: order.state || "",
        country: order.country || "",
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
        products: (order.products || []).map((p) => ({
          productName: p.productName,
          quantity: p.quantity,
          color: p.color || "",
          size: p.size || "",
          attachments: p.attachments || [],
        })),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// User: Get Single Order by ID (Owner or Admin)
router.get("/get-order/:id", authMiddleware, async (req, res) => {
  try {
    const order = await Order.findById(req.params.id).populate(
      "user",
      "firstName lastName email phoneNumber"
    );

    if (!order) {
      return res
        .status(404)
        .json({ success: false, message: "Order not found" });
    }

    if (
      order.user._id.toString() !== req.user.userId &&
      req.user.role !== "admin"
    ) {
      return res.status(403).json({ success: false, message: "Access denied" });
    }

    res.json({ success: true, data: order });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Public: Get Available Order Statuses
router.get("/status", (req, res) => {
  res.json({
    success: true,
    data: [
      "Processing",
      "Payment Confirmed",
      "Handcrafting",
      "On the way",
      "Delivered",
      "Cancelled",
    ],
  });
});

// Admin: Get All Orders
router.get(
  "/admin/all-orders",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const orders = await Order.find()
        .populate("user", "firstName lastName email phoneNumber")
        .sort({ createdAt: -1 });

      res.json({ success: true, data: orders });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

// Admin: Update Order Status (including Cancel & Refund handling)
router.put(
  "/admin/update-order-status/:id",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const { status, paymentStatus, trackingNumber, refund, cancelReason } = req.body;
      const order = await Order.findById(req.params.id);

      if (!order) {
        return res
          .status(404)
          .json({ success: false, message: "Order not found" });
      }

      const previousStatus = order.status;
      const previousPaymentStatus = order.paymentStatus;

      if (status) order.status = status;
      if (paymentStatus) order.paymentStatus = paymentStatus;
      if (trackingNumber !== undefined) order.trackingNumber = trackingNumber;

      const isTransitioningToCancelled =
        previousStatus !== "Cancelled" && order.status === "Cancelled";

      if (isTransitioningToCancelled) {
        if (!cancelReason || !String(cancelReason).trim()) {
          return res.status(400).json({
            success: false,
            message: "Cancellation reason is required",
          });
        }

        // Restore product inventory & sold counters
        for (const item of order.products || []) {
          if (!item._id) continue;
          const prod = await Product.findById(item._id);
          if (prod) {
            const qty = Math.max(0, Number(item.quantity || 1));
            prod.quantity = Number(prod.quantity || 0) + qty;
            prod.sold = Math.max(0, Number(prod.sold || 0) - qty);
            await prod.save();
          }
        }

        // Restore any redeemed gift card balance
        if (order.giftCardCode && Number(order.giftCardAmount || 0) > 0) {
          const card = await GiftCard.findOne({ code: order.giftCardCode });
          if (card) {
            card.balance = Number(card.balance || 0) + Number(order.giftCardAmount);
            if (card.status === "redeemed" || card.status === "expired") {
              card.status = "active";
            }
            await card.save();
          }
        }

        // Handle refund transition when paid or explicitly requested; otherwise mark unpaid pending orders as failed
        if (previousPaymentStatus === "completed" || refund === true) {
          order.paymentStatus = "refunded";
          if (
            process.env.PAYSTACK_SECRET_KEY &&
            order.paystackReference &&
            !order.paystackReference.startsWith("DUMMY_")
          ) {
            try {
              const refundResponse = await fetch("https://api.paystack.co/refund", {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  transaction: order.paystackReference,
                  merchant_note: String(cancelReason).trim(),
                }),
              });
              if (!refundResponse.ok) {
                const refundErr = await refundResponse.json().catch(() => ({}));
                console.warn(
                  "[Order Refund] Paystack refund API returned non-2xx:",
                  refundErr.message || refundResponse.status
                );
              }
            } catch (paystackErr) {
              console.warn(
                "[Order Refund] Paystack refund call skipped/failed:",
                paystackErr.message
              );
            }
          }
        } else if (previousPaymentStatus === "pending") {
          order.paymentStatus = "failed";
        }

        await Activity.create({
          user: req.user.userId,
          action:
            order.paymentStatus === "refunded"
              ? "ORDER_REFUNDED"
              : "ORDER_CANCELLED",
          details: `Order #${order._id.toString().slice(-8).toUpperCase()} cancelled${
            order.paymentStatus === "refunded" ? " & refunded" : ""
          } (${String(cancelReason).trim()})`,
        });
      }

      order.updated = new Date();
      await order.save();

      const shortCode = order._id.toString().slice(-8).toUpperCase();
      const notifTitle =
        order.status === "Cancelled"
          ? order.paymentStatus === "refunded"
            ? "Order Cancelled & Refunded"
            : "Order Cancelled"
          : "Order Status Updated";

      const notification = new Notification({
        user: order.user,
        title: notifTitle,
        description:
          order.status === "Cancelled"
            ? `Order #${shortCode} was cancelled${
                order.paymentStatus === "refunded"
                  ? " and your payment has been marked for refund"
                  : ""
              }.`
            : `Order #${shortCode} is now "${order.status}".`,
        type: "order",
        onClick: `/orders/${order._id}`,
      });
      await notification.save();
      if (req.io) {
        req.io.to(order.user.toString()).emit("new-notification", notification);
      }

      await emailServices.sendOrderStatusUpdate(
        order.email,
        order.status,
        order._id,
        order.trackingNumber
      );

      res.json({
        success: true,
        message:
          order.status === "Cancelled" && order.paymentStatus === "refunded"
            ? "Order cancelled & refunded successfully"
            : "Order updated successfully",
        data: order,
      });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

module.exports = router;
