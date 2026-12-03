// tests/integration/seedAdmin.test.js
const bcrypt = require("bcryptjs");
const User = require("../../models/userModel");
const { upsertAdmin } = require("../../scripts/seedAdmin");
const { connectTestDB, clearTestDB, closeTestDB } = require("../helpers/db");

describe("seedAdmin script", () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await closeTestDB();
  });

  it("creates and idempotently updates the admin role account", async () => {
    const first = await upsertAdmin();
    expect(first.email).toBe("fashionhubsessionfh@gmail.com");
    expect(first.role).toBe("admin");
    expect(first.isVerified).toBe(true);

    const passwordMatches = await bcrypt.compare(
      "SecurePassword123!",
      first.password
    );
    expect(passwordMatches).toBe(true);

    const second = await upsertAdmin();
    expect(second._id.toString()).toBe(first._id.toString());

    const count = await User.countDocuments({ email: "fashionhubsessionfh@gmail.com" });
    expect(count).toBe(1);
  });
});

