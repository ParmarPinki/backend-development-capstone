const { Product } = require('../models');
const { HttpError } = require('../middleware/http');
const { productResponse } = require('./products');

function selectionResponse(item, product) {
  const { _id, quantity, createdAt, updatedAt } = item;
  const result = { _id, productId: product._id, product: productResponse(product), createdAt, updatedAt };
  return quantity === undefined
    ? result
    : { ...result, quantity, lineTotalPaise: product.pricePaise * quantity };
}

function selections(Model) {
  const itemFilter = req => ({ owner: req.session.owner, product: req.productId });
  const missingItem = () => new HttpError(404, 'ITEM_NOT_FOUND', 'This item is not in your list.');

  async function list(req, res) {
    const items = await Model.find({ owner: req.session.owner })
      .sort({ createdAt: -1, _id: -1 }).populate('product').lean();
    res.json(items.filter(item => item.product).map(item => selectionResponse(item, item.product)));
  }

  async function add(req, res) {
    const product = await Product.findById(req.productId).lean();
    if (!product) throw new HttpError(404, 'PRODUCT_NOT_FOUND', 'No product exists for that ID.');
    const filter = itemFilter(req);
    const now = new Date();
    const fields = { expiresAt: req.session.expiresAt, createdAt: now, updatedAt: now };
    if (req.quantity !== undefined) fields.quantity = req.quantity;
    const upsert = () => Model.findOneAndUpdate(filter, { $setOnInsert: fields }, {
      upsert: true,
      returnDocument: 'after',
      includeResultMetadata: true,
      runValidators: true,
      timestamps: false
    }).lean();

    let result;
    try {
      result = await upsert();
    } catch (error) {
      // A concurrent insertion can win the unique index race. Retry the same idempotent write.
      if (error.code !== 11000) throw error;
      result = await upsert();
    }
    res.status(result.lastErrorObject.updatedExisting ? 200 : 201).json(selectionResponse(result.value, product));
  }

  async function update(req, res) {
    const product = await Product.findById(req.productId).lean();
    if (!product) throw missingItem();
    const item = await Model.findOneAndUpdate(itemFilter(req), { $set: { quantity: req.quantity } }, {
      returnDocument: 'after',
      runValidators: true
    }).lean();
    if (!item) throw missingItem();
    res.json(selectionResponse(item, product));
  }

  async function remove(req, res) {
    const result = await Model.deleteOne(itemFilter(req));
    if (!result.deletedCount) throw missingItem();
    res.status(204).end();
  }

  return { list, add, update, remove };
}

module.exports = { selections };
