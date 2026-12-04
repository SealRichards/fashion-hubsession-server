// app.js
const express = require("express");
const cors = require("cors");
const multer = require("multer");

const createApp = (io = null) => {
  const app = express();

  app.use((req, res, next) => {
    req.io = io;
    next();
  });

  app.use(cors());
  app.use(
    express.json({
      limit: "50mb",
      verify: (req, res, buf) => {
        req.rawBody = buf;
      },
    })
  );
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  const storage = multer.memoryStorage();
  const upload = multer({
    storage,
    limits: { fileSize: 50 * 1024 * 1024 },
  });

  // Routes
  const usersRoute = require("./routes/usersRoute")(upload);
  const profileRoute = require("./routes/profileRoute")(upload);
  const notificationsRoute = require("./routes/notificationsRoute");
  const categoryRoute = require("./routes/categoryRoute");
  const discountRoute = require("./routes/discountRoute");
  const productsRoute = require("./routes/productsRoute");
  const wishlistRoute = require("./routes/wishlistRoute");
  const orderRoute = require("./routes/orderRoute");
  const paymentsRoute = require("./routes/paymentsRoute");
  const deliveryFeeRoute = require("./routes/deliveryFeeRoute");
  const newsletterRoute = require("./routes/newsletterRoute");
  const activityRoute = require("./routes/activityRoute");
  const inquiriesRoute = require("./routes/inquiriesRoute");
  const faqsRoute = require("./routes/faqsRoute");
  const giftCardsRoute = require("./routes/giftCardsRoute");
  const blogsRoute = require("./routes/blogsRoute")(upload);
  const collectionsRoute = require("./routes/collectionsRoute");
  const productTypesRoute = require("./routes/productTypesRoute");

  app.get("/", (req, res) => {
    res.json({
      success: true,
      message: "Fashion Hubsession Server API is running",
    });
  });

  app.use("/api/users", usersRoute);
  app.use("/api/profile", profileRoute);
  app.use("/api/notifications", notificationsRoute);
  app.use("/api/products", productsRoute);
  app.use("/api/categories", categoryRoute);
  app.use("/api/discounts", discountRoute);
  app.use("/api/wishlists", wishlistRoute);
  app.use("/api/order", orderRoute);
  app.use("/api/payment", paymentsRoute.router);
  app.use("/api/delivery-fees", deliveryFeeRoute);
  app.use("/api/newsletter", newsletterRoute);
  app.use("/api/activity", activityRoute);
  app.use("/api/inquiries", inquiriesRoute);
  app.use("/api/faqs", faqsRoute);
  app.use("/api/gift-cards", giftCardsRoute);
  app.use("/api/blogs", blogsRoute);
  app.use("/api/collections", collectionsRoute);
  app.use("/api/product-types", productTypesRoute);

  return app;
};

module.exports = createApp;
