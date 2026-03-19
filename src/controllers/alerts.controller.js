const pool = require("../config/db");
const { ok, created, fail } = require("../utils/response");

// POST /api/alerts
exports.createAlert = async (req, res) => {
  try {
    const { search_id, rule_type, threshold_value } = req.body;

    if (!Number.isInteger(Number(search_id))) {
      return fail(res, 400, "Valid search_id is required");
    }

    if (!["below_amount", "drop_percent"].includes(rule_type)) {
      return fail(res, 400, "rule_type must be below_amount or drop_percent");
    }

    const thresholdValueNum = Number(threshold_value);
    if (!Number.isFinite(thresholdValueNum) || thresholdValueNum <= 0) {
      return fail(res, 400, "Valid threshold_value is required");
    }

    // Ensure the search belongs to the logged-in user
    const [searchRows] = await pool.query(
      `SELECT id
       FROM saved_searches
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
      [search_id, req.user.userId]
    );

    if (!searchRows.length) {
      return fail(res, 404, "Saved search not found");
    }

    const [result] = await pool.query(
      `INSERT INTO alerts (search_id, rule_type, threshold_value, is_active)
       VALUES (?, ?, ?, 1)`,
      [search_id, rule_type, thresholdValueNum]
    );

    return created(
      res,
      {
        id: result.insertId,
        search_id: Number(search_id),
        rule_type,
        threshold_value: thresholdValueNum,
        is_active: 1,
      },
      "Alert created successfully"
    );
  } catch (e) {
    return fail(res, 500, "Failed to create alert");
  }
};

// GET /api/alerts/searches/:searchId
exports.getAlertsForSearch = async (req, res) => {
  try {
    const searchId = Number(req.params.searchId);
    if (!Number.isInteger(searchId)) {
      return fail(res, 400, "Invalid searchId");
    }

    const [searchRows] = await pool.query(
      `SELECT id
       FROM saved_searches
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
      [searchId, req.user.userId]
    );

    if (!searchRows.length) {
      return fail(res, 404, "Saved search not found");
    }

    const [rows] = await pool.query(
      `SELECT id, search_id, rule_type, threshold_value, is_active, last_triggered_at, created_at
       FROM alerts
       WHERE search_id = ?
       ORDER BY id DESC`,
      [searchId]
    );

    return ok(res, rows, "Alerts fetched");
  } catch (e) {
    return fail(res, 500, "Failed to fetch alerts");
  }
};


// DELETE /api/alerts/:id
exports.deleteAlert = async (req, res) => {
    try {
      const alertId = Number(req.params.id);
      if (!Number.isInteger(alertId)) {
        return fail(res, 400, "Invalid alert id");
      }
  
      // Make sure the alert belongs to the logged-in user
      const [rows] = await pool.query(
        `SELECT a.id
         FROM alerts a
         INNER JOIN saved_searches s ON a.search_id = s.id
         WHERE a.id = ? AND s.user_id = ?
         LIMIT 1`,
        [alertId, req.user.userId]
      );
  
      if (!rows.length) {
        return fail(res, 404, "Alert not found");
      }
  
      await pool.query(
        `DELETE FROM alerts
         WHERE id = ?`,
        [alertId]
      );
  
      return ok(res, null, "Alert deleted successfully");
    } catch (e) {
      return fail(res, 500, "Failed to delete alert");
    }
  };