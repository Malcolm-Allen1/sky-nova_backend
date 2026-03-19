const crypto = require("crypto");

function generateResetCode() {
  const code = String(Math.floor(100000 + Math.random() * 900000)); // 6 digits
  const hash = crypto.createHash("sha256").update(code).digest("hex");
  return { code, hash };
}

function minutesFromNow(mins) {
  const d = new Date();
  d.setMinutes(d.getMinutes() + Number(mins || 10));
  return d;
}

module.exports = { generateResetCode, minutesFromNow };