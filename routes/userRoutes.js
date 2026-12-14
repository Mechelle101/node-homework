
const express = require("express");
const { register, logon, logoff, show } = require("../controllers/userController");
// auth middleware, routes that need it
const jwtMiddleware = require("../middleware/jwtMiddleware");

const router = express.Router();

// user routes
router.post("/register", register);
router.post("/logon", logon);
//this is post because it also changes state
router.post("/logoff", jwtMiddleware, logoff); 
// protected route, show when logged in (route level middleware)
router.get("/:id", jwtMiddleware, show);

module.exports = router;
