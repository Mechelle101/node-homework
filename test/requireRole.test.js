
// --- requireRole middleware tests ---
const requireRole = require("../middleware/requireRole");

// fake res where methods record how they were called
// mockReturnValue(res) lets res.status(401).json(...) chain like the real one
const mockRes = () => {
    const res = {};
    res.status = jest.fn().mockReturnValue(res);
    res.json = jest.fn().mockReturnValue(res);
  return res;
};

describe("requireRole middleware", () => {
  // requireRole Q1
  it("calls next() when the user has the admin role", () => {
    const req = { user: { id: 1, roles: ["admin"] } };
    const res = mockRes();
    const next = jest.fn();

    requireRole("admin")(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });

  // requireRole Q2
  it("returns 401 for a basic user", () => {
    const req = { user: { id: 2, roles: ["user"] } };
    const res = mockRes();
    const next = jest.fn();

    requireRole("admin")(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  // requireRole Q3
  it("returns 401 when req.user.roles is missing", () => {
    const req = { user: { id: 3 } };
    const res = mockRes();
    const next = jest.fn();

    requireRole("admin")(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  // requireRole Q4
  it("returns 401 for a role that only contains the word admin", () => {
    const req = { user: { id: 4, roles: ["superadmin"] } };
    const res = mockRes();
    const next = jest.fn();

    requireRole("admin")(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });
});
