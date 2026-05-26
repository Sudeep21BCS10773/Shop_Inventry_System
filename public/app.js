const state = {
  settings: {},
  products: [],
  customers: [],
  sales: [],
  cart: [],
  quote: null,
  currentSale: null,
};

const $ = (selector) => document.querySelector(selector);
const money = (value) => `Rs ${Number(value || 0).toFixed(2)}`;
const h = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[char]));

async function request(url, options = {}) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const value = await response.json();
  if (!response.ok) throw new Error(value.error || "Request failed.");
  return value;
}

function toast(message, failure = false) {
  const el = $("#toast");
  el.textContent = message;
  el.className = failure ? "show error" : "show";
  window.clearTimeout(toast.timer);
  toast.timer = window.setTimeout(() => { el.className = ""; }, 3000);
}

async function load() {
  Object.assign(state, await request("/api/bootstrap"));
  $("#shop-title").textContent = state.settings.shopName;
  renderAll();
  populateSettings();
}

function renderAll() {
  renderCatalog();
  renderCustomerOptions();
  renderInventory();
  renderCustomers();
  renderSales();
  renderCart();
}

function productMatches(product) {
  const query = $("#product-search").value.trim().toLowerCase();
  return !query || `${product.name} ${product.category} ${product.barcode}`.toLowerCase().includes(query);
}

function renderCatalog() {
  const items = state.products.filter(productMatches);
  $("#catalog").innerHTML = items.length ? items.map((product) => `
    <button class="product-tile" data-add="${h(product.id)}" ${product.stock === 0 ? "disabled" : ""}>
      <strong>${h(product.name)}</strong>
      <small>${h(product.category)} | ${h(product.barcode)}</small>
      <span>${money(product.price)} <em>${product.stock} left</em></span>
    </button>`).join("") : `<p class="empty-state">No products found.</p>`;
}

function renderCustomerOptions() {
  const selected = $("#customer-select").value;
  $("#customer-select").innerHTML = `<option value="">Guest customer</option>${state.customers.map((customer) =>
    `<option value="${h(customer.phone)}">${h(customer.name)} - ${h(customer.phone)}</option>`).join("")}`;
  $("#customer-select").value = selected;
}

function addProduct(productId) {
  const product = state.products.find((item) => item.id === productId);
  if (!product || product.stock === 0) return toast("Product is out of stock.", true);
  const line = state.cart.find((item) => item.productId === productId);
  if (line && line.quantity >= product.stock) return toast("No more stock available for this item.", true);
  if (line) line.quantity += 1;
  else state.cart.push({ productId, quantity: 1 });
  renderCart();
}

function scanBarcode(barcode) {
  const product = state.products.find((item) => item.barcode.toUpperCase() === barcode.trim().toUpperCase());
  if (!product) return toast("Barcode not found. Add this item in Inventory first.", true);
  addProduct(product.id);
  $("#barcode-input").value = "";
}

async function renderCart() {
  const box = $("#cart-lines");
  if (!state.cart.length) {
    state.quote = null;
    box.className = "cart-lines empty-state";
    box.textContent = "Scan or select an item.";
    $("#totals").innerHTML = "";
    return;
  }
  box.className = "cart-lines";
  box.innerHTML = state.cart.map((line) => {
    const product = state.products.find((item) => item.id === line.productId);
    return `<div class="cart-line">
      <div><strong>${h(product.name)}</strong><small>${money(product.price)} each</small></div>
      <div class="qty">
        <button data-minus="${h(product.id)}">-</button><span>${line.quantity}</span><button data-add="${h(product.id)}">+</button>
      </div>
      <strong>${money(product.price * line.quantity)}</strong>
      <button class="remove" data-remove="${h(product.id)}">x</button>
    </div>`;
  }).join("");
  try {
    state.quote = await request("/api/quote", {
      method: "POST",
      body: JSON.stringify({ items: state.cart, customerPhone: $("#customer-select").value }),
    });
    renderTotals();
  } catch (error) {
    toast(error.message, true);
  }
}

function renderTotals() {
  const q = state.quote;
  const discountText = q.discountPercent
    ? `${q.discountPercent}% (${q.tier.name}${q.shoppingPercent ? " + big bill bonus" : ""})`
    : "No discount";
  $("#totals").innerHTML = `
    <div><span>Subtotal</span><strong>${money(q.subtotal)}</strong></div>
    <div class="saving"><span>Discount: ${h(discountText)}</span><strong>- ${money(q.discountAmount)}</strong></div>
    <div><span>GST (${q.gstPercent}%)</span><strong>${money(q.gstAmount)}</strong></div>
    <div class="grand"><span>Total Payable</span><strong>${money(q.grandTotal)}</strong></div>`;
}

function renderInventory() {
  const low = state.products.filter((item) => item.stock <= state.settings.lowStockLevel);
  $("#low-stock-badge").textContent = low.length ? `${low.length} low-stock alert(s)` : "Stock healthy";
  $("#low-stock-badge").className = low.length ? "badge warning" : "badge";
  $("#inventory-table").innerHTML = `<thead><tr><th>Barcode</th><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th></th></tr></thead>
    <tbody>${state.products.map((product) => `<tr class="${product.stock <= state.settings.lowStockLevel ? "low" : ""}">
      <td>${h(product.barcode)}</td><td>${h(product.name)}</td><td>${h(product.category)}</td>
      <td>${money(product.price)}</td><td>${product.stock}</td>
      <td><button data-edit-product="${h(product.id)}">Edit</button></td></tr>`).join("")}</tbody>`;
}

function tierFor(customer) {
  if (customer.lifetimeSpend >= 30000) return "Platinum (8%)";
  if (customer.lifetimeSpend >= 15000) return "Gold (5%)";
  if (customer.lifetimeSpend >= 5000) return "Silver (3%)";
  return "New";
}

function renderCustomers() {
  $("#customer-table").innerHTML = `<thead><tr><th>Customer</th><th>Mobile</th><th>Visits</th><th>Lifetime Spend</th><th>Tier</th></tr></thead><tbody>${
    state.customers.map((customer) => `<tr><td>${h(customer.name)}</td><td>${h(customer.phone)}</td>
      <td>${customer.visitCount}</td><td>${money(customer.lifetimeSpend)}</td><td>${tierFor(customer)}</td></tr>`).join("")
  }</tbody>`;
}

function renderSales() {
  const revenue = state.sales.reduce((sum, sale) => sum + sale.grandTotal, 0);
  const items = state.products.reduce((sum, product) => sum + product.stock, 0);
  $("#dashboard").innerHTML = `
    <div><span>Recent Revenue</span><strong>${money(revenue)}</strong></div>
    <div><span>Recent Bills</span><strong>${state.sales.length}</strong></div>
    <div><span>Products in Stock</span><strong>${items}</strong></div>`;
  $("#sales-table").innerHTML = `<thead><tr><th>Invoice</th><th>Date</th><th>Customer</th><th>Payment</th><th>Total</th><th></th></tr></thead><tbody>${
    state.sales.map((sale) => `<tr><td>${h(sale.invoiceNumber)}</td><td>${new Date(sale.date).toLocaleString()}</td>
      <td>${sale.customer ? h(sale.customer.name) : "Guest"}</td><td>${h(sale.payment.method.toUpperCase())}</td>
      <td>${money(sale.grandTotal)}</td><td><button data-invoice="${h(sale.id)}">View</button></td></tr>`).join("")
  }</tbody>`;
}

function populateSettings() {
  $("#setting-name").value = state.settings.shopName || "";
  $("#setting-address").value = state.settings.address || "";
  $("#setting-phone").value = state.settings.phone || "";
  $("#setting-upi").value = state.settings.upiId || "";
  $("#setting-gst").value = state.settings.gstPercent ?? 0;
  $("#setting-low").value = state.settings.lowStockLevel ?? 5;
}

function upiUri() {
  const params = new URLSearchParams({
    pa: state.settings.upiId,
    pn: state.settings.shopName,
    am: state.quote.grandTotal.toFixed(2),
    cu: "INR",
    tn: "Clothing purchase",
  });
  return `upi://pay?${params.toString()}`;
}

function showUpi() {
  const uri = upiUri();
  $("#upi-qr").src = `https://api.qrserver.com/v1/create-qr-code/?size=280x280&data=${encodeURIComponent(uri)}`;
  $("#upi-total").textContent = money(state.quote.grandTotal);
  $("#upi-id").textContent = `Pay to ${state.settings.upiId}`;
  $("#upi-link").href = uri;
  $("#upi-dialog").showModal();
}

async function completeSale() {
  if (!state.cart.length) return toast("Add products before completing a bill.", true);
  const method = $("#payment-method").value;
  if (method === "upi" && !$("#upi-dialog").open) return showUpi();
  try {
    const result = await request("/api/checkout", {
      method: "POST",
      body: JSON.stringify({
        items: state.cart,
        customerPhone: $("#customer-select").value,
        paymentMethod: method,
        paymentStatus: "paid",
        paymentReference: $("#payment-ref").value,
      }),
    });
    state.currentSale = result.sale;
    $("#upi-dialog").close();
    showInvoice(result.sale);
    state.cart = [];
    $("#payment-ref").value = "";
    Object.assign(state, await request("/api/bootstrap"));
    renderAll();
  } catch (error) {
    toast(error.message, true);
  }
}

function billMessage(sale) {
  const lines = sale.lines.map((line) => `${line.name} x${line.quantity}: ${money(line.total)}`).join("\n");
  return `${state.settings.shopName}\nInvoice: ${sale.invoiceNumber}\n${lines}\nSubtotal: ${money(sale.subtotal)}\nDiscount: -${money(sale.discountAmount)}\nGST: ${money(sale.gstAmount)}\nTotal Paid: ${money(sale.grandTotal)}\nPayment: ${sale.payment.method.toUpperCase()}\n\nThank you for shopping with us!`;
}

function showInvoice(sale) {
  state.currentSale = sale;
  $("#invoice-content").innerHTML = `
    <article class="invoice">
      <h2>${h(state.settings.shopName)}</h2>
      <p>${h(state.settings.address)}<br>Phone: ${h(state.settings.phone)}</p>
      <hr>
      <p><strong>${h(sale.invoiceNumber)}</strong><br>${new Date(sale.date).toLocaleString()}<br>
      Customer: ${sale.customer ? `${h(sale.customer.name)} (${h(sale.customer.phone)})` : "Guest"}</p>
      <table><tbody>${sale.lines.map((line) => `<tr><td>${h(line.name)} x ${line.quantity}</td><td>${money(line.total)}</td></tr>`).join("")}</tbody></table>
      <hr>
      <p class="invoice-total">Subtotal <strong>${money(sale.subtotal)}</strong><br>
      Discount (${sale.discountPercent}%) <strong>- ${money(sale.discountAmount)}</strong><br>
      GST (${sale.gstPercent}%) <strong>${money(sale.gstAmount)}</strong><br>
      Total <strong>${money(sale.grandTotal)}</strong></p>
      <p>Paid by ${h(sale.payment.method.toUpperCase())}${sale.payment.reference ? ` | Ref: ${h(sale.payment.reference)}` : ""}</p>
      <p class="center">Thank you. Visit again!</p>
    </article>`;
  $("#whatsapp-bill").disabled = !sale.customer;
  $("#whatsapp-bill").title = sale.customer ? "" : "Choose a registered customer to send a WhatsApp bill.";
  $("#invoice-dialog").showModal();
}

document.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.tab) {
    document.querySelectorAll(".tab, .panel").forEach((el) => el.classList.remove("active"));
    button.classList.add("active");
    $(`#${button.dataset.tab}`).classList.add("active");
  }
  if (button.dataset.add) addProduct(button.dataset.add);
  if (button.dataset.minus) {
    const line = state.cart.find((item) => item.productId === button.dataset.minus);
    if (line.quantity === 1) state.cart = state.cart.filter((item) => item !== line);
    else line.quantity -= 1;
    renderCart();
  }
  if (button.dataset.remove) {
    state.cart = state.cart.filter((item) => item.productId !== button.dataset.remove);
    renderCart();
  }
  if (button.dataset.editProduct) {
    const product = state.products.find((item) => item.id === button.dataset.editProduct);
    ["id", "barcode", "name", "category", "price", "stock"].forEach((key) => {
      $(`#product-${key}`).value = product[key];
    });
  }
  if (button.dataset.invoice) {
    const { sale } = await request(`/api/invoices/${button.dataset.invoice}`);
    showInvoice(sale);
  }
});

$("#barcode-input").addEventListener("keydown", (event) => {
  if (event.key === "Enter") scanBarcode(event.target.value);
});
$("#product-search").addEventListener("input", renderCatalog);
$("#customer-select").addEventListener("change", renderCart);
$("#clear-cart").addEventListener("click", () => { state.cart = []; renderCart(); });
$("#checkout").addEventListener("click", completeSale);
$("#upi-confirm").addEventListener("click", completeSale);
$("#upi-cancel").addEventListener("click", () => $("#upi-dialog").close());
$("#new-bill").addEventListener("click", () => $("#invoice-dialog").close());
$("#print-bill").addEventListener("click", () => window.print());
$("#whatsapp-bill").addEventListener("click", () => {
  if (!state.currentSale.customer) return;
  const number = `91${state.currentSale.customer.phone}`;
  window.open(`https://wa.me/${number}?text=${encodeURIComponent(billMessage(state.currentSale))}`, "_blank");
});

$("#product-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await request("/api/products", {
      method: "POST",
      body: JSON.stringify({
        id: $("#product-id").value || undefined,
        barcode: $("#product-barcode").value,
        name: $("#product-name").value,
        category: $("#product-category").value,
        price: $("#product-price").value,
        stock: Number($("#product-stock").value),
      }),
    });
    event.target.reset();
    Object.assign(state, await request("/api/bootstrap"));
    renderAll();
    toast("Product saved.");
  } catch (error) { toast(error.message, true); }
});

$("#customer-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const result = await request("/api/customers", {
      method: "POST",
      body: JSON.stringify({ name: $("#customer-name").value, phone: $("#customer-phone").value }),
    });
    event.target.reset();
    Object.assign(state, await request("/api/bootstrap"));
    renderAll();
    $("#customer-select").value = result.customer.phone;
    renderCart();
    toast("Customer registered and selected for billing.");
  } catch (error) { toast(error.message, true); }
});

$("#settings-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const result = await request("/api/settings", {
      method: "POST",
      body: JSON.stringify({
        shopName: $("#setting-name").value,
        address: $("#setting-address").value,
        phone: $("#setting-phone").value,
        upiId: $("#setting-upi").value,
        gstPercent: $("#setting-gst").value,
        lowStockLevel: Number($("#setting-low").value),
      }),
    });
    state.settings = result.settings;
    $("#shop-title").textContent = state.settings.shopName;
    renderInventory();
    toast("Shop and payment settings saved.");
  } catch (error) { toast(error.message, true); }
});

load().catch((error) => toast(error.message, true));
