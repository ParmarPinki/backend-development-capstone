const { Product } = require('../models');

function productResponse(product) {
  const { _id, sku, name, category, description, pricePaise } = product;
  return { _id, sku, name, category, description, pricePaise, price: pricePaise / 100, currency: 'INR' };
}

async function list(req, res) {
  const filter = req.category ? { category: req.category } : {};
  const products = await Product.find(filter).sort({ name: 1, _id: 1 }).lean();
  res.json(products.map(productResponse));
}

module.exports = { list, productResponse };
