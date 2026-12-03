// tests/integration/newsletterAndInquiries.test.js
const request = require("supertest");
const createApp = require("../../app");
const { connectTestDB, clearTestDB, closeTestDB } = require("../helpers/db");
const { createMockIo, createAdminWithToken } = require("../helpers/testFixtures");

describe("Newsletter & Inquiries Routes", () => {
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

  it("handles newsletter subscribe & unsubscribe", async () => {
    const subRes = await request(app).post("/api/newsletter/subscribe").send({
      email: "vip@fashionhubsession.com",
      name: "Omodunni",
      source: "footer",
    });
    expect(subRes.status).toBe(201);
    const token = subRes.body.data.unsubscribeToken;

    const unsubRes = await request(app)
      .post("/api/newsletter/unsubscribe")
      .send({ token });
    expect(unsubRes.status).toBe(200);
  });

  it("submits custom order inquiry and allows admin update & delete", async () => {
    const { token: adminToken } = await createAdminWithToken();

    const submitRes = await request(app).post("/api/inquiries/submit").send({
      fullName: "Chidinma Okafor",
      email: "chidinma@example.com",
      phone: "08030001111",
      inquiryType: "custom_order",
      subject: "Bespoke Aso-Oke Bridal Purse",
      message: "I need a champagne gold Aso-oke purse for my wedding.",
    });
    expect(submitRes.status).toBe(201);
    const inquiryId = submitRes.body.data._id;

    const listRes = await request(app)
      .get("/api/inquiries/admin/all")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);

    const updateRes = await request(app)
      .put(`/api/inquiries/admin/update/${inquiryId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "contacted", adminNotes: "Sent fabric swatches via WhatsApp" });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.status).toBe("contacted");
  });
});

