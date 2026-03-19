function ok(res, data, message = "OK") {
    return res.status(200).json({ status: "success", message, data });
  }
  function created(res, data, message = "Created") {
    return res.status(201).json({ status: "success", message, data });
  }
  function fail(res, code, message, data = null) {
    return res.status(code).json({ status: "error", message, data });
  }
  
  module.exports = { ok, created, fail };