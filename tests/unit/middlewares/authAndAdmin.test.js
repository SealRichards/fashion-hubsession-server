// tests/unit/middlewares/authAndAdmin.test.js
const jwt = require("jsonwebtoken");
const authMiddleware = require("../../../middlewares/authMiddleware");
const adminMiddleware = require("../../../middlewares/adminMiddleware");

const createRes = () => {
  const res = {};
  res.status = vi.fn().mockReturnValue(res);
  res.send = vi.fn().mockReturnValue(res);
  return res;
};

describe("authMiddleware & adminMiddleware", () => {
  it("rejects missing authorization header", () => {
    const req = { headers: {} };
    const res = createRes();
    const next = vi.fn();

    authMiddleware(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it("attaches decoded user on valid token and enforces admin role", () => {
    const token = jwt.sign(
      { userId: "u123", role: "user" },
      process.env.JWT_SECRET
    );
    const req = { headers: { authorization: `Bearer ${token}` }, body: {} };
    const res = createRes();
    const next = vi.fn();

    authMiddleware(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(req.user.userId).toBe("u123");

    const adminNext = vi.fn();
    adminMiddleware(req, res, adminNext);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(adminNext).not.toHaveBeenCalled();

    req.user.role = "admin";
    adminMiddleware(req, res, adminNext);
    expect(adminNext).toHaveBeenCalledTimes(1);
  });
});
