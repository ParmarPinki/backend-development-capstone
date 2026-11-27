const { randomUUID } = require('node:crypto');

class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function log(level, event, fields = {}) {
  const entry = JSON.stringify({ time: new Date().toISOString(), level, event, ...fields });
  console[level === 'error' ? 'error' : 'log'](entry);
}

function logRequest(req, res, next) {
  req.id = randomUUID();
  const start = process.hrtime.bigint();
  res.setHeader('X-Request-Id', req.id);
  res.on('finish', () => log('info', 'request_completed', {
    requestId: req.id,
    method: req.method,
    route: req.route?.path || 'unmatched_or_static',
    status: res.statusCode,
    durationMs: Number(process.hrtime.bigint() - start) / 1e6
  }));
  next();
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  let failure = error;
  if (error.type === 'entity.parse.failed') {
    failure = new HttpError(400, 'INVALID_JSON', 'Send valid JSON.');
  } else if (error.status === 413) {
    failure = new HttpError(413, 'BODY_TOO_LARGE', 'The body limit is 4 KB.');
  } else if (error.status === 415) {
    failure = new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Send uncompressed application/json.');
  } else if (error instanceof URIError) {
    failure = new HttpError(400, 'INVALID_PATH', 'The URL contains an invalid path value.');
  } else if (!(error instanceof HttpError)) {
    log('error', 'request_failed', { requestId: req.id, type: error.name });
    failure = new HttpError(500, 'INTERNAL_ERROR', 'Something went wrong. Use the request ID to report this error.');
  }
  res.status(failure.status).json({
    error: { code: failure.code, message: failure.message, requestId: req.id }
  });
}

module.exports = { HttpError, log, logRequest, errorHandler };
