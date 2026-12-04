// routes/productsRoute.js
const express = require("express");
const router = express.Router();
const mongoose = require("mongoose");
const multer = require("multer");
const Product = require("../models/productModel");
const Notification = require("../models/notificationsModel");
const User = require("../models/userModel");
const authMiddleware = require("../middlewares/authMiddleware");
const adminMiddleware = require("../middlewares/adminMiddleware");
const cloudinary = require("../config/cloudinaryConfig");
const { optimizeImageBuffer } = require("../helpers/imageOptimizer");

require("../models/categoryModel");
require("../models/discountModel");

const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
});

const uploadToCloudinary = async (file, folder) => {
  const optimizedBuffer = await optimizeImageBuffer(file.buffer);
  return new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream({ resource_type: "auto", folder }, (error, result) => {
        if (error) reject(error);
        else resolve(result);
      })
      .end(optimizedBuffer);
  });
};

const parseArrayField = (value) => {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // Fallback to comma-separated string
    }
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
};

const toSlug = (value = "") =>
  String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

const notifyAdminsLowStock = async ({ product, req }) => {
  if (!product || Number(product.quantity) >= 5) return;
  const admins = await User.find({ role: "admin" }).select("_id");
  for (const admin of admins) {
    const notif = new Notification({
      user: admin._id,
      title:
        product.quantity === 0
          ? "Out of Stock Alert"
          : "Low Stock Alert (< 5 left)",
      description:
        product.quantity === 0
          ? `${product.productName} is now out of stock (0 remaining).`
          : `${product.productName} is running low with only ${product.quantity} left in stock.`,
      type: "stock",
      onClick: `/products/${product._id}`,
    });
    await notif.save();
    if (req?.io) {
      req.io.to(admin._id.toString()).emit("new-notification", notif);
    }
  }
};

// Admin: Create Product
router.post(
  "/create/product",
  authMiddleware,
  adminMiddleware,
  upload.fields([{ name: "attachments", maxCount: 10 }]),
  async (req, res) => {
    try {
      const {
        productName,
        slug,
        sku,
        productType,
        collectionName,
        collectionRef,
        availabilityStatus,
        material,
        description,
        careInstructions,
        dimensions,
        price,
        compareAtPrice,
        categories,
        subcategoryId,
        discounts,
        quantity,
        colors,
        color,
        sizes,
        size,
        shipping,
        isHandcrafted,
        isNewArrival,
        isBestseller,
        isFeatured,
        isActive,
        attachments: bodyAttachments,
      } = req.body;

      const attachmentFiles = req.files?.attachments || [];
      const uploadedUrls = await Promise.all(
        attachmentFiles.map(async (file) => {
          const resUpload = await uploadToCloudinary(
            file,
            "fashion-hubsession/product-attachments"
          );
          return resUpload.secure_url;
        })
      );

      const fallbackUrls = parseArrayField(bodyAttachments);
      const attachmentUrls =
        uploadedUrls.length > 0 ? uploadedUrls : fallbackUrls;

      const categoryIds = parseArrayField(categories).map(
        (id) => new mongoose.Types.ObjectId(id)
      );
      const processedSubcategoryId = subcategoryId
        ? new mongoose.Types.ObjectId(subcategoryId)
        : null;

      const newProduct = new Product({
        productName,
        slug: slug || toSlug(productName),
        sku: sku || "",
        productType: productType || "bags",
        collectionName: collectionName || "",
        collectionRef: collectionRef || undefined,
        availabilityStatus:
          availabilityStatus === "pre_order" ? "pre_order" : "in_store",
        material: material || "",
        description,
        careInstructions: careInstructions || "",
        dimensions: dimensions || "",
        price: Number(price),
        compareAtPrice:
          compareAtPrice !== undefined &&
          compareAtPrice !== "" &&
          compareAtPrice !== null
            ? Number(compareAtPrice)
            : null,
        categories: categoryIds,
        subcategoryId: processedSubcategoryId,
        discounts: discounts || undefined,
        quantity: Number(quantity || 0),
        color: parseArrayField(colors !== undefined ? colors : color),
        size: parseArrayField(sizes !== undefined ? sizes : size),
        shipping:
          shipping !== undefined
            ? shipping === "true" || shipping === true
            : true,
        isHandcrafted:
          isHandcrafted !== undefined
            ? isHandcrafted === "true" || isHandcrafted === true
            : true,
        isNewArrival: isNewArrival === "true" || isNewArrival === true,
        isBestseller: isBestseller === "true" || isBestseller === true,
        attachments: attachmentUrls,
        isFeatured: isFeatured === "true" || isFeatured === true,
        isActive:
          isActive !== undefined
            ? isActive === "true" || isActive === true
            : true,
      });

      await newProduct.save();
      await notifyAdminsLowStock({ product: newProduct, req });

      res.status(201).json({
        success: true,
        message: "Product created successfully",
        data: newProduct,
      });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

// Admin: Update Product
router.put(
  "/update/product/:id",
  authMiddleware,
  adminMiddleware,
  upload.fields([{ name: "attachments", maxCount: 10 }]),
  async (req, res) => {
    try {
      const existingProduct = await Product.findById(req.params.id);
      if (!existingProduct) {
        return res
          .status(404)
          .json({ success: false, message: "Product not found" });
      }

      const {
        productName,
        slug,
        sku,
        productType,
        collectionName,
        collectionRef,
        availabilityStatus,
        material,
        description,
        careInstructions,
        dimensions,
        price,
        compareAtPrice,
        categories,
        subcategoryId,
        discounts,
        quantity,
        colors,
        color,
        sizes,
        size,
        shipping,
        existingAttachments,
        isHandcrafted,
        isNewArrival,
        isBestseller,
        isFeatured,
        isActive,
      } = req.body;

      const attachmentFiles = req.files?.attachments || [];
      const newAttachmentUrls = await Promise.all(
        attachmentFiles.map(async (file) => {
          const resUpload = await uploadToCloudinary(
            file,
            "fashion-hubsession/product-attachments"
          );
          return resUpload.secure_url;
        })
      );

      const retainedAttachments = existingAttachments
        ? parseArrayField(existingAttachments)
        : existingProduct.attachments;

      const updateFields = {
        attachments: [...retainedAttachments, ...newAttachmentUrls],
      };

      if (productName !== undefined) updateFields.productName = productName;
      if (slug !== undefined) updateFields.slug = slug;
      if (sku !== undefined) updateFields.sku = sku;
      if (productType !== undefined) updateFields.productType = productType;
      if (collectionName !== undefined)
        updateFields.collectionName = collectionName;
      if (collectionRef !== undefined)
        updateFields.collectionRef = collectionRef || null;
      if (availabilityStatus !== undefined) {
        updateFields.availabilityStatus =
          availabilityStatus === "pre_order" ? "pre_order" : "in_store";
      }
      if (material !== undefined) updateFields.material = material;
      if (description !== undefined) updateFields.description = description;
      if (careInstructions !== undefined)
        updateFields.careInstructions = careInstructions;
      if (dimensions !== undefined) updateFields.dimensions = dimensions;
      if (price !== undefined) updateFields.price = Number(price);
      if (compareAtPrice !== undefined) {
        updateFields.compareAtPrice =
          compareAtPrice === "" || compareAtPrice === null
            ? null
            : Number(compareAtPrice);
      }
      if (quantity !== undefined) updateFields.quantity = Number(quantity);

      const resolvedColors = colors !== undefined ? colors : color;
      if (resolvedColors !== undefined) {
        updateFields.color = parseArrayField(resolvedColors);
      }
      const resolvedSizes = sizes !== undefined ? sizes : size;
      if (resolvedSizes !== undefined) {
        updateFields.size = parseArrayField(resolvedSizes);
      }
      if (shipping !== undefined) {
        updateFields.shipping = shipping === "true" || shipping === true;
      }
      if (categories !== undefined) {
        updateFields.categories = parseArrayField(categories).map(
          (id) => new mongoose.Types.ObjectId(id)
        );
      }
      if (subcategoryId !== undefined) {
        updateFields.subcategoryId = subcategoryId
          ? new mongoose.Types.ObjectId(subcategoryId)
          : null;
      }
      if (discounts !== undefined) {
        updateFields.discounts = discounts || null;
      }
      if (isHandcrafted !== undefined) {
        updateFields.isHandcrafted =
          isHandcrafted === "true" || isHandcrafted === true;
      }
      if (isNewArrival !== undefined) {
        updateFields.isNewArrival =
          isNewArrival === "true" || isNewArrival === true;
      }
      if (isBestseller !== undefined) {
        updateFields.isBestseller =
          isBestseller === "true" || isBestseller === true;
      }
      if (isFeatured !== undefined) {
        updateFields.isFeatured = isFeatured === "true" || isFeatured === true;
      }
      if (isActive !== undefined) {
        updateFields.isActive = isActive === "true" || isActive === true;
      }

      const updatedProduct = await Product.findByIdAndUpdate(
        req.params.id,
        updateFields,
        { new: true }
      );
      if (quantity !== undefined) {
        await notifyAdminsLowStock({ product: updatedProduct, req });
      }

      res.json({
        success: true,
        message: "Product updated successfully",
        data: updatedProduct,
      });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

// Admin: Delete Product
router.delete(
  "/delete/product/:id",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const deleted = await Product.findByIdAndDelete(req.params.id);
      if (!deleted) {
        return res
          .status(404)
          .json({ success: false, message: "Product not found" });
      }
      res.json({ success: true, message: "Product deleted successfully" });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

// Admin: Get All Products
router.get(
  "/admin/all-products",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const { productType } = req.query;
      const filter = productType ? { productType } : {};
      const products = await Product.find(filter)
        .populate("categories")
        .populate("discounts")
        .sort({ createdAt: -1 });

      res.json({ success: true, data: products });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

// Public: Get Dynamic Store Filter Options
router.get("/filter-options", async (req, res) => {
  try {
    const { productType } = req.query;
    const matchStage = { isActive: true };
    if (productType && productType !== "all") {
      matchStage.productType = productType;
    }

    const activeProducts = await Product.find(matchStage).select(
      "price color size material collectionName productType"
    );

    const prices = activeProducts.map((item) => Number(item.price || 0));
    const minPrice = prices.length ? Math.floor(Math.min(...prices)) : 0;
    const maxPrice = prices.length ? Math.ceil(Math.max(...prices)) : 0;

    const colorSet = new Set();
    const sizeSet = new Set();
    const materialSet = new Set();
    const collectionSet = new Set();
    const typeSet = new Set();

    for (const item of activeProducts) {
      if (item.productType) typeSet.add(item.productType);
      if (item.material) materialSet.add(item.material.trim());
      if (item.collectionName) collectionSet.add(item.collectionName.trim());
      if (Array.isArray(item.color)) {
        item.color.forEach((c) => c && colorSet.add(c.trim()));
      }
      if (Array.isArray(item.size)) {
        item.size.forEach((s) => s && sizeSet.add(s.trim()));
      }
    }

    res.json({
      success: true,
      data: {
        minPrice,
        maxPrice,
        colors: Array.from(colorSet).sort(),
        sizes: Array.from(sizeSet),
        materials: Array.from(materialSet).sort(),
        collections: Array.from(collectionSet).sort(),
        productTypes: Array.from(typeSet).sort(),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Public: Get All Active Products (with dynamic filtering & sorting)
router.get("/get-all-products", async (req, res) => {
  try {
    const {
      productType,
      category,
      material,
      collectionName,
      featured,
      newArrival,
      bestseller,
      search,
      minPrice,
      maxPrice,
      color,
      size,
      sort,
    } = req.query;

    const filter = { isActive: true };

    if (productType && productType !== "all") filter.productType = productType;
    if (category) filter.categories = category;
    if (material) {
      filter.material = { $regex: `^${material.trim()}$`, $options: "i" };
    }
    if (collectionName) {
      filter.collectionName = {
        $regex: `^${collectionName.trim()}$`,
        $options: "i",
      };
    }
    if (featured === "true") filter.isFeatured = true;
    if (newArrival === "true") filter.isNewArrival = true;
    if (bestseller === "true") filter.isBestseller = true;

    if (minPrice !== undefined || maxPrice !== undefined) {
      filter.price = {};
      if (minPrice !== undefined && minPrice !== "") {
        filter.price.$gte = Number(minPrice);
      }
      if (maxPrice !== undefined && maxPrice !== "") {
        filter.price.$lte = Number(maxPrice);
      }
      if (Object.keys(filter.price).length === 0) {
        delete filter.price;
      }
    }

    if (color) {
      const colors = String(color)
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean);
      if (colors.length > 0) {
        filter.color = {
          $in: colors.map((c) => new RegExp("^" + c + "$", "i")),
        };
      }
    }

    if (size) {
      const sizes = String(size)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (sizes.length > 0) {
        filter.size = {
          $in: sizes.map((s) => new RegExp("^" + s + "$", "i")),
        };
      }
    }

    if (search) {
      filter.$or = [
        { productName: { $regex: search, $options: "i" } },
        { description: { $regex: search, $options: "i" } },
        { material: { $regex: search, $options: "i" } },
        { collectionName: { $regex: search, $options: "i" } },
      ];
    }

    const sortMap = {
      newest: { createdAt: -1 },
      popular: { sold: -1, createdAt: -1 },
      "price-asc": { price: 1 },
      "price-desc": { price: -1 },
      "name-asc": { productName: 1 },
    };
    const sortQuery = sortMap[sort] || { createdAt: -1 };

    const products = await Product.find(filter)
      .populate("categories")
      .populate("discounts")
      .sort(sortQuery);

    res.json({ success: true, data: products });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Public: Get Single Product by Slug
router.get("/get-product-by-slug/:slug", async (req, res) => {
  try {
    const product = await Product.findOne({ slug: req.params.slug })
      .populate("categories")
      .populate("discounts");

    if (!product) {
      return res
        .status(404)
        .json({ success: false, message: "Product not found" });
    }

    res.json({ success: true, data: product });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Public: Get Single Product by ID
router.get("/get-product/:id", async (req, res) => {
  try {
    const product = await Product.findById(req.params.id)
      .populate("categories")
      .populate("discounts");

    if (!product) {
      return res
        .status(404)
        .json({ success: false, message: "Product not found" });
    }

    res.json({ success: true, data: product });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
