// tests/integration/giftCardsAndTracking.test.js
const request = require("supertest");
const createApp = require("../../app");
const Order = require("../../models/orderModel");
const { connectTestDB, clearTestDB, closeTestDB } = require("../helpers/db");
const {
  createMockIo,
  createUserWithToken,
  createAdminWithToken,
} = require("../helpers/testFixtures");

describe("Gift Cards & Public Order Tracking Routes", () => {
  let app;

  beforeAll(async () => {
    await connectTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
    app = createApp(createMockIo());
  });

  afterAll(async () => {
    await closeTestDB();
  });

  it("tracks an order publicly by full Order ID or short ID without exposing PII", async () => {
    const { user } = await createUserWithToken();
    const order = await Order.create({
      products: [
        {
          productName: "Aso-Oke Royale Bag",
          productType: "bags",
          price: 85000,
          quantity: 1,
        },
      ],
      amount: 85000,
      currency: "NGN",
      email: "private@example.com",
      phone: "08011112222",
      address: "Private Street 12",
      state: "Lagos",
      country: "Nigeria",
      status: "Handcrafting",
      trackingNumber: "DHL-FH-101",
      user: user._id,
    });

    const fullRes = await request(app).get(`/api/order/track/${order._id}`);
    expect(fullRes.status).toBe(200);
    expect(fullRes.body.data.status).toBe("Handcrafting");
    expect(fullRes.body.data.trackingNumber).toBe("DHL-FH-101");
    expect(fullRes.body.data.email).toBeUndefined();
    expect(fullRes.body.data.address).toBeUndefined();

    const shortHex = order._id.toString().slice(-8);
    const shortRes = await request(app).get(`/api/order/track/${shortHex}`);
    expect(shortRes.status).toBe(200);

    const notFoundRes = await request(app).get("/api/order/track/000000000000000000000000");
    expect(notFoundRes.status).toBe(404);
  });

  it("creates unique collections, dynamic gift card tiers, purchases, activates via Paystack, and validates a gift card", async () => {
    const { token: adminToken } = await createAdminWithToken();
    await createUserWithToken({
      email: "tolu@example.com",
      firstName: "Tolu",
      lastName: "Adeyemi",
    });

    const colRes = await request(app)
      .post("/api/collections/admin/create")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Heritage Aso-Oke" });
    expect(colRes.status).toBe(201);
    const dupColRes = await request(app)
      .post("/api/collections/admin/create")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Heritage Aso-Oke" });
    expect(dupColRes.status).toBe(409);

    const tierRes = await request(app)
      .post("/api/gift-cards/admin/tiers")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ amount: 50000, label: "Gold Tier" });
    expect(tierRes.status).toBe(201);

    const purchaseRes = await request(app).post("/api/gift-cards/purchase").send({
      amount: 50000,
      cardType: "digital",
      recipientName: "Tolu",
      recipientEmail: "tolu@example.com",
      senderName: "Danny",
      senderEmail: "danny@example.com",
      message: "Happy Birthday!",
      paymentMethod: "paystack",
    });

    expect(purchaseRes.status).toBe(201);
    const card = purchaseRes.body.data.giftCard;
    expect(card.code).toMatch(/^FH-GIFT-/);
    expect(purchaseRes.body.data.payment.authorizationUrl).toContain("reference=");

    const verifyRes = await request(app).post(
      `/api/gift-cards/verify/${card.paystackReference}`
    );
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.status).toBe("active");

    const validateRes = await request(app)
      .post("/api/gift-cards/validate")
      .send({ code: card.code });
    expect(validateRes.status).toBe(200);
    expect(validateRes.body.data.balance).toBe(50000);
  });
});

