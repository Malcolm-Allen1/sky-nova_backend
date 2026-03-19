const router = require("express").Router();
const auth = require("../middleware/auth");
const c = require("../controllers/prices.controller");

router.use(auth);

// Add a new price snapshot to a specific saved search
router.post("/searches/:searchId", c.addPriceForSearch);

// Get price history for a saved search (for charts)
router.get("/searches/:searchId", c.getPriceHistoryForSearch);

module.exports = router;