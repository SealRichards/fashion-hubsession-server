// tests/e2e/auth-and-profile.e2e.test.js
const request = require("supertest");
const createApp = require("../../app");
const User = require("../../models/userModel");
const { connectTestDB, clearTestDB, closeTestDB } = require("../helpers/db");
const { createMockIo } = require("../helpers/testFixtures");

describe("E2E Journey: Customer Registration, Verification, Login, Profile & Password Recovery", () => {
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

  it("completes full auth & profile lifecycle", async () => {
    // 1. Register
    const regRes = await request(app).post("/api/users/register").send({
      firstName: "Tolu",
      lastName: "Adeyemi",
      email: "tolu@example.com",
      password: "Password123",
      phoneNumber: "08021175935",
      address: "Lekki Phase 1, Lagos",
    });
    expect(regRes.status).toBe(201);

    // 2. Verify OTP
    const userDoc = await User.findOne({ email: "tolu@example.com" });
    const verifyRes = await request(app).post("/api/users/verify-email").send({
      email: "tolu@example.com",
      otp: userDoc.otp,
    });
    expect(verifyRes.status).toBe(200);

    // 3. Login
    const loginRes = await request(app).post("/api/users/login").send({
      email: "tolu@example.com",
      password: "Password123",
    });
    expect(loginRes.status).toBe(200);
    const token = loginRes.body.data;

    // 4. Update profile
    const profileRes = await request(app)
      .put("/api/profile/update")
      .set("Authorization", `Bearer ${token}`)
      .send({
        firstName: "Toluwanimi",
        address: "Victoria Island, Lagos",
      });
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.data.firstName).toBe("Toluwanimi");

    // 5. Change password
    const changePwRes = await request(app)
      .put("/api/profile/change-password")
      .set("Authorization", `Bearer ${token}`)
      .send({
        currentPassword: "Password123",
        newPassword: "NewPassword456",
      });
    expect(changePwRes.status).toBe(200);

    // 6. Forgot & reset password
    const forgotRes = await request(app)
      .post("/api/users/forgot-password")
      .send({ email: "tolu@example.com" });
    expect(forgotRes.status).toBe(200);

    const updatedUser = await User.findOne({ email: "tolu@example.com" });
    const resetRes = await request(app)
      .post(`/api/users/reset-password/${updatedUser.resetPasswordToken}`)
      .send({ password: "FinalPassword789" });
    expect(resetRes.status).toBe(200);

    // 7. Login with final password
    const finalLogin = await request(app).post("/api/users/login").send({
      email: "tolu@example.com",
      password: "FinalPassword789",
    });
    expect(finalLogin.status).toBe(200);
  });
});

