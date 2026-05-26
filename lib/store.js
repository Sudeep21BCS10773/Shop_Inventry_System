const fs = require("node:fs");
const path = require("node:path");

const DATA_PATH = path.join(__dirname, "..", "data", "store.json");

const DEFAULT_SETTINGS = {
  shopName: "My Cloth Shop",
  address: "Your Market Address",
  phone: "9999999999",
  upiId: "yourshop@upi",
  gstPercent: 5,
  currency: "INR",
  lowStockLevel: 5,
};

function round(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function readDb() {
  return JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
}

function writeDb(db) {
  fs.writeFileSync(DATA_PATH, `${JSON.stringify(db, null, 2)}\n`, "utf8");
}

function cleanPhone(phone) {
  return String(phone || "").replace(/\D/g, "").slice(-10);
}

function normalizeBarcode(value) {
  return String(value || "").trim().toUpperCase();
}

function nextInvoiceNumber(db) {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const count = db.sales.filter((sale) => sale.invoiceNumber.startsWith(`INV-${date}`)).length + 1;
  return `INV-${date}-${String(count).padStart(4, "0")}`;
}

function customerTier(lifetimeSpend) {
  if (lifetimeSpend >= 30000) return { name: "Platinum", percent: 8 };
  if (lifetimeSpend >= 15000) return { name: "Gold", percent: 5 };
  if (lifetimeSpend >= 5000) return { name: "Silver", percent: 3 };
  return { name: "New", percent: 0 };
}

function volumeDiscount(subtotal) {
  if (subtotal >= 10000) return 4;
  if (subtotal >= 5000) return 2;
  return 0;
}

function findCustomer(db, phone) {
  const normalized = cleanPhone(phone);
  return db.customers.find((customer) => customer.phone === normalized);
}

function calculateQuote(db, request) {
  if (!Array.isArray(request.items) || request.items.length === 0) {
    throw new Error("Add at least one product to make a bill.");
  }

  const lines = request.items.map((requested) => {
    const product = db.products.find((item) => item.id === requested.productId);
    const quantity = Number(requested.quantity);
    if (!product) throw new Error("A selected product no longer exists.");
    if (!Number.isInteger(quantity) || quantity < 1) throw new Error("Invalid product quantity.");
    if (quantity > product.stock) throw new Error(`Only ${product.stock} unit(s) available for ${product.name}.`);
    return {
      productId: product.id,
      barcode: product.barcode,
      name: product.name,
      category: product.category,
      quantity,
      price: product.price,
      total: round(product.price * quantity),
    };
  });

  const customer = request.customerPhone ? findCustomer(db, request.customerPhone) : null;
  const subtotal = round(lines.reduce((sum, line) => sum + line.total, 0));
  const tier = customer ? customerTier(customer.lifetimeSpend) : { name: "Guest", percent: 0 };
  const shoppingPercent = volumeDiscount(subtotal);
  const discountPercent = Math.min(tier.percent + shoppingPercent, 20);
  const discountAmount = round(subtotal * discountPercent / 100);
  const taxableAmount = round(subtotal - discountAmount);
  const gstAmount = round(taxableAmount * Number(db.settings.gstPercent || 0) / 100);
  const grandTotal = round(taxableAmount + gstAmount);

  return {
    lines,
    customer: customer || null,
    subtotal,
    tier,
    shoppingPercent,
    discountPercent,
    discountAmount,
    taxableAmount,
    gstPercent: Number(db.settings.gstPercent || 0),
    gstAmount,
    grandTotal,
  };
}

function listBootstrap() {
  const db = readDb();
  return {
    settings: db.settings,
    products: db.products,
    customers: db.customers,
    sales: db.sales.slice().reverse().slice(0, 30),
  };
}

function upsertProduct(input) {
  const db = readDb();
  const barcode = normalizeBarcode(input.barcode);
  const name = String(input.name || "").trim();
  const category = String(input.category || "").trim();
  const price = Number(input.price);
  const stock = Number(input.stock);
  if (!barcode || !name || !category) throw new Error("Barcode, product name and category are required.");
  if (!(price >= 0) || !Number.isInteger(stock) || stock < 0) throw new Error("Enter a valid price and stock.");

  const duplicate = db.products.find((product) => product.barcode === barcode && product.id !== input.id);
  if (duplicate) throw new Error("This barcode is already assigned to another product.");

  const existing = input.id && db.products.find((product) => product.id === input.id);
  if (existing) {
    Object.assign(existing, { barcode, name, category, price: round(price), stock });
  } else {
    db.products.push({
      id: `P${Date.now()}`,
      barcode,
      name,
      category,
      price: round(price),
      stock,
    });
  }
  writeDb(db);
  return db.products;
}

function registerCustomer(input) {
  const db = readDb();
  const phone = cleanPhone(input.phone);
  const name = String(input.name || "").trim();
  if (phone.length !== 10 || !name) throw new Error("Enter customer name and a valid 10-digit mobile number.");
  let customer = findCustomer(db, phone);
  if (customer) {
    customer.name = name;
  } else {
    customer = {
      id: `C${Date.now()}`,
      name,
      phone,
      joinedAt: new Date().toISOString(),
      lifetimeSpend: 0,
      visitCount: 0,
    };
    db.customers.push(customer);
  }
  writeDb(db);
  return customer;
}

function updateSettings(input) {
  const db = readDb();
  const gstPercent = Number(input.gstPercent);
  const lowStockLevel = Number(input.lowStockLevel);
  if (!String(input.shopName || "").trim() || !String(input.upiId || "").trim()) {
    throw new Error("Shop name and UPI ID are required.");
  }
  if (!(gstPercent >= 0 && gstPercent <= 100) || !Number.isInteger(lowStockLevel) || lowStockLevel < 0) {
    throw new Error("Enter valid GST and low-stock values.");
  }
  db.settings = {
    ...DEFAULT_SETTINGS,
    ...db.settings,
    shopName: String(input.shopName).trim(),
    address: String(input.address || "").trim(),
    phone: cleanPhone(input.phone),
    upiId: String(input.upiId).trim(),
    gstPercent,
    lowStockLevel,
  };
  writeDb(db);
  return db.settings;
}

function checkout(input) {
  const db = readDb();
  const quote = calculateQuote(db, input);
  const method = String(input.paymentMethod || "cash").toLowerCase();
  if (!["cash", "upi", "card"].includes(method)) throw new Error("Invalid payment method.");

  const sale = {
    id: `S${Date.now()}`,
    invoiceNumber: nextInvoiceNumber(db),
    date: new Date().toISOString(),
    customer: quote.customer ? {
      id: quote.customer.id,
      name: quote.customer.name,
      phone: quote.customer.phone,
    } : null,
    lines: quote.lines,
    subtotal: quote.subtotal,
    tier: quote.tier,
    shoppingPercent: quote.shoppingPercent,
    discountPercent: quote.discountPercent,
    discountAmount: quote.discountAmount,
    taxableAmount: quote.taxableAmount,
    gstPercent: quote.gstPercent,
    gstAmount: quote.gstAmount,
    grandTotal: quote.grandTotal,
    payment: {
      method,
      status: input.paymentStatus === "pending" ? "pending" : "paid",
      reference: String(input.paymentReference || "").trim(),
    },
  };

  sale.lines.forEach((line) => {
    const product = db.products.find((item) => item.id === line.productId);
    product.stock -= line.quantity;
  });

  if (quote.customer) {
    const customer = findCustomer(db, quote.customer.phone);
    customer.lifetimeSpend = round(customer.lifetimeSpend + sale.grandTotal);
    customer.visitCount += 1;
    customer.lastVisitAt = sale.date;
  }

  db.sales.push(sale);
  writeDb(db);
  return { sale, settings: db.settings };
}

function getInvoice(id) {
  const db = readDb();
  const sale = db.sales.find((item) => item.id === id);
  if (!sale) throw new Error("Invoice not found.");
  return { sale, settings: db.settings };
}

module.exports = {
  DATA_PATH,
  calculateQuote,
  checkout,
  cleanPhone,
  customerTier,
  getInvoice,
  listBootstrap,
  readDb,
  registerCustomer,
  updateSettings,
  upsertProduct,
  volumeDiscount,
};
