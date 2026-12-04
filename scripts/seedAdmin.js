// scripts/seedAdmin.js
require("dotenv").config();
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const User = require("../models/userModel");

const DEFAULT_ADMIN_EMAIL =
  process.env.ADMIN_SEED_EMAIL || "fashionhubsessionfh@gmail.com";
const DEFAULT_ADMIN_PASSWORD =
  process.env.ADMIN_SEED_PASSWORD || "SecurePassword123!";

const upsertAdmin = async ({
  email = DEFAULT_ADMIN_EMAIL,
  password = DEFAULT_ADMIN_PASSWORD,
  firstName = "Fashion Hubsession",
  lastName = "Admin",
} = {}) => {
  const normalizedEmail = email.trim().toLowerCase();
  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(password, salt);

  const admin = await User.findOneAndUpdate(
    { email: normalizedEmail },
    {
      $set: {
        firstName,
        lastName,
        email: normalizedEmail,
        password: hashedPassword,
        role: "admin",
        isVerified: true,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  return admin;
};

const runSeedAdmin = async () => {
  if (!process.env.MONGO_URL) {
    console.error("MONGO_URL is not set in .env");
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URL);
  const admin = await upsertAdmin();
  console.log(`Seeded admin user: ${admin.email} (role: ${admin.role})`);

  if (
    process.env.E2E_ADMIN_SEED_EMAIL &&
    process.env.E2E_ADMIN_SEED_EMAIL.trim().toLowerCase() !== admin.email
  ) {
    const e2eAdmin = await upsertAdmin({
      email: process.env.E2E_ADMIN_SEED_EMAIL,
      password: process.env.E2E_ADMIN_SEED_PASSWORD || DEFAULT_ADMIN_PASSWORD,
      firstName: "Fashion Hubsession",
      lastName: "E2E Admin",
    });
    console.log(`Seeded E2E admin user: ${e2eAdmin.email} (role: ${e2eAdmin.role})`);
  }

  await mongoose.disconnect();
};

if (require.main === module) {
  runSeedAdmin().catch((err) => {
    console.error("Admin seed error:", err);
    process.exit(1);
  });
}

module.exports = { upsertAdmin, DEFAULT_ADMIN_EMAIL, DEFAULT_ADMIN_PASSWORD };

