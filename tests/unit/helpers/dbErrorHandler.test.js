// tests/unit/helpers/dbErrorHandler.test.js
const { errorHandler } = require("../../../helpers/dbErrorHandler");

describe("dbErrorHandler", () => {
  it("formats duplicate key errors", () => {
    const msg = errorHandler({
      code: 11000,
      message: "E11000 duplicate key error collection: test.users index: .$email_1 dup key",
    });
    expect(msg).toBe("Email already exists");
  });

  it("extracts mongoose validation errors", () => {
    const msg = errorHandler({
      errors: {
        productName: { message: "Product name is required" },
      },
    });
    expect(msg).toBe("Product name is required");
  });

  it("falls back to generic message", () => {
    expect(errorHandler({})).toBe("Something went wrong");
  });
});
