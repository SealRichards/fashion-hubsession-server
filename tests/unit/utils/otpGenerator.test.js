// tests/unit/utils/otpGenerator.test.js
const { generateOTP } = require("../../../utils/otpGenerator");

describe("otpGenerator", () => {
  it("generates a 6-digit numeric OTP string", () => {
    for (let i = 0; i < 20; i += 1) {
      const otp = generateOTP();
      expect(otp).toMatch(/^\d{6}$/);
    }
  });
});
