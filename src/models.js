const { Schema, model } = require('mongoose');
const MAX_QUANTITY = 99;

const productSchema = new Schema({
  sku: { type: String, required: true, unique: true },
  name: { type: String, required: true, trim: true },
  category: { type: String, required: true, match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ },
  description: { type: String, required: true },
  pricePaise: { type: Number, required: true, min: 0, validate: Number.isSafeInteger }
});
productSchema.index({ category: 1, name: 1, _id: 1 });
productSchema.index({ name: 1, _id: 1 });

function collectionSchema(fields = {}) {
  const schema = new Schema({
    owner: { type: String, required: true, immutable: true },
    product: { type: Schema.Types.ObjectId, ref: 'Product', required: true, immutable: true },
    expiresAt: { type: Date, required: true, expires: 0 },
    ...fields
  }, { timestamps: true });
  schema.index({ owner: 1, product: 1 }, { unique: true });
  schema.index({ owner: 1, createdAt: -1, _id: -1 });
  return schema;
}

const Product = model('Product', productSchema);
const CartItem = model('CartItem', collectionSchema({
  quantity: { type: Number, required: true, min: 1, max: MAX_QUANTITY, validate: Number.isInteger }
}));
const Favorite = model('Favorite', collectionSchema());

module.exports = { Product, CartItem, Favorite, MAX_QUANTITY };
