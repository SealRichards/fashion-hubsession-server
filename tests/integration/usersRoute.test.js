// tests/integration/usersRoute.test.js
const request = require("supertest");
const createApp = require("../../app");
const User = require("../../models/userModel");
const Product = require("../../models/productModel");
const { connectTestDB, clearTestDB, closeTestDB } = require("../helpers/db");
const {
  createMockIo,
  createUserWithToken,
  createAdminWithToken,
} = require("../helpers/testFixtures");

describe("Users & Auth Routes", () => {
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

  it("registers a user, verifies OTP, and logs in", async () => {
    const regRes = await request(app).post("/api/users/register").send({
      firstName: "Amina",
      lastName: "Bello",
      email: "amina@example.com",
      password: "Password123",
    });
    expect(regRes.status).toBe(201);
    expect(regRes.body.success).toBe(true);

    const userInDb = await User.findOne({ email: "amina@example.com" });
    expect(userInDb.isVerified).toBe(false);
    expect(userInDb.otp).toMatch(/^\d{6}$/);

    const verifyRes = await request(app).post("/api/users/verify-email").send({
      email: "amina@example.com",
      otp: userInDb.otp,
    });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.success).toBe(true);

    const loginRes = await request(app).post("/api/users/login").send({
      email: "amina@example.com",
      password: "Password123",
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data).toBeTruthy();
  });

  it("supports admin two-step OTP login", async () => {
    const { user } = await createAdminWithToken({
      email: "admin@fashionhubsession.com",
      password: "AdminPassword123",
    });

    const step1 = await request(app).post("/api/users/admin/login").send({
      email: user.email,
      password: "AdminPassword123",
    });
    expect(step1.status).toBe(200);

    const updatedAdmin = await User.findById(user._id);
    const step2 = await request(app)
      .post("/api/users/admin/verify-login")
      .send({
        email: user.email,
        otp: updatedAdmin.otp,
      });
    expect(step2.status).toBe(200);
    expect(step2.body.data).toBeTruthy();
  });

  it("allows authenticated user to add a product review and admin to list all reviews", async () => {
    const { token } = await createUserWithToken();
    const { token: adminToken } = await createAdminWithToken();
    const product = await Product.create({
      productName: "Aso-Oke Royale Tote",
      productType: "bags",
      material: "Aso-oke",
      description: "Handwoven luxury Aso-oke tote bag",
      price: 85000,
      quantity: 5,
    });

    const addRes = await request(app)
      .post("/api/users/add-review")
      .set("Authorization", `Bearer ${token}`)
      .send({
        productId: product._id.toString(),
        review: "Exquisite craftsmanship!",
        rating: 5,
      });
    expect(addRes.status).toBe(201);

    const publicRes = await request(app).get(
      `/api/users/get-reviews?productId=${product._id}`
    );
    expect(publicRes.status).toBe(200);
    expect(publicRes.body.data).toHaveLength(1);

    const adminRes = await request(app)
      .get("/api/users/admin/get-all-reviews")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.count).toBe(1);
  });
});

