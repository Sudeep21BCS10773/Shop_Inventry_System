const test = require("node:test");
const assert = require("node:assert/strict");
const { calculateQuote, customerTier, volumeDiscount } = require("../lib/store");

function database() {
  return {
    settings: { gstPercent: 5 },
    products: [
      { id: "P1", barcode: "A1", name: "Jeans", category: "Jeans", price: 2000, stock: 10 },
      { id: "P2", barcode: "A2", name: "Shirt", category: "Shirts", price: 1000, stock: 10 },
    ],
    customers: [
      { id: "C1", name: "Regular Buyer", phone: "9876543210", lifetimeSpend: 16000 },
    ],
  };
}

test("assigns customer loyalty tiers by historic shopping spend", () => {
  assert.deepEqual(customerTier(4999), { name: "New", percent: 0 });
  assert.deepEqual(customerTier(5000), { name: "Silver", percent: 3 });
  assert.deepEqual(customerTier(15000), { name: "Gold", percent: 5 });
  assert.deepEqual(customerTier(30000), { name: "Platinum", percent: 8 });
});

test("adds shopping-volume discount to the registered customer discount", () => {
  assert.equal(volumeDiscount(4999), 0);
  assert.equal(volumeDiscount(5000), 2);
  assert.equal(volumeDiscount(10000), 4);

  const quote = calculateQuote(database(), {
    customerPhone: "9876543210",
    items: [{ productId: "P1", quantity: 3 }],
  });
  assert.equal(quote.subtotal, 6000);
  assert.equal(quote.discountPercent, 7);
  assert.equal(quote.discountAmount, 420);
  assert.equal(quote.gstAmount, 279);
  assert.equal(quote.grandTotal, 5859);
});

test("does not allow billing above available stock", () => {
  assert.throws(() => calculateQuote(database(), {
    items: [{ productId: "P2", quantity: 11 }],
  }), /Only 10 unit/);
});
