// --- Role-Based Access Control Middleware ---
const { StatusCodes } = require("http-status-codes");

// requireRole("admin") returns a middleware function
// that only lets users with that role through
const requireRole = (role) => {
    // called on every request 
  return (req, res, next) => {
    const roles = req.user?.roles;

    if (!roles || !roles.includes(role)) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ message: "You are not authorized." });
    }

    next();
  };
};

module.exports = requireRole;
