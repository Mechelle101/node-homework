
// --- Analytics Routes ---
const express = require("express");
const router = express.Router();
// RBAC: role check middleware
const requireRole = require("../middleware/requireRole");

const {
    getUserAnalytics,
    getUsersWithStats,
    searchTasks,
} = require("../controllers/analyticsController");

// RBAC: every analytics route below requires the admin role
router.use(requireRole("admin"));

// --- Paths relative to /api/analytics ---
router.get("/users/:id", getUserAnalytics);
router.get("/users", getUsersWithStats);
router.get("/tasks/search", searchTasks);

module.exports = router;
