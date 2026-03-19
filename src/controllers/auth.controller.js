const pool = require("../config/db");
const Email = require("../utils/email");
const crypto = require("crypto");
const { created, ok, fail } = require("../utils/response");
const { hashPassword, verifyPassword } = require("../utils/security");
const { generateResetCode, minutesFromNow } = require("../utils/resetCode");
const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
  refreshExpiryDate,
} = require("../utils/tokens");

function isEmail(str) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(str || "").trim());
}

exports.register = async (req, res) => {
  try {
    const full_name = String(req.body.full_name || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");

    if (!full_name) return fail(res, 400, "Name is required");
    if (!isEmail(email)) return fail(res, 400, "Valid email is required");
    if (password.length < 6) return fail(res, 400, "Password must be at least 6 characters");

    const [existing] = await pool.query("SELECT id FROM users WHERE email = ? LIMIT 1", [email]);
    if (existing.length) return fail(res, 409, "Email already in use");

    const password_hash = await hashPassword(password);
    const [result] = await pool.query(
      "INSERT INTO users (full_name, email, password_hash) VALUES (?,?,?)",
      [full_name, email, password_hash]
    );

    const userId = result.insertId;
    const accessToken = signAccessToken({ userId, email });
    const refreshToken = signRefreshToken({ userId, email });

    await pool.query(
      "INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (?,?,?)",
      [userId, hashToken(refreshToken), refreshExpiryDate()]
    );

    return created(res, 
      { user: { id: userId, full_name, email }, 
      accessToken, refreshToken }, "Registered");
      } catch (e) {
     return fail(res, 500, "Register failed");
    }
};

exports.login = async (req, res) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");

    if (!isEmail(email)) return fail(res, 400, "Valid email is required");
    if (!password) return fail(res, 400, "Password is required");

    const [rows] = await pool.query(
      "SELECT id, full_name, email, password_hash, is_active FROM users WHERE email = ? LIMIT 1",
      [email]
    );
    if (!rows.length) return fail(res, 401, "Invalid credentials");

    const user = rows[0];
    if (!user.is_active) return fail(res, 403, "Account disabled");

    const match = await verifyPassword(
      password, user.password_hash
    );
    if (!match) return fail( res, 401,"Invalid credentials");

    const accessToken = signAccessToken({ 
      userId: user.id,
       email: user.email
       });

    const refreshToken = signRefreshToken({ 
      userId: user.id, 
      email: user.email 
    });

    await pool.query(
      "INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (?,?,?)",
      [user.id, hashToken(refreshToken), refreshExpiryDate()]
    );

    return ok(res,{ 
        user: 
        { 
         id: user.id,
         full_name: user.full_name, 
         email: user.email
         }, 
         accessToken, refreshToken 
        }, "Logged in");

  } catch (e) {
    return fail(res, 500, "Login failed");
  }
};

exports.refresh = async (req, res) => {
  try {
    const refreshToken = String(req.body.refreshToken || "");
    if (!refreshToken) return fail(res, 400, "refreshToken is required");

    let payload;
    try {
      payload = verifyRefreshToken(refreshToken);
    } catch {
      return fail(res, 401, "Invalid refresh token");
    }

    const tokenHash = hashToken(refreshToken);

    const [rows] = await pool.query(
      `SELECT id, user_id, expires_at, revoked_at
       FROM refresh_tokens
       WHERE user_id = ? AND token_hash = ?
       LIMIT 1`,
      [payload.userId, tokenHash]
    );

    if (!rows.length) return fail(res, 401, "Refresh token not recognized");
    const dbToken = rows[0];

    if (dbToken.revoked_at) return fail(res, 401, "Refresh token revoked");
    if (new Date(dbToken.expires_at).getTime() < Date.now()) return fail(res, 401, "Refresh token expired");

    // rotate refresh token (more secure, still “permanent” architecture)
    await pool.query("UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = ?", [dbToken.id]);

    const newAccessToken = signAccessToken({ userId: payload.userId, email: payload.email });
    const newRefreshToken = signRefreshToken({ userId: payload.userId, email: payload.email });

    await pool.query(
      "INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (?,?,?)",
      [payload.userId, hashToken(newRefreshToken), refreshExpiryDate()]
    );

    return ok(res, { accessToken: newAccessToken, refreshToken: newRefreshToken }, "Refreshed");
  } catch (e) {
    return fail(res, 500, "Refresh failed");
  }
};

exports.logout = async (req, res) => {
  try {
    const refreshToken = String(req.body.refreshToken || "");
    if (!refreshToken) return fail(res, 400, "refreshToken is required");

    let payload;
    try {
      payload = verifyRefreshToken(refreshToken);
    } catch {
      return fail(res, 200, "Logged out"); // do not leak details
    }

    await pool.query(
      "UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = ? AND token_hash = ?",
      [payload.userId, hashToken(refreshToken)]
    );

    return ok(res, null, "Logged out");
  } catch (e) {
    return fail(res, 500, "Logout failed");
  }
};

exports.forgotPassword = async (req, res) => {
    try {
      const email = String(req.body.email || "").trim().toLowerCase();
      if (!email) return fail(res, 400, "Email is required");
  
      const genericMsg = "If the email exists, a reset code will be sent.";
  
      const [rows] = await pool.query(
        "SELECT id, full_name, email, is_active FROM users WHERE email = ? LIMIT 1",
        [email]
      );
  
      if (!rows.length) return ok(res, null, genericMsg);
  
      const user = rows[0];
      if (!user.is_active) return ok(res, null, genericMsg);
  
      // invalidate older unused codes
      await pool.query(
        "UPDATE password_resets SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL",
        [user.id]
      );
  
      const { code, hash } = generateResetCode();
      const expiresAt = minutesFromNow(process.env.RESET_TOKEN_EXPIRES_MINUTES || 10);
  
      await pool.query(
        "INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?,?,?)",
        [user.id, hash, expiresAt]
      );
  
      // Send email with your class
      const emailer = new Email({
        email: user.email,
        subject: "Reset Your Password",
        full_name: user.full_name || "User",
        resetCode: code,
      });
  
      await emailer.sendPasswordReset();
  
      return ok(res, null, genericMsg);
    } catch (e) {
      return fail(res, 500, "Forgot password failed");
    }
  };

  exports.resetPassword = async (req, res) => {
    try {
      const email = String(req.body.email || "").trim().toLowerCase();
      const resetCode = String(req.body.resetCode || "").trim();
      const newPassword = String(req.body.newPassword || "");
  
      if (!email) return fail(res, 400, "Email is required");
      if (resetCode.length !== 6) return fail(res, 400, "Reset code must be 6 digits");
      if (newPassword.length < 6) return fail(res, 400, "Password must be at least 6 characters");
  
      const [users] = await pool.query(
        "SELECT id, full_name, email FROM users WHERE email = ? LIMIT 1",
        [email]
      );
      if (!users.length) return fail(res, 400, "Invalid reset code or expired");
  
      const user = users[0];
      const codeHash = crypto.createHash("sha256").update(resetCode).digest("hex");
  
      const [rows] = await pool.query(
        `SELECT id, expires_at, used_at
         FROM password_resets
         WHERE user_id = ? AND token_hash = ?
         LIMIT 1`,
        [user.id, codeHash]
      );
  
      if (!rows.length) return fail(res, 400, "Invalid reset code or expired");
  
      const record = rows[0];
      if (record.used_at) return fail(res, 400, "Invalid reset code or expired");
      if (new Date(record.expires_at).getTime() < Date.now()) return fail(res, 400, "Invalid reset code or expired");
  
      const password_hash = await hashPassword(newPassword);
  
      await pool.query("UPDATE users SET password_hash = ? WHERE id = ?", [password_hash, user.id]);
      await pool.query("UPDATE password_resets SET used_at = NOW() WHERE id = ?", [record.id]);
  
      // revoke refresh tokens for safety
      await pool.query(
        "UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL",
        [user.id]
      );
  
      // optional: send password changed email
      const emailer = new Email({
        email: user.email,
        subject: "Password Changed",
        full_name: user.full_name || "User",
      });
  
      await emailer.sendPasswordChangeEmail();
  
      return ok(res, null, "Password reset successful");
    } catch (e) {
      return fail(res, 500, "Reset password failed");
    }
  };

exports.me = async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT id, Full_name, email, is_active, created_at FROM users WHERE id = ? LIMIT 1", [
      req.user.userId,
    ]);
    if (!rows.length) return fail(res, 404, "User not found");
    return ok(res, rows[0], "Profile");
  } catch (e) {
    return fail(res, 500, "Failed to fetch profile");
  }
};



