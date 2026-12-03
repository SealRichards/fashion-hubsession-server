// tests/e2e/store-and-paystack-checkout.e2e.test.js
const crypto = require("crypto");
const request = require("supertest");
const createApp = require("../../app");
const { connectTestDB, clearTestDB, closeTestDB } = require("../helpers/db");
const {
  createMockIo,
  createUserWithToken,
  createAdminWithToken,
} = require("../helpers/testFixtures");

describe("E2E Journey: Storefront Catalog, Wishlist, Paystack Checkout, Fulfilment & Review", () => {
  let app;

  beforeAll(async () => {
    await connectTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
    process.env.PAYSTACK_SECRET_KEY = "sk_test_e2e_fashion_hubsession";
    app = createApp(createMockIo());
  });

  afterAll(async () => {
    delete process.env.PAYSTACK_SECRET_KEY;
    await closeTestDB();
  });

  it("runs full store & Paystack order fulfilment journey", async () => {
    const { token: adminToken } = await createAdminWithToken();
    const { token: userToken } = await createUserWithToken();

    // 1. Admin creates category, delivery zone, discount, and product
    const catRes = await request(app)
      .post("/api/categories/create")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        categoryName: "Handcrafted Bags",
        categoryType: "bags",
        subcategories: [{ subcategoryName: "Aso-Oke Bags" }],
      });
    const categoryId = catRes.body.data._id;

    await request(app)
      .post("/api/delivery-fees/admin/create")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        country: "nigeria",
        states: [{ state: "lagos", fee: 4000, estimatedDays: "1-2 business days" }],
      });

    await request(app)
      .post("/api/discounts/create")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        discountCode: "VIP15",
        discountPercentage: 15,
        expiryDate: new Date(Date.now() + 86400000),
        isActive: true,
      });

    const prodRes = await request(app)
      .post("/api/products/create/product")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        productName: "Ibadan Aso-Oke Structured Bag",
        productType: "bags",
        collectionName: "Aso-Oke Heritage",
        material: "Aso-oke",
        description: "Handwoven Aso-oke and supple calfskin handbag",
        price: 100000,
        quantity: 6,
        colors: ["Luxury Black", "Champagne Gold"],
        sizes: ["Medium"],
        categories: [categoryId],
        isFeatured: true,
        isNewArrival: true,
      });
    expect(prodRes.status).toBe(201);
    const product = prodRes.body.data;

    // 2. Customer browses by slug & wishlists
    const bySlug = await request(app).get(
      `/api/products/get-product-by-slug/${product.slug}`
    );
    expect(bySlug.status).toBe(200);

    const wishRes = await request(app)
      .post("/api/wishlists/toggle")
      .set("Authorization", `Bearer ${userToken}`)
      .send({ productId: product._id });
    expect(wishRes.status).toBe(200);
    expect(wishRes.body.data.products).toHaveLength(1);

    // 3. Customer validates discount and places Paystack order (mocking Paystack HTTP call)
    const valRes = await request(app)
      .post("/api/discounts/validate")
      .set("Authorization", `Bearer ${userToken}`)
      .send({ code: "VIP15" });
    expect(valRes.status).toBe(200);

    const originalFetch = global.fetch;
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        status: true,
        data: {
          reference: "fh_mock_ref",
          access_code: "ac_mock_123",
          authorization_url: "https://checkout.paystack.com/ac_mock_123",
        },
      }),
    });

    const orderRes = await request(app)
      .post("/api/order/create-order")
      .set("Authorization", `Bearer ${userToken}`)
      .send({
        products: [{ _id: product._id, quantity: 1, color: "Champagne Gold" }],
        state: "Lagos",
        country: "Nigeria",
        address: "22 Sanusi Fafunwa St, VI",
        phone: "08021175935",
        discountCode: "VIP15",
        paymentMethod: "paystack",
      });
    global.fetch = originalFetch;

    expect(orderRes.status).toBe(201);
    const createdOrder = orderRes.body.data.order;
    expect(createdOrder.amount).toBe(89000); // 100000 - 15000 + 4000
    expect(orderRes.body.data.payment.authorizationUrl).toBe(
      "https://checkout.paystack.com/ac_mock_123"
    );

    // 4. Paystack webhook confirms payment
    const webhookPayload = JSON.stringify({
      event: "charge.success",
      data: {
        id: 10101,
        reference: createdOrder.transactionRef,
        amount: 8900000,
        status: "success",
      },
    });
    const sig = crypto
      .createHmac("sha512", process.env.PAYSTACK_SECRET_KEY)
      .update(webhookPayload)
      .digest("hex");

    const webhookRes = await request(app)
      .post("/api/payment/webhook")
      .set("x-paystack-signature", sig)
      .set("Content-Type", "application/json")
      .send(webhookPayload);
    expect(webhookRes.status).toBe(200);

    // 5. Admin updates order status to Delivered with tracking number
    const shipRes = await request(app)
      .put(`/api/order/admin/update-order-status/${createdOrder._id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "Delivered", trackingNumber: "DHL-FH-998877" });
    expect(shipRes.status).toBe(200);
    expect(shipRes.body.data.status).toBe("Delivered");
    expect(shipRes.body.data.trackingNumber).toBe("DHL-FH-998877");

    // 6. Customer leaves a 5-star review
    const revRes = await request(app)
      .post("/api/users/add-review")
      .set("Authorization", `Bearer ${userToken}`)
      .send({
        productId: product._id,
        review: "Stunning Nigerian luxury craftsmanship!",
        rating: 5,
      });
    expect(revRes.status).toBe(201);
  });
});

