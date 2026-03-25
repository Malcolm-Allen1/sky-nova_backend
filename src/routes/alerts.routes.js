const express = require("express");
const router = express.Router();
const alertsController = require("../controllers/alerts.controller");
const auth = require("../middleware/auth");

router.post("/", auth, alertsController.createAlert);
router.get("/", auth, alertsController.getAllAlerts);
router.get("/searches/:searchId", auth, alertsController.getAlertsForSearch);
router.delete("/:id", auth, alertsController.deleteAlert);

module.exports = router;