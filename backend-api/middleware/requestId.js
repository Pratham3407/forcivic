// Per-request correlation id. Every response carries X-Request-Id and every
// error payload carries `requestId`, so a client can quote exactly which
// request failed when reporting a bug. The id is minted once per request and
// reused by the error handler.
const crypto = require("crypto");

function requestId(req, res, next) {
  const id = crypto.randomUUID();
  req.requestId = id;
  res.setHeader("X-Request-Id", id);
  next();
}

module.exports = { requestId };