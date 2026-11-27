const mongoose = require('mongoose');
const { Product, CartItem, Favorite } = require('./models');
const catalog = require('./catalog.json');

async function connectDatabase(uri, seedCatalog = false) {
  mongoose.set('bufferCommands', false);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000, maxPoolSize: 20 });
  await Promise.all([Product.init(), CartItem.init(), Favorite.init()]);

  if (seedCatalog) {
    // Indexed upserts allow a redeploy to preserve existing catalog records.
    const operations = catalog.map(product => ({
      updateOne: {
        filter: { sku: product.sku },
        update: { $setOnInsert: product },
        upsert: true,
        timestamps: false
      }
    }));
    try {
      await Product.bulkWrite(operations, { ordered: false });
    } catch (error) {
      if (!error.writeErrors?.length || error.writeErrors.some(entry => entry.code !== 11000)) throw error;
      if (await Product.countDocuments({ sku: { $in: catalog.map(product => product.sku) } }) !== catalog.length) throw error;
    }
  }
}

module.exports = { connectDatabase };
