// tests/integration/faqsAndDeliveryFees.test.js
const request = require("supertest");
const createApp = require("../../app");
const { connectTestDB, clearTestDB, closeTestDB } = require("../helpers/db");
const { createMockIo, createAdminWithToken } = require("../helpers/testFixtures");

describe("FAQs & Delivery Fees Routes", () => {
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

  it("manages FAQs and calculates delivery fees", async () => {
    const { token: adminToken } = await createAdminWithToken();

    const faqRes = await request(app)
      .post("/api/faqs/admin/create")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        question: "Do you ship outside Nigeria?",
        answer: "Yes, we ship worldwide via DHL.",
        category: "Shipping & Delivery",
        order: 1,
      });
    expect(faqRes.status).toBe(201);

    const publicFaqs = await request(app).get("/api/faqs");
    expect(publicFaqs.status).toBe(200);
    expect(publicFaqs.body.data).toHaveLength(1);

    const zoneRes = await request(app)
      .post("/api/delivery-fees/admin/create")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        country: "Nigeria",
        states: [
          { state: "Abuja FCT", fee: 6500, estimatedDays: "2-4 business days" },
        ],
      });
    expect(zoneRes.status).toBe(201);

    const calcRes = await request(app).get(
      "/api/delivery-fees/calculate?country=Nigeria&state=Abuja%20FCT"
    );
    expect(calcRes.status).toBe(200);
    expect(calcRes.body.data.fee).toBe(6500);
    expect(calcRes.body.data.found).toBe(true);
  });
});

