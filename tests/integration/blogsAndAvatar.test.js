// tests/integration/blogsAndAvatar.test.js
const request = require("supertest");
const createApp = require("../../app");
const User = require("../../models/userModel");
const { connectTestDB, clearTestDB, closeTestDB } = require("../helpers/db");
const { createAdminWithToken } = require("../helpers/testFixtures");

describe("Blog Routes & User Avatar Upload", () => {
  let app;

  beforeAll(async () => {
    await connectTestDB();
    app = createApp();
  });

  beforeEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await closeTestDB();
  });

  it("allows admin to create, list, update, delete blogs and public users to read published articles", async () => {
    const { token } = await createAdminWithToken();

    const created = await request(app)
      .post("/api/blogs")
      .set("Authorization", `Bearer ${token}`)
      .send({
        title: "The Art of Hand-Loomed Aso-Oke",
        excerpt: "Inside our Lagos weaving studio and heritage craft.",
        content: "Every strand tells a story of Yoruba craftsmanship.",
        category: "Craftsmanship",
        published: true,
        featured: true,
      });

    expect(created.status).toBe(201);
    expect(created.body.data.slug).toBe("the-art-of-hand-loomed-aso-oke");

    const publicList = await request(app).get("/api/blogs");
    expect(publicList.status).toBe(200);
    expect(publicList.body.data.length).toBeGreaterThanOrEqual(1);

    const single = await request(app).get(`/api/blogs/${created.body.data.slug}`);
    expect(single.status).toBe(200);
    expect(single.body.data.title).toBe("The Art of Hand-Loomed Aso-Oke");

    const updated = await request(app)
      .put(`/api/blogs/${created.body.data._id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ title: "The Art of Hand-Loomed Aso-Oke Updated" });
    expect(updated.status).toBe(200);
    expect(updated.body.data.title).toBe("The Art of Hand-Loomed Aso-Oke Updated");

    const deleted = await request(app)
      .delete(`/api/blogs/${created.body.data._id}`)
      .set("Authorization", `Bearer ${token}`);
    expect(deleted.status).toBe(200);
  });

  it("registers a user with an uploaded avatar image and saves avatar.url", async () => {
    const pngBuffer = Buffer.from("fake-image-bytes");
    const res = await request(app)
      .post("/api/users/register")
      .field("firstName", "Ada")
      .field("lastName", "Okafor")
      .field("email", "ada.avatar@example.com")
      .field("password", "SecurePass123!")
      .attach("avatar", pngBuffer, { filename: "avatar.png", contentType: "image/png" });

    expect(res.status).toBe(201);
    const saved = await User.findOne({ email: "ada.avatar@example.com" });
    expect(saved.avatar.url).toContain("data:image/png;base64,");
  });
});
