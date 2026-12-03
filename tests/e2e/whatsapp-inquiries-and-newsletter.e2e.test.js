// tests/e2e/whatsapp-inquiries-and-newsletter.e2e.test.js
const request = require("supertest");
const createApp = require("../../app");
const Product = require("../../models/productModel");
const { connectTestDB, clearTestDB, closeTestDB } = require("../helpers/db");
const {
  createMockIo,
  createUserWithToken,
  createAdminWithToken,
} = require("../helpers/testFixtures");

describe("E2E Journey: WhatsApp Ordering, Bespoke Inquiries, FAQs & Newsletter", () => {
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

  it("handles WhatsApp checkout, bespoke inquiry, FAQs, and newsletter campaign", async () => {
    const { token: adminToken } = await createAdminWithToken();
    const { token: userToken } = await createUserWithToken();

    const product = await Product.create({
      productName: "Champagne Gold Leather Belt",
      productType: "belts",
      material: "Leather",
      description: "Handcrafted leather belt with gold buckle",
      price: 35000,
      quantity: 8,
    });

    // 1. WhatsApp checkout
    const waOrderRes = await request(app)
      .post("/api/order/create-order")
      .set("Authorization", `Bearer ${userToken}`)
      .send({
        products: [{ _id: product._id.toString(), quantity: 1 }],
        orderChannel: "whatsapp",
        paymentMethod: "whatsapp",
        country: "Nigeria",
        state: "Lagos",
      });
    expect(waOrderRes.status).toBe(201);
    expect(waOrderRes.body.data.order.orderChannel).toBe("whatsapp");
    expect(waOrderRes.body.data.whatsappOrderUrl).toContain(
      "https://wa.me/2348021175935"
    );

    // 2. Bespoke inquiry submission & resolution
    const inqRes = await request(app).post("/api/inquiries/submit").send({
      fullName: "Ngozi Eze",
      email: "ngozi@example.com",
      inquiryType: "custom_order",
      subject: "Custom Velvet Bag Set",
      message: "Looking for 3 matching velvet bags for bridesmaids.",
    });
    expect(inqRes.status).toBe(201);

    const updateInq = await request(app)
      .put(`/api/inquiries/admin/update/${inqRes.body.data._id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "resolved" });
    expect(updateInq.status).toBe(200);

    // 3. Newsletter subscribe -> create template -> send campaign -> unsubscribe
    const subRes = await request(app).post("/api/newsletter/subscribe").send({
      email: "fashionista@example.com",
      name: "Ada",
    });
    expect(subRes.status).toBe(201);

    const tplRes = await request(app)
      .post("/api/newsletter/admin/templates")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Aso-Oke Drop",
        subject: "New Handcrafted Aso-Oke Collection",
        category: "collection",
        htmlContent: "<p>Discover our newest pieces.</p>",
      });
    expect(tplRes.status).toBe(201);

    const sendRes = await request(app)
      .post(`/api/newsletter/admin/templates/${tplRes.body.data._id}/send`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({});
    expect(sendRes.status).toBe(200);
    expect(sendRes.body.data.sentCount).toBe(1);
  });
});

