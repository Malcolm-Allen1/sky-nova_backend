const router = require("express").Router();
const auth = require("../middleware/auth");
const c = require("../controllers/auth.controller");

router.post("/register", c.register);
router.post("/login", c.login);
router.post("/refresh", c.refresh);
router.post("/logout", c.logout);
router.post("/forgot-password", c.forgotPassword);
router.post("/reset-password", c.resetPassword);
router.get("/me", auth, c.me);

module.exports = router;