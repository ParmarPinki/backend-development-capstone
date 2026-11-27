const { HttpError } = require('./http');
const { MAX_QUANTITY } = require('../models');

function invalid(message) {
  return new HttpError(400, 'INVALID_INPUT', message);
}

function category(req, res, next) {
  const value = req.params.category.trim().toLowerCase();
  if (value.length > 48 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) {
    throw invalid('Category must be a slug such as electronics or home-living.');
  }
  req.category = value;
  next();
}

function validateProductId(value) {
  if (typeof value !== 'string' || !/^[a-f0-9]{24}$/i.test(value)) {
    throw invalid('productId must be a 24-character hexadecimal string.');
  }
  return value.toLowerCase();
}

function productParam(req, res, next) {
  req.productId = validateProductId(req.params.productId);
  next();
}

function validateBody({ product = false, quantity = false, defaultQuantity = false }) {
  const allowed = [...(product ? ['productId'] : []), ...(quantity ? ['quantity'] : [])];
  return (req, res, next) => {
    if (!req.is('application/json')) {
      throw new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Use Content-Type application/json.');
    }
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body) ||
        Object.keys(body).some(key => !allowed.includes(key))) {
      throw invalid('Allowed JSON fields are ' + allowed.join(', ') + '.');
    }
    if (product) req.productId = validateProductId(body.productId);
    if (quantity) {
      const value = body.quantity === undefined && defaultQuantity ? 1 : body.quantity;
      if (!Number.isInteger(value) || value < 1 || value > MAX_QUANTITY) {
        throw invalid('quantity must be an integer from 1 to ' + MAX_QUANTITY + '.');
      }
      req.quantity = value;
    }
    next();
  };
}

module.exports = { category, productParam, validateBody };
