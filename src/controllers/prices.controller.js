const pool = require("../config/db");
const { ok, created, fail } = require("../utils/response");

/**
 * POST /api/prices/searches/:searchId
 * Body: { price: number, captured_at?: ISOString, source?: string }
 */
exports.addPriceForSearch = async (req, res) => {
  try {
    const searchId = Number(req.params.searchId);
    if (!Number.isInteger(searchId)) return fail(res, 400, "Invalid searchId");

    const priceNum = Number(req.body.price);
    if (!Number.isFinite(priceNum) || priceNum <= 0) return fail(res, 400, "Valid price is required");

    const capturedAt = req.body.captured_at ? new Date(req.body.captured_at) : new Date();
    if (Number.isNaN(capturedAt.getTime())) return fail(res, 400, "Invalid captured_at date");

    const source = req.body.source ? String(req.body.source).trim().slice(0, 80) : null;

    // 1) Ensure the saved search belongs to the logged-in user
    const [searchRows] = await pool.query(
      "SELECT id FROM saved_searches WHERE id = ? AND user_id = ? LIMIT 1",
      [searchId, req.user.userId]
    );
    if (!searchRows.length) return fail(res, 404, "Saved search not found");

    // 2) Get previous latest price (optional, for drop detection)
    const [prevRows] = await pool.query(
      `SELECT price
       FROM price_history
       WHERE search_id = ?
       ORDER BY captured_at DESC, id DESC
       LIMIT 1`,
      [searchId]
    );
    const prevPrice = prevRows.length ? Number(prevRows[0].price) : null;

    // 3) Insert new snapshot
    const [result] = await pool.query(
      `INSERT INTO price_history (search_id, price, captured_at, source)
       VALUES (?,?,?,?)`,
      [searchId, priceNum, capturedAt, source]
    );

    // 4) Determine trend (simple)
    let trend = "no_previous";
    let dropAmount = null;

    if (prevPrice !== null) {
      if (priceNum < prevPrice) {
        trend = "down";
        dropAmount = Number((prevPrice - priceNum).toFixed(2));
      } else if (priceNum > prevPrice) {
        trend = "up";
      } else {
        trend = "same";
      }
    }

    // OPTIONAL: create in-app alert record if price dropped
    // If you have alerts table and want to log a deal automatically:
    if (trend === "down") {
      // Create a simple alert record (only if you want it)
      // You can remove this block if you prefer Flutter-only alert UI.
      await pool.query(
        `INSERT INTO alerts (search_id, rule_type, threshold_value, is_active, last_triggered_at)
         VALUES (?,?,?,?,NOW())`,
        [searchId, "below_amount", priceNum, 1]
      );
    }

    return created(
      res,
      {
        id: result.insertId,
        searchId,
        price: priceNum,
        capturedAt: capturedAt.toISOString(),
        source,
        trend,
        prevPrice,
        dropAmount,
      },
      "Price snapshot added"
    );
  } catch (e) {
    return fail(res, 500, "Failed to add price snapshot");
  }
};

/**
 * GET /api/prices/searches/:searchId?limit=60
 */
exports.getPriceHistoryForSearch = async (req, res) => {
  try {
    const searchId = Number(req.params.searchId);
    if (!Number.isInteger(searchId)) return fail(res, 400, "Invalid searchId");

    const limit = Math.min(Number(req.query.limit || 60), 365);

    // Ensure ownership
    const [searchRows] = await pool.query(
      "SELECT id FROM saved_searches WHERE id = ? AND user_id = ? LIMIT 1",
      [searchId, req.user.userId]
    );
    if (!searchRows.length) return fail(res, 404, "Saved search not found");

    const [rows] = await pool.query(
      `SELECT id, price, captured_at, source
       FROM price_history
       WHERE search_id = ?
       ORDER BY captured_at ASC, id ASC
       LIMIT ?`,
      [searchId, limit]
    );

    return ok(res, rows, "Price history");
  } catch (e) {
    return fail(res, 500, "Failed to fetch price history");
  }
};