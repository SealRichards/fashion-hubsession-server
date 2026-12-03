// tests/integration/orderAndPaystack.test.js
const crypto = require("crypto");
const request = require("supertest");
const createApp = require("../../app");
const Product = require("../../models/productModel");
const DeliveryFee = require("../../models/deliveryFeeModel");
const Discount = require("../../models/discountModel");
const Order = require("../../models/orderModel");
const { connectTestDB, clearTestDB, closeTestDB } = require("../helpers/db");
const {
  createMockIo,
  createUserWithToken,
  createAdminWithToken,
} = require("../helpers/testFixtures");

describe("Orders & Paystack Payment Routes", () => {
  let app;

  beforeAll(async () => {
    await connectTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
    delete process.env.PAYSTACK_SECRET_KEY;
    delete process.env.PAYSTACK_PUBLIC_KEY;
    app = createApp(createMockIo());
  });

  afterAll(async () => {
    delete process.env.PAYSTACK_SECRET_KEY;
    delete process.env.PAYSTACK_PUBLIC_KEY;
    await closeTestDB();
  });

  it("creates an order with discount + Nigerian delivery fee and decrements stock", async () => {
    const { token } = await createUserWithToken();
    await createAdminWithToken();

    const product = await Product.create({
      productName: "Aso-Oke Heritage Handbag",
      productType: "bags",
      material: "Aso-oke",
      description: "Handcrafted Aso-oke bag",
      price: 100000,
      quantity: 5,
    });

    await DeliveryFee.create({
      country: "nigeria",
      states: [{ state: "lagos island", fee: 4500, estimatedDays: "1-2 days" }],
    });

    await Discount.create({
      discountCode: "FH10",
      discountPercentage: 10,
      expiryDate: new Date(Date.now() + 86400000),
      isActive: true,
    });

    const res = await request(app)
      .post("/api/order/create-order")
      .set("Authorization", `Bearer ${token}`)
      .send({
        products: [{ _id: product._id.toString(), quantity: 1, color: "Gold" }],
        state: "Lagos Island",
        country: "Nigeria",
        address: "10 Admiralty Way, Lekki",
        phone: "08021175935",
        discountCode: "FH10",
        paymentMethod: "paystack",
      });

    expect(res.status).toBe(201);
    expect(res.body.data.order.subtotal).toBe(100000);
    expect(res.body.data.order.discountAmount).toBe(10000);
    expect(res.body.data.order.deliveryFee).toBe(4500);
    expect(res.body.data.order.amount).toBe(94500);
    expect(res.body.data.order.currency).toBe("NGN");
    expect(res.body.data.payment.status).toBe("PENDING_CONFIGURATION");
    expect(res.body.data.whatsappOrderUrl).toContain("https://wa.me/2348021175935");

    const updatedProduct = await Product.findById(product._id);
    expect(updatedProduct.quantity).toBe(4);
    expect(updatedProduct.sold).toBe(1);
  });

  it("verifies Paystack webhook HMAC-SHA512 signature and marks order completed", async () => {
    process.env.PAYSTACK_SECRET_KEY = "sk_test_fashion_hubsession_secret";
    const { user } = await createUserWithToken();

    const order = await Order.create({
      products: [
        {
          productName: "Champagne Velvet Purse",
          productType: "purses",
          price: 50000,
          quantity: 1,
        },
      ],
      amount: 50000,
      currency: "NGN",
      email: user.email,
      user: user._id,
      transactionRef: "fh_ref_12345",
      paystackReference: "fh_ref_12345",
      paymentMethod: "paystack",
      paymentStatus: "pending",
    });

    const payload = {
      event: "charge.success",
      data: {
        id: 987654,
        reference: "fh_ref_12345",
        amount: 5000000,
        status: "success",
      },
    };
    const raw = JSON.stringify(payload);
    const sig = crypto
      .createHmac("sha512", process.env.PAYSTACK_SECRET_KEY)
      .update(raw)
      .digest("hex");

    const badWebhook = await request(app)
      .post("/api/payment/webhook")
      .set("x-paystack-signature", "invalid_sig")
      .send(payload);
    expect(badWebhook.status).toBe(401);

    const goodWebhook = await request(app)
      .post("/api/payment/webhook")
      .set("x-paystack-signature", sig)
      .set("Content-Type", "application/json")
      .send(raw);
    expect(goodWebhook.status).toBe(200);

    const confirmedOrder = await Order.findById(order._id);
    expect(confirmedOrder.paymentStatus).toBe("completed");
    expect(confirmedOrder.status).toBe("Payment Confirmed");
    expect(confirmedOrder.paidAmount).toBe(50000);
  });
});

