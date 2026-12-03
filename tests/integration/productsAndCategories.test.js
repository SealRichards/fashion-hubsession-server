// tests/integration/productsAndCategories.test.js
const request = require("supertest");
const createApp = require("../../app");
const { connectTestDB, clearTestDB, closeTestDB } = require("../helpers/db");
const { createMockIo, createAdminWithToken } = require("../helpers/testFixtures");

describe("Categories & Products Routes", () => {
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

  it("creates categories and products and supports dynamic store filtering", async () => {
    const { token: adminToken } = await createAdminWithToken();

    const catRes = await request(app)
      .post("/api/categories/create")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        categoryName: "Handcrafted Bags",
        categoryType: "bags",
        subcategories: [{ subcategoryName: "Aso-Oke Bags" }],
      });
    expect(catRes.status).toBe(201);
    const categoryId = catRes.body.data._id;

    const p1Res = await request(app)
      .post("/api/products/create/product")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        productName: "Omodunni Gold Clutch",
        productType: "purses",
        collectionName: "FH Signatures",
        material: "Velvet",
        description: "Luxurious velvet evening clutch with champagne gold clasp",
        price: 55000,
        quantity: 10,
        colors: ["Luxury Black", "Champagne Gold"],
        sizes: ["One Size"],
        categories: [categoryId],
        isFeatured: true,
      });
    expect(p1Res.status).toBe(201);

    const p2Res = await request(app)
      .post("/api/products/create/product")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        productName: "Lagos Leather Tote",
        productType: "bags",
        collectionName: "Aso-Oke Heritage",
        material: "Leather",
        description: "Structured full-grain leather tote",
        price: 120000,
        quantity: 4,
        colors: ["Warm Taupe"],
        sizes: ["Large"],
        categories: [categoryId],
      });
    expect(p2Res.status).toBe(201);

    const filterOptionsRes = await request(app).get("/api/products/filter-options");
    expect(filterOptionsRes.status).toBe(200);
    expect(filterOptionsRes.body.data.minPrice).toBe(55000);
    expect(filterOptionsRes.body.data.maxPrice).toBe(120000);
    expect(filterOptionsRes.body.data.materials).toContain("Velvet");
    expect(filterOptionsRes.body.data.materials).toContain("Leather");

    const filteredRes = await request(app).get(
      "/api/products/get-all-products?material=Velvet&minPrice=50000&maxPrice=60000"
    );
    expect(filteredRes.status).toBe(200);
    expect(filteredRes.body.data).toHaveLength(1);
    expect(filteredRes.body.data[0].productName).toBe("Omodunni Gold Clutch");
  });
});

