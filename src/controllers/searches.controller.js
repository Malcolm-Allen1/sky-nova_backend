const pool = require("../config/db");
const { ok, created, fail } = require("../utils/response");

exports.list = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, origin, destination, depart_date, return_date, currency, max_price, created_at
       FROM saved_searches
       WHERE user_id = ?
       ORDER BY id DESC`,
      [req.user.userId]
    );
    return ok(res, rows, "Saved searches");
  } catch {
    return fail(res, 500, "Failed to list searches");
  }
};

exports.create = async (req, res) => {
  try {
    const origin = String(req.body.origin || "").trim();
    const destination = String(req.body.destination || "").trim();
    const depart_date = req.body.depart_date || null;
    const return_date = req.body.return_date || null;
    const currency = String(req.body.currency || "USD").trim().toUpperCase();
    const max_price = req.body.max_price ?? null;

    if (!origin) return fail(res, 400, "origin is required");
    if (!destination) return fail(res, 400, "destination is required");

    const [result] = await pool.query(
      `INSERT INTO saved_searches (user_id, origin, destination, depart_date, return_date, currency, max_price)
       VALUES (?,?,?,?,?,?,?)`,
      [req.user.userId, origin, destination, depart_date, return_date, currency, max_price]
    );

    return created(res, { id: result.insertId }, "Search created");
  } catch {
    return fail(res, 500, "Failed to create search");
  }
};

exports.update = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return fail(res, 400, "Invalid id");

    const origin = String(req.body.origin || "").trim();
    const destination = String(req.body.destination || "").trim();
    const depart_date = req.body.depart_date || null;
    const return_date = req.body.return_date || null;
    const currency = String(req.body.currency || "USD").trim().toUpperCase();
    const max_price = req.body.max_price ?? null;

    const [result] = await pool.query(
      `UPDATE saved_searches
       SET origin=?, destination=?, depart_date=?, return_date=?, currency=?, max_price=?
       WHERE id=? AND user_id=?`,
      [origin, destination, depart_date, return_date, currency, max_price, id, req.user.userId]
    );

    if (result.affectedRows === 0) return fail(res, 404, "Search not found");
    return ok(res, null, "Search updated");
  } catch {
    return fail(res, 500, "Failed to update search");
  }
};

exports.remove = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return fail(res, 400, "Invalid id");

    const [result] = await pool.query("DELETE FROM saved_searches WHERE id=? AND user_id=?", [id, req.user.userId]);
    if (result.affectedRows === 0) return fail(res, 404, "Search not found");
    return ok(res, null, "Search deleted");
  } catch {
    return fail(res, 500, "Failed to delete search");
  }
};