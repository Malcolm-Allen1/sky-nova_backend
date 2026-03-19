const { fail } = require("../utils/response");
const { verifyAccessToken } = require("../utils/tokens");

module.exports = function auth(req, res, next) {
  const header = req.headers.authorization || "";
  const [type, token] = header.split(" ");

  if (type !== "Bearer" || !token) {
    return fail(res, 401, "Missing or invalid Authorization header");
  }

  try {
    const payload = verifyAccessToken(token);
    req.user = payload; // { userId, email }
    return next();
  } catch (e) {
    return fail(res, 401, "Invalid or expired token");
  }
};