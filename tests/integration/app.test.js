// tests/integration/app.test.js
const request = require("supertest");
const createApp = require("../../app");
const { createMockIo } = require("../helpers/testFixtures");

describe("App Health Check", () => {
  it("GET / returns 200 and Fashion Hubsession status", async () => {
    const app = createApp(createMockIo());
    const res = await request(app).get("/");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toMatch(/Fashion Hubsession/i);
  });
});

