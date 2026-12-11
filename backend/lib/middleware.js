//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import _ from 'lodash-es'
import logger from './logger/index.js'
import morgan from 'morgan'
import httpErrors from 'http-errors'
import { STATUS_CODES } from 'http'

const { NotFound, InternalServerError, isHttpError } = httpErrors

const SENSITIVE_PARAMS = [
  'code',
  'state',
]
morgan.token('url', (req, res) => {
  const reqUrl = req.originalUrl || req.url
  try {
    // It's sufficient to use any valid base URL, since we only need a placeholder to correctly parse the path and query parameters.
    // We don't actually rely on or need the real domain for logging purposes.
    const safeBase = 'https://localhost'
    const url = new URL(reqUrl, safeBase)

    const searchParams = url.searchParams
    for (const param of SENSITIVE_PARAMS) {
      if (!searchParams.has(param)) {
        continue
      }
      searchParams.set(param, 'REDACTED')
    }

    return url.pathname + url.search
  } catch (err) {
    return reqUrl
  }
})

const formatCommon = morgan.compile(':remote-addr - :remote-user [:date[clf]] ":method :url HTTP/:http-version" :status :res[content-length]')

const requestLogger = morgan((tokens, req, res) => {
  if (!logger.isJson) {
    return formatCommon(tokens, req, res)
  }
  // build the record from the request and response, to avoid escaping a formatted line twice
  const status = Number(tokens.status(req, res))
  const contentLength = Number(tokens.res(req, res, 'content-length'))
  logger.access({
    remoteAddr: tokens['remote-addr'](req, res),
    remoteUser: tokens['remote-user'](req, res),
    method: tokens.method(req, res),
    url: tokens.url(req, res),
    httpVersion: tokens['http-version'](req, res),
    status: Number.isNaN(status) ? undefined : status,
    contentLength: Number.isNaN(contentLength) ? undefined : contentLength,
  })
}, logger)

function historyFallback (filename) {
  return (req, res, next) => {
    if (!_.includes(['GET', 'HEAD'], req.method) || !req.accepts('html')) {
      return next()
    }
    res.sendFile(filename, err => {
      if (err) {
        next(new InternalServerError(err.message))
      }
    })
  }
}

function notFound (req, res, next) {
  next(new NotFound('The server has not found anything matching the Request-URI'))
}

function errorToLocals (err, req) {
  const { message, name, stack } = err
  const details = req.app.get('env') !== 'production'
    ? { name, stack }
    : { name }
  let code = 500
  let reason = _.get(STATUS_CODES, [code])
  if (isHttpError(err)) {
    code = err.statusCode
    reason = _.get(STATUS_CODES, [code])
  }
  if (code < 100 || code >= 600) {
    code = 500
  }
  const status = code < 400 ? 'Success' : 'Failure'
  if (code >= 500) {
    logger.error(err.message, err.stack)
  }
  if (code === 401) {
    logger.warn('Authentication failed: %s - %s', err.name, err.message)
  }
  return { code, reason, message, status, details }
}

function sendError (err, req, res, next) {
  const locals = errorToLocals(err, req)
  res.status(locals.code).send(locals)
}

function renderError (err, req, res, next) {
  const locals = errorToLocals(err, req)

  res.format({
    json: () => res.status(locals.code).send(locals),
    default: () => res.status(locals.code).send(ErrorTemplate(locals)),
  })
}

function metricsRoute (prefix) {
  return (req, res, next) => {
    const path = req.route?.path ?? ''
    req.metricsRoute = prefix + path
    next()
  }
}

function escapeHtml (value) {
  return _.escape(String(value ?? ''))
}

function ErrorTemplate ({ reason, message, code, details }) {
  const stack = details?.stack
    ? `  <pre>${escapeHtml(details.stack)}</pre>\n`
    : ''

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-type" content="text/html; charset=utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'self'; connect-src 'self'; form-action 'self'; img-src data:; script-src 'self'; style-src 'unsafe-inline'">
  <meta content="origin" name="referrer">
  <title>${escapeHtml(reason)} &middot; Gardener</title>
  <style type="text/css" media="screen">
    body {
      padding: 50px;
      font: 14px "Lucida Grande", Helvetica, Arial, sans-serif;
    }
    a {
      color: #00B7FF;
    }
  </style>
  </head>
</head>
<body>
  <h1>${escapeHtml(message)}</h1>
  <h2>${escapeHtml(code)}</h2>
${stack}
</body>
</html>`
}

export {
  historyFallback,
  requestLogger,
  notFound,
  sendError,
  renderError,
  metricsRoute,
  ErrorTemplate,
}
