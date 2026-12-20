// Restaurant and Food Services - frontend
// Sob data backend API theke ashe (/api/...), cart localStorage e thake.

let lang = localStorage.getItem("rfs-lang") || "bn";
let categories = [];
let menuItems = [];
let activeCategory = "all";
let cart = JSON.parse(localStorage.getItem("rfs-cart") || "[]"); // [{menuItemId, qty}]
let appliedVoucher = null;
let deliveryZones = [];
let favouriteIds = new Set();
let myPhone = localStorage.getItem("rfs-phone") || "";
let whatsappInfo = { number: "", enabled: false }; // GET /api/whatsapp/settings theke ashe

const STATUS_LABELS = {
  pending: "⏳ Pending / অপেক্ষমাণ",
  confirmed: "✅ Confirmed / নিশ্চিত",
  preparing: "👨‍🍳 Preparing / তৈরি হচ্ছে",
  on_the_way: "🛵 On the way / পথে আছে",
  delivered: "🎉 Delivered / পৌঁছে গেছে",
  cancelled: "❌ Cancelled / বাতিল"
};
const TRACK_STEPS = ["pending", "confirmed", "preparing", "on_the_way", "delivered"];

function taka(n) { return "৳" + Number(n).toLocaleString("en-IN"); }
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

async function api(path, options) {
  const res = await fetch(path, Object.assign({ headers: { "Content-Type": "application/json" } }, options || {}));
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || ("Error " + res.status));
  return data;
}

let toastTimer = null;
function toast(text) {
  const el = document.getElementById("toast");
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

// ---------- language ----------
function applyLang() {
  document.querySelectorAll("[data-bn]").forEach((el) => {
    el.textContent = lang === "bn" ? el.dataset.bn : el.dataset.en;
  });
  document.getElementById("langBtn").textContent = lang === "bn" ? "EN" : "বাংলা";
  localStorage.setItem("rfs-lang", lang);
}
function toggleLang() {
  lang = lang === "bn" ? "en" : "bn";
  applyLang();
  renderCategories();
  renderMenu();
}

// ---------- views ----------
function showView(name) {
  document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
  document.getElementById("view-" + name).classList.add("active");
  window.scrollTo({ top: 0, behavior: "smooth" });
  if (name === "cart") { renderCart(); loadUpsell(); loadSavedAddresses(); checkLoyaltyHint(); }
  if (name === "admin") loadAdmin();
  if (name === "delivery") loadDelivery();
  if (name === "account") loadPlans();
  if (name === "qr") loadTables();
}

// ---------- menu ----------
async function loadCategories() {
  categories = await api("/api/categories");
  renderCategories();
  const select = document.getElementById("amCategory");
  select.innerHTML = categories.map((c) =>
    `<option value="${c.id}">${c.icon} ${esc(c.nameEn)}</option>`).join("");
}

function renderCategories() {
  const bar = document.getElementById("categoryBar");
  const allBtn = `<button class="${activeCategory === "all" ? "active" : ""}" onclick="setCategory('all')">🍽️ ${lang === "bn" ? "সব খাবার" : "All Food"}</button>`;
  bar.innerHTML = allBtn + categories.map((c) =>
    `<button class="${String(activeCategory) === String(c.id) ? "active" : ""}" onclick="setCategory(${c.id})">${c.icon} ${esc(lang === "bn" ? c.nameBn : c.nameEn)}</button>`
  ).join("");
}

function setCategory(id) {
  activeCategory = id;
  renderCategories();
  loadMenu();
}

async function loadMenu() {
  const search = document.getElementById("searchBox").value.trim();
  const params = new URLSearchParams();
  if (activeCategory !== "all") params.set("category", activeCategory);
  if (search) params.set("search", search);
  try {
    menuItems = await api("/api/menu?" + params.toString());
  } catch (err) {
    document.getElementById("menuGrid").innerHTML =
      `<p class="empty">⚠️ Menu load hoy ni. Server cholche kina check korun.<br><small>${esc(err.message)}</small></p>`;
    return;
  }
  if (document.getElementById("vegOnly").checked) menuItems = menuItems.filter((m) => m.veg);
  const sort = document.getElementById("sortBox").value;
  if (sort === "low") menuItems.sort((a, b) => a.price - b.price);
  else if (sort === "high") menuItems.sort((a, b) => b.price - a.price);
  else menuItems.sort((a, b) => b.rating - a.rating);
  renderMenu();
}

function renderMenu() {
  const grid = document.getElementById("menuGrid");
  if (!menuItems.length) {
    grid.innerHTML = `<p class="empty">😔 ${lang === "bn" ? "এই নামে কোনো খাবার পাওয়া যায়নি। অন্য নামে খুঁজুন।" : "No food found. Try another search."}</p>`;
    return;
  }
  grid.innerHTML = menuItems.map((m) => {
    const off = m.oldPrice > m.price ? Math.round((m.oldPrice - m.price) / m.oldPrice * 100) : 0;
    return `
    <article class="food-card">
      <div class="food-art">${off ? `<span class="off">${off}% OFF</span>` : ""}${m.icon || "🍽️"}</div>
      <div class="food-body">
        <h3>${esc(m.nameEn)}</h3>
        <div class="bn">${esc(m.nameBn || "")}</div>
        <p class="desc">${esc(m.description || "")}</p>
        <div class="meta">
          <span>⭐ ${m.rating}</span><span>⏱️ ${m.timeMins} min</span>
          ${m.spicy ? "<span>🌶️ Spicy " + "🌶".repeat(m.spiceLevel || 1) + "</span>" : ""}${m.veg ? "<span>🥗 Veg</span>" : ""}
          ${m.isCombo ? "<span>🎁 COMBO</span>" : ""}
        </div>
        <div class="nutrition">🔥 ${m.calories || "-"} kcal · 💪 ${m.protein || "-"}g protein · ⚠️ Allergen: ${esc(m.allergens || "none known")}${m.comboItems ? "<br>🎁 " + esc(m.comboItems) : ""}</div>
        <div class="price-row">
          <div class="price">${taka(m.price)} ${m.oldPrice > m.price ? `<s>${taka(m.oldPrice)}</s>` : ""}</div>
          <span><button class="btn fav-btn" title="Favourite" onclick="toggleFavourite(${m.id})">${favouriteIds.has(m.id) ? "❤️" : "🤍"}</button>
          <button class="btn primary" onclick="addToCart(${m.id})">➕ ${lang === "bn" ? "কার্টে দিন" : "Add"}</button></span>
        </div>
      </div>
    </article>`;
  }).join("");
}

// ---------- cart ----------
function saveCart() {
  localStorage.setItem("rfs-cart", JSON.stringify(cart));
  document.getElementById("cartCount").textContent = cart.reduce((s, i) => s + i.qty, 0);
}

async function addToCart(menuItemId) {
  // menu list e na thakle (search filter) API theke khuje ni
  let item = menuItems.find((m) => m.id === menuItemId);
  if (!item) item = (await api("/api/menu")).find((m) => m.id === menuItemId);
  const row = cart.find((i) => i.menuItemId === menuItemId);
  if (row) row.qty++;
  else cart.push({ menuItemId, qty: 1, nameEn: item.nameEn, nameBn: item.nameBn, price: item.price, icon: item.icon });
  saveCart();
  toast("🛒 " + item.nameEn + (lang === "bn" ? " কার্টে যোগ হয়েছে" : " added to cart"));
}

function changeQty(menuItemId, delta) {
  const row = cart.find((i) => i.menuItemId === menuItemId);
  if (!row) return;
  row.qty += delta;
  if (row.qty <= 0) cart = cart.filter((i) => i.menuItemId !== menuItemId);
  saveCart();
  renderCart();
}

function cartSubtotal() { return cart.reduce((s, i) => s + i.price * i.qty, 0); }

function renderCart() {
  const box = document.getElementById("cartItems");
  if (!cart.length) {
    box.innerHTML = `<p class="empty">🛒 ${lang === "bn" ? "কার্ট খালি।" : "Cart is empty."}<br><br>
      <button class="btn primary" onclick="showView('home')">${lang === "bn" ? "মেনু দেখুন" : "See Menu"}</button></p>`;
  } else {
    box.innerHTML = cart.map((i) => `
      <div class="cart-row">
        <div>${i.icon || "🍽️"} <b>${esc(i.nameEn)}</b><br><small>${esc(i.nameBn || "")} · ${taka(i.price)}</small></div>
        <div class="qty-box">
          <button onclick="changeQty(${i.menuItemId},-1)">−</button><b>${i.qty}</b>
          <button onclick="changeQty(${i.menuItemId},1)">+</button>
        </div>
        <b>${taka(i.price * i.qty)}</b>
      </div>`).join("");
  }
  renderSummary();
}

function selectedZone() {
  const el = document.getElementById("coZone");
  return deliveryZones.find((z) => z.id === (el ? el.value : "")) || null;
}
function renderSummary() {
  const subtotal = cartSubtotal();
  const typeEl = document.getElementById("coOrderType");
  const orderType = typeEl ? typeEl.value : "delivery";
  const zone = selectedZone();
  let discount = 0, deliveryFee = 0;
  if (orderType === "delivery" && subtotal) {
    deliveryFee = zone ? (subtotal >= zone.freeAbove ? 0 : zone.fee) : 60;
  }
  if (appliedVoucher && subtotal >= appliedVoucher.minOrder) {
    discount = Math.round(subtotal * (appliedVoucher.discountPercent || 0) / 100);
    if (appliedVoucher.freeDelivery) deliveryFee = 0;
  }
  const redeemEl = document.getElementById("coRedeem");
  const redeem = redeemEl ? Math.max(0, Math.min(Number(redeemEl.value) || 0, Math.floor(subtotal * 0.2))) : 0;
  const tipEl = document.getElementById("coTip");
  const tip = tipEl ? Number(tipEl.value) || 0 : 0;
  const progress = document.getElementById("freeProgress");
  if (progress) {
    if (orderType === "delivery" && zone && subtotal && subtotal < zone.freeAbove) {
      const pct = Math.min(100, Math.round(subtotal / zone.freeAbove * 100));
      progress.innerHTML = `<div class="free-progress"><small>🛵 Aro <b>${taka(zone.freeAbove - subtotal)}</b> order korlei ${esc(zone.nameEn)} zone e delivery FREE!</small>
        <div class="progress-bar"><i style="width:${pct}%"></i></div></div>`;
    } else if (orderType === "delivery" && zone && subtotal) {
      progress.innerHTML = `<div class="free-progress ok">🎉 Free delivery peye gechen (${esc(zone.nameEn)})!</div>`;
    } else progress.innerHTML = "";
  }
  document.getElementById("cartSummary").innerHTML = `
    <div><span>Subtotal / মোট খাবার</span><b>${taka(subtotal)}</b></div>
    <div><span>${orderType === "delivery" ? "Delivery" + (zone ? " (" + esc(zone.nameEn) + ")" : "") : orderType === "pickup" ? "Pickup" : "Dine-in"}</span><b>${deliveryFee ? taka(deliveryFee) : "FREE"}</b></div>
    ${discount ? `<div><span>Voucher discount (${esc(appliedVoucher.code)})</span><b style="color:#15803d">−${taka(discount)}</b></div>` : ""}
    ${redeem ? `<div><span>⭐ Loyalty redeem (${redeem} point)</span><b style="color:#15803d">−${taka(redeem)}</b></div>` : ""}
    ${tip ? `<div><span>🛵 Rider tip</span><b>${taka(tip)}</b></div>` : ""}
    <div class="total"><span>Total / সর্বমোট</span><span>${taka(subtotal + deliveryFee - discount - redeem + tip)}</span></div>
    <small>⭐ Ei order e pray ${Math.floor((subtotal + deliveryFee - discount - redeem + tip) / 10)} loyalty point paben (paid/delivered hole)</small>`;
}
function orderTypeChanged() {
  const type = document.getElementById("coOrderType").value;
  document.getElementById("zoneWrap").style.display = type === "delivery" ? "" : "none";
  document.getElementById("tableWrap").style.display = type === "dine_in" ? "" : "none";
  document.getElementById("coAddress").required = type === "delivery";
  renderSummary();
}
async function loadUpsell() {
  const box = document.getElementById("upsellBox");
  if (!box || !cart.length) { if (box) box.innerHTML = ""; return; }
  try {
    const items = await api("/api/upsell?exclude=" + cart.map((i) => i.menuItemId).join(","));
    box.innerHTML = items.length ? `<div class="upsell"><b>😋 Shate egulo nile kemon hoy?</b>
      ${items.map((m) => `<div class="cart-row"><span>${m.icon} ${esc(m.nameEn)} <small>${taka(m.price)}</small></span>
        <button class="btn small primary" onclick="addToCart(${m.id}).then(()=>{renderCart();loadUpsell();})">➕ Add</button></div>`).join("")}</div>` : "";
  } catch (e) { box.innerHTML = ""; }
}

async function applyVoucher() {
  const code = document.getElementById("voucherCode").value.trim().toUpperCase();
  const msg = document.getElementById("voucherMsg");
  if (!code) { msg.className = "msg err"; msg.textContent = "Voucher code likhun."; return; }
  try {
    const vouchers = await api("/api/vouchers");
    const voucher = vouchers.find((v) => v.code === code);
    if (!voucher) throw new Error("Voucher code thik na.");
    if (cartSubtotal() < voucher.minOrder) throw new Error("Ei voucher er jonno minimum order " + taka(voucher.minOrder));
    appliedVoucher = voucher;
    msg.className = "msg ok";
    msg.textContent = "🎉 Voucher apply hoyeche: " + code;
  } catch (err) {
    appliedVoucher = null;
    msg.className = "msg err";
    msg.textContent = "⚠️ " + err.message;
  }
  renderSummary();
}

// payment gateway onujayi info text
const GATEWAY_LABELS = {
  cod: "Cash on Delivery", sslcommerz: "SSLCommerz", bkash: "bKash",
  nagad: "Nagad", stripe: "Stripe"
};
document.querySelectorAll('input[name="pay"]').forEach((radio) => {
  radio.addEventListener("change", () => {
    const box = document.getElementById("payExtra");
    const value = document.querySelector('input[name="pay"]:checked').value;
    if (value === "cod") { box.innerHTML = ""; return; }
    box.innerHTML = `<p class="sandbox-banner">🔐 Order er por ${GATEWAY_LABELS[value]} gateway checkout khulbe.
      Sandbox mode e real taka katbe na — test kore dekhte parben.</p>`;
  });
});

async function loadGatewayOptions() {
  try {
    const gateways = await api("/api/payments/gateways");
    document.querySelectorAll("[data-gw-mode]").forEach((el) => {
      const gw = gateways.find((g) => g.id === el.dataset.gwMode);
      if (!gw) {
        el.textContent = "OFF";
        const radio = document.querySelector(`input[name="pay"][value="${el.dataset.gwMode}"]`);
        if (radio) radio.disabled = true;
        return;
      }
      el.textContent = gw.mode === "live" ? "LIVE" : "SANDBOX";
      el.classList.toggle("live", gw.mode === "live");
    });
  } catch (e) { /* server na cholle badge khali thakbe */ }
}

async function placeOrder(event) {
  event.preventDefault();
  const msg = document.getElementById("orderMsg");
  if (!cart.length) { msg.className = "msg err"; msg.textContent = "⚠️ Cart khali. Age khabar add korun."; return; }
  const body = {
    customerName: document.getElementById("coName").value.trim(),
    phone: document.getElementById("coPhone").value.trim(),
    address: document.getElementById("coAddress").value.trim(),
    note: document.getElementById("coNote").value.trim(),
    paymentMethod: document.querySelector('input[name="pay"]:checked').value,
    voucherCode: appliedVoucher ? appliedVoucher.code : "",
    orderType: document.getElementById("coOrderType").value,
    zoneId: document.getElementById("coZone").value,
    scheduledFor: document.getElementById("coScheduled").value ? new Date(document.getElementById("coScheduled").value).toISOString() : "",
    tableNo: Number(document.getElementById("coTableNo").value) || null,
    redeemPoints: Number(document.getElementById("coRedeem").value) || 0,
    referralCode: document.getElementById("coReferral").value.trim(),
    tip: Number(document.getElementById("coTip").value) || 0,
    items: cart.map((i) => ({ menuItemId: i.menuItemId, qty: i.qty }))
  };
  try {
    const order = await api("/api/orders", { method: "POST", body: JSON.stringify(body) });
    myPhone = body.phone; localStorage.setItem("rfs-phone", myPhone);
    cart = []; appliedVoucher = null;
    document.getElementById("voucherCode").value = "";
    saveCart(); renderCart();
    if (body.paymentMethod === "cod") {
      msg.className = "msg ok";
      msg.innerHTML = `🎉 Order hoye geche! Order ID: <b>${order.id}</b> · Total ${taka(order.total)}<br>
        💵 Cash on Delivery — khabar peye taka din. ⏱️ ETA pray ${order.etaMins} min${order.scheduledFor ? " (scheduled)" : ""}.<br>
        <button class="btn primary small" onclick="goTrack('${order.id}')">📦 Order track korun</button>
        <button class="btn whatsapp small" onclick="sendOrderWhatsApp('${order.id}')">💬 WhatsApp-e pathao</button>`;
      toast("🎉 Order " + order.id + " confirmed!");
    } else {
      msg.className = "msg ok";
      msg.innerHTML = `✅ Order <b>${order.id}</b> toiri. Ekhon ${GATEWAY_LABELS[body.paymentMethod]} payment page e nicchi...`;
      await startGatewayPayment(order.id, body.paymentMethod);
    }
  } catch (err) {
    msg.className = "msg err";
    msg.textContent = "⚠️ " + err.message;
  }
}

function goTrack(orderId) {
  showView("track");
  document.getElementById("trackId").value = orderId;
  document.getElementById("trackPhone").value = "";
  trackOrder();
}


// ---------- v1.3 WhatsApp ----------
const WA_UNSET_TEXT = "Admin Panel theke WhatsApp number bosao. Admin > WhatsApp Settings e restaurant er WhatsApp number save korun, tarpor WhatsApp button kaj korbe.";
async function loadWhatsAppInfo() {
  try {
    whatsappInfo = await api("/api/whatsapp/settings");
  } catch (e) { whatsappInfo = { number: "", enabled: false }; }
  const btn = document.getElementById("waFloat");
  if (btn) {
    btn.classList.toggle("unset", !whatsappInfo.number);
    btn.title = whatsappInfo.number
      ? "WhatsApp e message korun: +" + whatsappInfo.number
      : WA_UNSET_TEXT;
  }
  return whatsappInfo;
}
function whatsappGuard(msgEl) {
  if (whatsappInfo.number && whatsappInfo.enabled) return true;
  const text = "⚠️ " + WA_UNSET_TEXT;
  if (msgEl) { msgEl.className = "msg err"; msgEl.textContent = text; }
  toast(text);
  return false;
}
async function openWhatsAppChat() {
  await loadWhatsAppInfo();
  if (!whatsappGuard(null)) return;
  const text = encodeURIComponent("Assalamu alaikum Kasba Kitchen! Ami khabar order / jante chai.");
  window.open("https://wa.me/" + whatsappInfo.number + "?text=" + text, "_blank");
}
async function openWhatsAppUrl(path, body, msgEl) {
  await loadWhatsAppInfo();
  if (!whatsappGuard(msgEl)) return false;
  try {
    const result = await api(path, { method: "POST", body: JSON.stringify(body) });
    window.open(result.url, "_blank");
    return true;
  } catch (err) {
    if (msgEl) { msgEl.className = "msg err"; msgEl.textContent = "⚠️ " + err.message; }
    else toast("⚠️ " + err.message);
    return false;
  }
}
async function orderOnWhatsApp() {
  const msg = document.getElementById("orderMsg");
  if (!cart.length) { msg.className = "msg err"; msg.textContent = "⚠️ Cart khali. Age khabar add korun."; return; }
  const body = {
    customerName: document.getElementById("coName").value.trim(),
    phone: document.getElementById("coPhone").value.trim(),
    address: document.getElementById("coAddress").value.trim(),
    note: document.getElementById("coNote").value.trim(),
    paymentMethod: document.querySelector('input[name="pay"]:checked').value,
    voucherCode: appliedVoucher ? appliedVoucher.code : "",
    orderType: document.getElementById("coOrderType").value,
    zoneId: document.getElementById("coZone").value,
    scheduledFor: document.getElementById("coScheduled").value ? new Date(document.getElementById("coScheduled").value).toISOString() : "",
    tableNo: Number(document.getElementById("coTableNo").value) || null,
    tip: Number(document.getElementById("coTip").value) || 0,
    items: cart.map((i) => ({ menuItemId: i.menuItemId, qty: i.qty }))
  };
  if (!body.customerName || !body.phone || (body.orderType === "delivery" && !body.address)) {
    msg.className = "msg err";
    msg.textContent = "⚠️ WhatsApp order er jonno name, phone" + (body.orderType === "delivery" ? " ar address" : "") + " lagbe.";
    return;
  }
  if (await openWhatsAppUrl("/api/whatsapp/order-message", body, msg)) {
    msg.className = "msg ok";
    msg.textContent = "💬 WhatsApp khuleche — message ta check kore Send chap din. Restaurant confirm korlei order shuru hobe.";
  }
}
function sendOrderWhatsApp(orderId) {
  openWhatsAppUrl("/api/whatsapp/order-message", { orderId }, document.getElementById("orderMsg"));
}
function whatsappHelp(orderId) {
  openWhatsAppUrl("/api/whatsapp/help-message", { orderId }, null);
}
async function reservationOnWhatsApp() {
  const msg = document.getElementById("rsvMsg");
  const body = {
    customerName: document.getElementById("rsvName").value.trim(),
    phone: document.getElementById("rsvPhone").value.trim(),
    date: document.getElementById("rsvDate").value,
    time: document.getElementById("rsvTime").value,
    guests: Number(document.getElementById("rsvGuests").value),
    tableType: document.getElementById("rsvTable").value,
    note: document.getElementById("rsvNote").value.trim()
  };
  if (!body.customerName || !body.phone || !body.date || !body.time) {
    msg.className = "msg err"; msg.textContent = "⚠️ Name, phone, date ar time lagbe."; return;
  }
  if (await openWhatsAppUrl("/api/whatsapp/reservation-message", body, msg)) {
    msg.className = "msg ok";
    msg.textContent = "💬 WhatsApp khuleche — booking message ta Send chap din.";
  }
}
function sendReservationWhatsApp(reservationId) {
  openWhatsAppUrl("/api/whatsapp/reservation-message", { reservationId }, document.getElementById("rsvMsg"));
}
const WA_TEMPLATE_LABELS = {
  order_confirmed: "✅ Order Confirmed", preparing: "👨‍🍳 Preparing",
  on_the_way: "🛵 On the way", delivered: "🎉 Delivered", reservation: "🪑 Reservation"
};
async function loadWhatsAppSettings() {
  const box = document.getElementById("whatsappSettings");
  if (!box) return;
  try {
    const s = await api("/api/admin/whatsapp-settings");
    box.innerHTML = `
      <div class="grid2">
        <label>Restaurant WhatsApp Number *
          <input id="waNumber" placeholder="+8801XXXXXXXXX" value="${s.number ? "+" + esc(s.number) : ""}">
          <small>${s.configured ? "✅ Number bosano ache: +" + esc(s.number) : "⚠️ Ekhono number bosano nai — bosalei WhatsApp button gulo kaj korbe."}</small>
        </label>
        <label class="check"><input type="checkbox" id="waEnabled" ${s.enabled ? "checked" : ""}> WhatsApp on (floating button + order button dekhabe)</label>
      </div>
      <h4>Message Template <small>({orderId} {name} {total} {eta} {payment} {reservationId} {date} {time} {guests} likhle auto boshe jabe)</small></h4>
      ${s.templateKeys.map((key) => `
        <label>${WA_TEMPLATE_LABELS[key] || key}
          <textarea class="wa-template" id="wa-tpl-${key}">${esc(s.templates[key] || "")}</textarea>
        </label>`).join("")}
      <button class="btn whatsapp" onclick="saveWhatsAppSettings()">💾 WhatsApp setting save korun</button>`;
  } catch (err) {
    box.innerHTML = `<p class="msg err">⚠️ ${esc(err.message)}</p>`;
  }
}
async function saveWhatsAppSettings() {
  const msg = document.getElementById("whatsappSettingsMsg");
  const templates = {};
  Object.keys(WA_TEMPLATE_LABELS).forEach((key) => {
    templates[key] = document.getElementById("wa-tpl-" + key).value.trim();
  });
  try {
    const result = await api("/api/admin/whatsapp-settings", { method: "PUT", body: JSON.stringify({
      enabled: document.getElementById("waEnabled").checked,
      number: document.getElementById("waNumber").value.trim(),
      templates
    }) });
    msg.className = "msg ok";
    msg.textContent = "✅ " + result.message;
    loadWhatsAppSettings();
    loadWhatsAppInfo();
  } catch (err) {
    msg.className = "msg err";
    msg.textContent = "⚠️ " + err.message;
  }
}

// ---------- tracking ----------
function orderHtml(order) {
  const stepIndex = TRACK_STEPS.indexOf(order.status);
  const steps = order.status === "cancelled"
    ? `<p class="msg err">❌ Ei order cancel hoyeche.</p>`
    : `<div class="steps">${TRACK_STEPS.map((s, i) =>
        `<div class="step ${i <= stepIndex ? "done" : ""}"><i>${i <= stepIndex ? "✓" : i + 1}</i>${STATUS_LABELS[s].split(" ")[1] || s}</div>`).join("")}</div>`;
  return `
  <div class="order-box">
    <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px">
      <b>${order.id}</b>
      <span class="status-pill ${order.status}">${STATUS_LABELS[order.status] || order.status}</span>
    </div>
    ${steps}
    <p>${order.items.map((i) => `${esc(i.nameEn)} × ${i.qty}`).join(", ")}</p>
    <p><small>👤 ${esc(order.customerName)} · 📱 ${esc(order.phone)}<br>📍 ${esc(order.address)}<br>
    💳 ${esc(GATEWAY_LABELS[order.paymentMethod] || order.paymentMethod)} (${esc(order.paymentStatus)}) · Total <b>${taka(order.total)}</b>
    ${order.lastPayment ? `<br>🧾 Transaction ID: <b>${esc(order.lastPayment.tranId)}</b> (${esc(order.lastPayment.gateway)} · ${esc(order.lastPayment.status)} · ${esc(order.lastPayment.mode)})` : ""}
    ${["unpaid", "failed"].includes(order.paymentStatus) && order.status !== "cancelled"
      ? `<br><button class="btn primary small" onclick="retryPayment('${order.id}')">💳 Pay Now — payment abar korun</button>` : ""}
    ${order.rider ? `<br>🛵 Rider: <b>${esc(order.rider.name)}</b> · ${esc(order.rider.phone)}` : ""}
    <br>${order.orderType === "dine_in" ? "🍽️ Dine-in Table " + order.tableNo : order.orderType === "pickup" ? "🥡 Pickup" : "🛵 Delivery" + (order.zoneName ? " · " + esc(order.zoneName) : "")}
    ${order.scheduledFor ? "<br>⏰ Scheduled: " + new Date(order.scheduledFor).toLocaleString() : ""}
    ${order.etaMins !== null && order.etaMins !== undefined ? "<br>⏱️ ETA: pray <b>" + order.etaMins + " min</b>" : ""}
    ${order.tip ? "<br>🛵 Rider tip: " + taka(order.tip) : ""}
    ${order.loyaltyEarnedPoints ? "<br>⭐ Loyalty point peyechen: " + order.loyaltyEarnedPoints : ""}
    <br><button class="btn small" onclick="reorderOrder('${order.id}')">🔁 Abar order korun (Reorder)</button>
    <button class="btn whatsapp small" onclick="whatsappHelp('${order.id}')">💬 WhatsApp-e janun</button>
    <button class="btn whatsapp small" onclick="sendOrderWhatsApp('${order.id}')">💬 WhatsApp-e pathao</button>
    ${!["delivered", "cancelled"].includes(order.status) ? `<button class="btn small" onclick="addTip('${order.id}')">🛵 Rider tip ৳30</button>` : ""}
    <br>🕐 ${new Date(order.createdAt).toLocaleString()}</small></p>
  </div>`;
}

async function trackOrder(event) {
  if (event) event.preventDefault();
  const id = document.getElementById("trackId").value.trim();
  const phone = document.getElementById("trackPhone").value.trim();
  const box = document.getElementById("trackResult");
  try {
    if (id) {
      const order = await api("/api/orders/" + encodeURIComponent(id));
      box.innerHTML = orderHtml(order);
    } else if (phone) {
      const orders = await api("/api/orders?phone=" + encodeURIComponent(phone));
      box.innerHTML = orders.length ? orders.map(orderHtml).join("")
        : `<p class="empty">Ei phone number e kono order paoa jayni.</p>`;
    } else {
      box.innerHTML = `<p class="msg err">Order ID othoba phone number din.</p>`;
    }
  } catch (err) {
    box.innerHTML = `<p class="msg err">⚠️ ${esc(err.message)}</p>`;
  }
}

// ---------- reservation ----------
async function bookTable(event) {
  event.preventDefault();
  const msg = document.getElementById("rsvMsg");
  const body = {
    customerName: document.getElementById("rsvName").value.trim(),
    phone: document.getElementById("rsvPhone").value.trim(),
    date: document.getElementById("rsvDate").value,
    time: document.getElementById("rsvTime").value,
    guests: Number(document.getElementById("rsvGuests").value),
    tableType: document.getElementById("rsvTable").value,
    note: document.getElementById("rsvNote").value.trim()
  };
  try {
    const rsv = await api("/api/reservations", { method: "POST", body: JSON.stringify(body) });
    msg.className = "msg ok";
    msg.innerHTML = `🎉 Table book hoyeche! Booking ID: <b>${rsv.id}</b><br>
      ${esc(rsv.date)} · ${esc(rsv.time)} · ${rsv.guests} jon · ${esc(rsv.tableType)}<br>
      <button class="btn whatsapp small" onclick="sendReservationWhatsApp('${rsv.id}')">💬 WhatsApp-e pathao</button>`;
    event.target.reset();
    document.getElementById("rsvGuests").value = 4;
  } catch (err) {
    msg.className = "msg err";
    msg.textContent = "⚠️ " + err.message;
  }
}

// ---------- reviews ----------
async function loadReviews() {
  try {
    const reviews = await api("/api/reviews");
    document.getElementById("reviewList").innerHTML = reviews.length
      ? reviews.slice(0, 6).map((r) =>
          `<div class="review">${"⭐".repeat(r.rating)} <b>${esc(r.customerName)}</b> — ${esc(r.comment)}</div>`).join("")
      : `<p class="empty">Ekhono kono review nai. Prothom review apni din!</p>`;
  } catch (e) { /* server na cholle chup thaki */ }
}

async function submitReview(event) {
  event.preventDefault();
  try {
    await api("/api/reviews", {
      method: "POST",
      body: JSON.stringify({
        customerName: document.getElementById("reviewName").value.trim(),
        rating: Number(document.getElementById("reviewRating").value),
        comment: document.getElementById("reviewComment").value.trim()
      })
    });
    event.target.reset();
    loadReviews();
loadZones();
loadOffers();
loadFavourites();
if (myPhone) document.getElementById("coPhone").value = myPhone;
document.getElementById("coPhone").addEventListener("change", () => { checkLoyaltyHint(); loadSavedAddresses(); });
const tableParam = new URLSearchParams(location.search).get("table");
if (tableParam) { showView("qr"); }
loadGatewayOptions();
    toast("⭐ Dhonnobad! Review post hoyeche.");
  } catch (err) { toast("⚠️ " + err.message); }
}

// ---------- admin ----------
async function loadAdmin() {
  try {
    const [stats, orders, menu, reservations] = await Promise.all([
      api("/api/admin/stats"), api("/api/admin/orders"),
      api("/api/admin/menu"), api("/api/reservations")
    ]);
    document.getElementById("statsGrid").innerHTML = `
      <div class="stat"><b>${stats.totalOrders}</b>Total Orders</div>
      <div class="stat"><b>${taka(stats.totalSales)}</b>Sales (delivered)</div>
      <div class="stat"><b>${stats.todayOrders}</b>Today's Orders</div>
      <div class="stat"><b>${stats.pendingOrders}</b>Pending</div>
      <div class="stat"><b>${stats.totalCustomers}</b>Customers</div>
      <div class="stat"><b>${stats.totalMenuItems}</b>Menu Items</div>
      <div class="stat"><b>${stats.totalReservations}</b>Reservations</div>
      <div class="stat"><b>${stats.availableRiders}</b>Riders Available</div>`;

    document.getElementById("adminOrders").innerHTML = orders.length ? `
      <table><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th></tr>
      ${orders.map((o) => `<tr>
        <td><b>${o.id}</b><br><small>${new Date(o.createdAt).toLocaleString()}</small></td>
        <td>${esc(o.customerName)}<br><small>${esc(o.phone)}<br>${esc(o.address)}</small></td>
        <td>${o.items.map((i) => esc(i.nameEn) + " ×" + i.qty).join("<br>")}</td>
        <td><b>${taka(o.total)}</b></td>
        <td>${esc(o.paymentMethod)}<br><small>${esc(o.paymentStatus)}</small></td>
        <td><select onchange="changeOrderStatus('${o.id}', this.value)">
          ${Object.keys(STATUS_LABELS).map((s) =>
            `<option value="${s}" ${o.status === s ? "selected" : ""}>${STATUS_LABELS[s]}</option>`).join("")}
        </select></td>
      </tr>`).join("")}</table>`
      : `<p class="empty">Ekhono kono order nai.</p>`;

    document.getElementById("adminMenuList").innerHTML = menu.map((m) => `
      <div class="admin-menu-row">
        <span>${m.icon || "🍽️"} <b>${esc(m.nameEn)}</b><br><small>${esc(m.nameBn || "")}</small></span>
        <span>
          ৳<input type="number" value="${m.price}" id="price-${m.id}">
          <button class="btn small" onclick="saveMenuPrice(${m.id})">Save</button>
          <button class="btn small ${m.available === false ? "primary" : ""}" onclick="toggleMenuItem(${m.id}, ${m.available === false})">
            ${m.available === false ? "▶ On korun" : "⏸ Off korun"}</button>
          <button class="btn small danger" onclick="deleteMenuItem(${m.id})">🗑</button>
        </span>
      </div>`).join("");

    document.getElementById("adminReservations").innerHTML = reservations.length ? `
      <table><tr><th>Booking</th><th>Customer</th><th>Date & Time</th><th>Guests</th><th>Table</th><th>Status</th></tr>
      ${reservations.map((r) => `<tr>
        <td><b>${r.id}</b></td>
        <td>${esc(r.customerName)}<br><small>${esc(r.phone)}</small></td>
        <td>${esc(r.date)} ${esc(r.time)}</td><td>${r.guests}</td><td>${esc(r.tableType)}</td>
        <td><select onchange="changeReservationStatus('${r.id}', this.value)">
          ${["booked", "confirmed", "completed", "cancelled"].map((s) =>
            `<option value="${s}" ${r.status === s ? "selected" : ""}>${s}</option>`).join("")}
        </select></td>
      </tr>`).join("")}</table>`
      : `<p class="empty">Ekhono kono reservation nai.</p>`;
    loadAdminPayments();
    loadGatewaySettings();
    loadAdminAnalytics();
    loadWhatsAppSettings();
  } catch (err) {
    toast("⚠️ Admin load failed: " + err.message);
  }
}

async function changeOrderStatus(orderId, status) {
  try {
    await api("/api/orders/" + orderId + "/status", { method: "PATCH", body: JSON.stringify({ status }) });
    toast(orderId + " → " + STATUS_LABELS[status]);
    loadAdmin();
  } catch (err) { toast("⚠️ " + err.message); }
}

async function changeReservationStatus(id, status) {
  try {
    await api("/api/reservations/" + id + "/status", { method: "PATCH", body: JSON.stringify({ status }) });
    toast(id + " → " + status);
  } catch (err) { toast("⚠️ " + err.message); }
}

async function addMenuItem(event) {
  event.preventDefault();
  const msg = document.getElementById("adminMenuMsg");
  try {
    const item = await api("/api/admin/menu", {
      method: "POST",
      body: JSON.stringify({
        nameEn: document.getElementById("amNameEn").value.trim(),
        nameBn: document.getElementById("amNameBn").value.trim(),
        price: Number(document.getElementById("amPrice").value),
        oldPrice: Number(document.getElementById("amOldPrice").value) || 0,
        categoryId: Number(document.getElementById("amCategory").value),
        icon: document.getElementById("amIcon").value.trim() || "🍽️",
        description: document.getElementById("amDesc").value.trim(),
        spicy: document.getElementById("amSpicy").checked,
        veg: document.getElementById("amVeg").checked
      })
    });
    msg.className = "msg ok";
    msg.textContent = "✅ " + item.nameEn + " menu te add hoyeche.";
    event.target.reset();
    loadAdmin(); loadMenu();
  } catch (err) {
    msg.className = "msg err";
    msg.textContent = "⚠️ " + err.message;
  }
}

async function saveMenuPrice(id) {
  const price = Number(document.getElementById("price-" + id).value);
  try {
    await api("/api/admin/menu/" + id, { method: "PATCH", body: JSON.stringify({ price }) });
    toast("💰 Price update hoyeche: " + taka(price));
    loadMenu();
  } catch (err) { toast("⚠️ " + err.message); }
}

async function toggleMenuItem(id, makeAvailable) {
  try {
    await api("/api/admin/menu/" + id, { method: "PATCH", body: JSON.stringify({ available: makeAvailable }) });
    toast(makeAvailable ? "▶ Item on kora hoyeche" : "⏸ Item off kora hoyeche");
    loadAdmin(); loadMenu();
  } catch (err) { toast("⚠️ " + err.message); }
}

async function deleteMenuItem(id) {
  if (!confirm("Ei item menu theke delete korben?")) return;
  try {
    await api("/api/admin/menu/" + id, { method: "DELETE" });
    toast("🗑 Item delete hoyeche");
    loadAdmin(); loadMenu();
  } catch (err) { toast("⚠️ " + err.message); }
}

// ---------- delivery ----------
async function loadDelivery() {
  try {
    const [riders, orders] = await Promise.all([api("/api/riders"), api("/api/admin/orders")]);
    document.getElementById("riderList").innerHTML = riders.map((r) => `
      <div class="rider-card">
        <b>🛵 ${esc(r.name)}</b><br>
        <small>📱 ${esc(r.phone)} · 📍 ${esc(r.area || "-")} · ${esc(r.vehicle || "")}</small><br>
        <span class="status-pill ${r.status === "available" ? "delivered" : "on_the_way"}">${esc(r.status)}</span>
        <button class="btn small" onclick="toggleRider(${r.id}, '${r.status === "available" ? "offline" : "available"}')">
          ${r.status === "available" ? "Offline korun" : "Available korun"}</button>
      </div>`).join("");

    const active = orders.filter((o) => !["delivered", "cancelled"].includes(o.status));
    const queue = active.slice().sort((a, b) =>
      ((b.orderType === "dine_in") - (a.orderType === "dine_in")) ||
      String(a.scheduledFor || a.createdAt).localeCompare(String(b.scheduledFor || b.createdAt)));
    document.getElementById("kitchenQueue").innerHTML = queue.length ? `
      <table><tr><th>Order</th><th>Type</th><th>Items</th><th>ETA</th><th>Status</th></tr>
      ${queue.map((o) => `<tr><td><b>${o.id}</b></td>
        <td>${o.orderType === "dine_in" ? "📷 QR Table " + o.tableNo : o.orderType === "pickup" ? "🥡 Pickup" : "🛵 Delivery"}${o.scheduledFor ? "<br><small>⏰ " + new Date(o.scheduledFor).toLocaleString() + "</small>" : ""}</td>
        <td>${o.items.map((i) => esc(i.nameEn) + " ×" + i.qty).join(", ")}</td>
        <td>${o.etaMins} min</td>
        <td><select onchange="changeOrderStatus('${o.id}', this.value).then(loadDelivery)">
          ${Object.keys(STATUS_LABELS).map((st) => `<option value="${st}" ${o.status === st ? "selected" : ""}>${STATUS_LABELS[st]}</option>`).join("")}
        </select></td></tr>`).join("")}</table>`
      : `<p class="empty">Kitchen queue khali.</p>`;
    document.getElementById("deliveryOrders").innerHTML = active.length ? `
      <table><tr><th>Order</th><th>Customer & Address</th><th>Total</th><th>Status</th><th>Rider Assign</th><th>Action</th></tr>
      ${active.map((o) => `<tr>
        <td><b>${o.id}</b><br><small>${o.items.map((i) => esc(i.nameEn) + " ×" + i.qty).join(", ")}</small></td>
        <td>${esc(o.customerName)} · ${esc(o.phone)}<br><small>${esc(o.address)}</small></td>
        <td><b>${taka(o.total)}</b><br><small>${esc(o.paymentMethod)}</small></td>
        <td><span class="status-pill ${o.status}">${STATUS_LABELS[o.status]}</span>
          ${o.rider ? `<br><small>🛵 ${esc(o.rider.name)}</small>` : ""}</td>
        <td><select id="assign-${o.id}">
          ${riders.map((r) => `<option value="${r.id}" ${o.riderId === r.id ? "selected" : ""}>${esc(r.name)} (${esc(r.status)})</option>`).join("")}
        </select>
        <button class="btn small primary" onclick="assignRider('${o.id}')">Assign</button></td>
        <td><button class="btn small" onclick="markDelivered('${o.id}')">🎉 Delivered</button></td>
      </tr>`).join("")}</table>`
      : `<p class="empty">Active order nai. Notun order ele ekhane dekhabe.</p>`;
  } catch (err) {
    toast("⚠️ Delivery load failed: " + err.message);
  }
}

async function assignRider(orderId) {
  const riderId = Number(document.getElementById("assign-" + orderId).value);
  try {
    const order = await api("/api/orders/" + orderId + "/assign", { method: "PATCH", body: JSON.stringify({ riderId }) });
    toast("🛵 " + order.rider.name + " ke " + orderId + " assign kora hoyeche");
    loadDelivery();
  } catch (err) { toast("⚠️ " + err.message); }
}

async function markDelivered(orderId) {
  try {
    await api("/api/orders/" + orderId + "/status", { method: "PATCH", body: JSON.stringify({ status: "delivered" }) });
    toast("🎉 " + orderId + " delivered!");
    loadDelivery();
  } catch (err) { toast("⚠️ " + err.message); }
}

async function toggleRider(id, status) {
  try {
    await api("/api/riders/" + id, { method: "PATCH", body: JSON.stringify({ status }) });
    loadDelivery();
  } catch (err) { toast("⚠️ " + err.message); }
}

async function addRider(event) {
  event.preventDefault();
  const msg = document.getElementById("riderMsg");
  try {
    const rider = await api("/api/riders", {
      method: "POST",
      body: JSON.stringify({
        name: document.getElementById("riderName").value.trim(),
        phone: document.getElementById("riderPhone").value.trim(),
        area: document.getElementById("riderArea").value.trim()
      })
    });
    msg.className = "msg ok";
    msg.textContent = "✅ Rider add hoyeche: " + rider.name;
    event.target.reset();
    loadDelivery();
  } catch (err) {
    msg.className = "msg err";
    msg.textContent = "⚠️ " + err.message;
  }
}

// ---------- payment gateway ----------
let currentPayment = null; // {tranId, orderId, amount, gateway, checkout}

async function startGatewayPayment(orderId, gatewayName) {
  showView("gateway");
  const box = document.getElementById("gatewayBox");
  box.innerHTML = `<p class="empty">🔐 ${GATEWAY_LABELS[gatewayName] || gatewayName} payment session toiri hocche...</p>`;
  try {
    const session = await api("/api/payments/create", {
      method: "POST",
      body: JSON.stringify({ orderId, gateway: gatewayName })
    });
    if (session.checkout && session.checkout.type === "redirect") {
      box.innerHTML = `<p class="empty">🔐 Gateway page e pathano hocche...<br>
        <a class="btn primary" href="${esc(session.checkout.url)}">Payment page khulun</a></p>`;
      window.location.href = session.checkout.url;
      return;
    }
    currentPayment = Object.assign({}, session, { gateway: gatewayName });
    renderGatewayCheckout();
  } catch (err) {
    box.innerHTML = `<div class="gateway-head"><div class="gw-icon">⚠️</div>
      <h3>Payment shuru hoy ni</h3></div>
      <p class="msg err">${esc(err.message)}</p>
      <p>Order <b>${esc(orderId)}</b> save ache, payment baki (unpaid).
      Tracking page theke <b>Pay Now</b> diye abar try korte parben.</p>
      <div class="gateway-actions">
        <button class="btn primary big" onclick="goTrack('${orderId}')">📦 Order track / Pay Now</button>
        <button class="btn big" onclick="showView('home')">🍽️ Menu te ferot jan</button>
      </div>`;
  }
}

async function retryPayment(orderId) {
  // kon gateway diye pay korbe jiggesh kori, default SSLCommerz
  const choice = prompt(
    "Kon gateway diye payment korben?\nsslcommerz / bkash / nagad / stripe likhun",
    "sslcommerz");
  if (!choice) return;
  const gatewayName = choice.trim().toLowerCase();
  if (!GATEWAY_LABELS[gatewayName] || gatewayName === "cod") {
    toast("⚠️ Gateway thik na: sslcommerz, bkash, nagad othoba stripe likhun");
    return;
  }
  startGatewayPayment(orderId, gatewayName);
}

function renderGatewayCheckout() {
  const box = document.getElementById("gatewayBox");
  const pay = currentPayment;
  const hints = (pay.checkout && pay.checkout.testHints) || {};
  const icons = { sslcommerz: "💳", bkash: "📱", nagad: "📱", stripe: "💳" };
  let fields = "";
  if (pay.gateway === "bkash" || pay.gateway === "nagad") {
    fields = `
      <label>${esc(hints.accountLabel || "Mobile number")}
        <input id="gwAccount" placeholder="${esc(hints.accountPlaceholder || "01XXXXXXXXX")}" maxlength="14"></label>
      <small>${esc(hints.accountHint || "")}</small>
      <label>OTP<input id="gwOtp" placeholder="123456" maxlength="6"></label>
      <small>${esc(hints.otpHint || "")}</small>
      <label>PIN<input id="gwPin" type="password" placeholder="•••••" maxlength="5"></label>
      <small>${esc(hints.pinHint || "")}</small>`;
  } else if (pay.gateway === "stripe") {
    fields = `
      <label>Card number<input id="gwCard" placeholder="4242 4242 4242 4242" maxlength="23"></label>
      <div class="grid2">
        <label>Expiry<input id="gwExpiry" placeholder="12/34" maxlength="5"></label>
        <label>CVC<input id="gwCvc" placeholder="123" maxlength="4"></label>
      </div>
      <small>${esc(hints.cardHint || "")}</small>`;
  } else {
    // sslcommerz: card othoba mobile banking, duitai demo
    fields = `
      <label>Card number (card diye hole)<input id="gwCard" placeholder="4242 4242 4242 4242" maxlength="23"></label>
      <div class="grid2">
        <label>Expiry<input id="gwExpiry" placeholder="12/34" maxlength="5"></label>
        <label>CVC<input id="gwCvc" placeholder="123" maxlength="4"></label>
      </div>
      <label>${esc(hints.accountLabel || "Mobile banking number")}
        <input id="gwAccount" placeholder="${esc(hints.accountPlaceholder || "01XXXXXXXXX")}" maxlength="14"></label>
      <label>OTP (mobile banking hole)<input id="gwOtp" placeholder="123456" maxlength="6"></label>
      <small>${esc(hints.cardHint || "")} · ${esc(hints.otpHint || "")}</small>`;
  }
  box.innerHTML = `
    <div class="gateway-head">
      <div class="gw-icon">${icons[pay.gateway] || "💳"}</div>
      <h3>${esc(pay.checkout.title || GATEWAY_LABELS[pay.gateway])}</h3>
      <div class="gateway-amount">${taka(pay.amount)}</div>
      <div class="gateway-tran">Order: <b>${esc(pay.orderId)}</b><br>
      Transaction ID: <b>${esc(pay.tranId)}</b></div>
    </div>
    <div class="sandbox-banner">🧪 SANDBOX / TEST MODE — ${esc(pay.checkout.note || "Real taka katbe na.")}</div>
    ${fields}
    <p id="gwMsg" class="msg"></p>
    <div class="gateway-actions">
      <button class="btn success big" onclick="gatewayCallback('success')">✅ Pay ${taka(pay.amount)} (Success test)</button>
      <button class="btn big" onclick="gatewayCallback('failed')">❌ Fail test korun</button>
      <button class="btn big" onclick="gatewayCallback('cancelled')">↩️ Cancel korun</button>
    </div>`;
}

async function gatewayCallback(status) {
  const msg = document.getElementById("gwMsg");
  if (status === "success") {
    // halka demo validation, jate flow ta ashol gateway er moto lage
    const account = document.getElementById("gwAccount");
    const otp = document.getElementById("gwOtp");
    const card = document.getElementById("gwCard");
    if (account && account.value.trim() && account.value.replace(/\D/g, "").length < 11) {
      msg.className = "msg err"; msg.textContent = "⚠️ 11 digit er mobile number din (demo)."; return;
    }
    if (otp && otp.value.trim() && otp.value.trim() !== "123456") {
      msg.className = "msg err"; msg.textContent = "⚠️ Demo OTP hobe 123456."; return;
    }
    if (card && card.value.trim() && card.value.replace(/\D/g, "").length < 16) {
      msg.className = "msg err"; msg.textContent = "⚠️ Card number 16 digit hote hobe. Test card: 4242 4242 4242 4242"; return;
    }
  }
  try {
    const result = await api("/api/payments/callback", {
      method: "POST",
      body: JSON.stringify({
        tran_id: currentPayment.tranId,
        status,
        amount: currentPayment.amount
      })
    });
    const box = document.getElementById("gatewayBox");
    const ok = status === "success";
    box.innerHTML = `
      <div class="gateway-head">
        <div class="gw-icon">${ok ? "🎉" : status === "cancelled" ? "↩️" : "❌"}</div>
        <h3>${ok ? "Payment Successful!" : status === "cancelled" ? "Payment Cancelled" : "Payment Failed"}</h3>
        <div class="gateway-amount">${taka(result.payment.amount)}</div>
        <div class="gateway-tran">Order: <b>${esc(result.payment.orderId)}</b><br>
        Transaction ID: <b>${esc(result.payment.tranId)}</b><br>
        Gateway: ${esc(GATEWAY_LABELS[result.payment.gateway] || result.payment.gateway)} (${esc(result.payment.mode)}) ·
        Status: <b>${esc(result.payment.status)}</b></div>
      </div>
      <p class="msg ${ok ? "ok" : "err"}">${esc(result.message)}</p>
      ${ok ? "" : "<p>Order save ache. Tracking page theke Pay Now diye abar payment korte parben.</p>"}
      <div class="gateway-actions">
        <button class="btn primary big" onclick="goTrack('${result.payment.orderId}')">📦 Order track korun</button>
        ${ok ? `<button class="btn whatsapp big" onclick="sendOrderWhatsApp('${result.payment.orderId}')">💬 WhatsApp-e pathao</button>` : ""}
        <button class="btn big" onclick="showView('home')">🍽️ Menu te ferot jan</button>
      </div>`;
    toast(ok ? "🎉 Payment successful!" : "Payment " + status);
  } catch (err) {
    msg.className = "msg err";
    msg.textContent = "⚠️ " + err.message;
  }
}

// ---------- admin: payments ----------
async function loadAdminPayments() {
  const box = document.getElementById("adminPayments");
  if (!box) return;
  const params = new URLSearchParams();
  const gw = document.getElementById("payFilterGateway").value;
  const st = document.getElementById("payFilterStatus").value;
  if (gw) params.set("gateway", gw);
  if (st) params.set("status", st);
  try {
    const data = await api("/api/admin/payments?" + params.toString());
    const t = data.totals;
    document.getElementById("paymentTotals").innerHTML = `
      <span>🧾 Transactions: ${t.totalTransactions}</span>
      <span>✅ Success: ${t.successCount} (${taka(t.successAmount)})</span>
      <span>⏳ Pending: ${t.pendingCount}</span>
      <span>❌ Failed: ${t.failedCount}</span>
      <span>↩️ Refunded: ${t.refundedCount} (${taka(t.refundedAmount)})</span>`;
    box.innerHTML = data.payments.length ? `
      <table><tr><th>Transaction</th><th>Order</th><th>Gateway</th><th>Amount</th><th>Status</th><th>Action</th></tr>
      ${data.payments.map((pay) => `<tr>
        <td><b>${esc(pay.tranId)}</b><br><small>${new Date(pay.createdAt).toLocaleString()} · ${esc(pay.mode)}</small></td>
        <td><b>${esc(pay.orderId)}</b></td>
        <td>${esc(GATEWAY_LABELS[pay.gateway] || pay.gateway)}<br><small>${esc(pay.method || "")}</small></td>
        <td><b>${taka(pay.amount)}</b></td>
        <td><span class="pay-pill ${esc(pay.status)}">${esc(pay.status)}</span></td>
        <td>${pay.status === "success"
          ? `<button class="btn small danger" onclick="refundPayment('${esc(pay.tranId)}')">↩️ Refund</button>` : ""}</td>
      </tr>`).join("")}</table>`
      : `<p class="empty">Ekhono kono payment transaction nai. Checkout theke gateway diye order kore test korun.</p>`;
  } catch (err) {
    box.innerHTML = `<p class="msg err">⚠️ ${esc(err.message)}</p>`;
  }
}

async function refundPayment(tranId) {
  if (!confirm(tranId + " refund korben? (sandbox e real taka ferot jabe na)")) return;
  const msg = document.getElementById("adminPaymentMsg");
  try {
    const result = await api("/api/admin/payments/" + encodeURIComponent(tranId) + "/refund", { method: "POST", body: "{}" });
    msg.className = "msg ok";
    msg.textContent = "↩️ " + result.message;
    loadAdminPayments();
  } catch (err) {
    msg.className = "msg err";
    msg.textContent = "⚠️ " + err.message;
  }
}

// ---------- admin: gateway settings ----------
let gatewaySettingsCache = null;

async function loadGatewaySettings() {
  const box = document.getElementById("gatewaySettings");
  if (!box) return;
  try {
    gatewaySettingsCache = await api("/api/admin/gateway-settings");
    box.innerHTML = Object.keys(gatewaySettingsCache).map((name) => {
      const gw = gatewaySettingsCache[name];
      return `
      <div class="gateway-setting">
        <h4>${gw.icon} ${esc(gw.name)}
          <span class="gw-mode ${gw.mode === "live" ? "live" : ""}">${gw.mode.toUpperCase()}</span>
          ${gw.configured ? '<span class="gw-mode live">KEY SET</span>' : '<span class="gw-mode">KEY NAI</span>'}
        </h4>
        <small>${esc(gw.blurb)}</small>
        <div class="grid2">
          <label class="check"><input type="checkbox" id="gw-enabled-${name}" ${gw.enabled ? "checked" : ""}> Gateway on</label>
          <label>Mode
            <select id="gw-mode-${name}">
              <option value="sandbox" ${gw.mode === "sandbox" ? "selected" : ""}>Sandbox (test, taka katbe na)</option>
              <option value="live" ${gw.mode === "live" ? "selected" : ""}>Live (real taka, key lagbe)</option>
            </select>
          </label>
        </div>
        <div class="grid2">
          ${gw.fields.map((field) => `
            <label>${esc(field.label)}${field.fromEnv ? " (env var theke)" : ""}
              <input id="gw-${name}-${field.key}" type="${field.secret ? "password" : "text"}"
                value="${field.secret ? "" : esc(field.value)}"
                placeholder="${field.hasValue ? esc(field.value) + " (bodlate chaile notun likhun)" : field.env}">
            </label>`).join("")}
        </div>
        <button class="btn primary small" onclick="saveGatewaySetting('${name}')">💾 ${esc(gw.name)} setting save korun</button>
      </div>`;
    }).join("");
  } catch (err) {
    box.innerHTML = `<p class="msg err">⚠️ ${esc(err.message)}</p>`;
  }
}

async function saveGatewaySetting(name) {
  const msg = document.getElementById("gatewaySettingsMsg");
  const gw = gatewaySettingsCache[name];
  const body = {};
  body[name] = {
    enabled: document.getElementById("gw-enabled-" + name).checked,
    mode: document.getElementById("gw-mode-" + name).value
  };
  gw.fields.forEach((field) => {
    const value = document.getElementById("gw-" + name + "-" + field.key).value.trim();
    if (value) body[name][field.key] = value;
  });
  try {
    const result = await api("/api/admin/gateway-settings", { method: "PUT", body: JSON.stringify(body) });
    msg.className = "msg ok";
    msg.textContent = "✅ " + result.message + " (" + GATEWAY_LABELS[name] + ")";
    loadGatewaySettings();
    loadGatewayOptions();
  } catch (err) {
    msg.className = "msg err";
    msg.textContent = "⚠️ " + err.message;
  }
}



// ---------- v1.2: rewards / account / QR / analytics ----------
async function loadZones() {
  try {
    deliveryZones = await api("/api/zones");
    const options = deliveryZones.map((z) =>
      `<option value="${z.id}">${esc(z.nameBn)} — fee ${taka(z.fee)}, free ${taka(z.freeAbove)}+, ${z.etaMins} min</option>`).join("");
    document.getElementById("coZone").innerHTML = options;
    document.getElementById("addrZone").innerHTML = options;
  } catch (e) { /* server na cholle */ }
}
async function loadOffers() {
  try {
    const data = await api("/api/offers");
    document.getElementById("comboStrip").innerHTML = data.combos.map((m) => `
      <div class="combo-card"><b>${m.icon} ${esc(m.nameEn)}</b><br><small>${esc(m.comboItems)}</small><br>
      <b>${taka(m.price)}</b> <s>${taka(m.oldPrice)}</s>
      <button class="btn small primary" onclick="addToCart(${m.id})">➕ Add</button></div>`).join("");
    const tick = () => {
      const left = Math.max(0, Math.floor((new Date(data.flashOffer.endsAt).getTime() - Date.now()) / 1000));
      const h = String(Math.floor(left / 3600)).padStart(2, "0");
      const mi = String(Math.floor(left % 3600 / 60)).padStart(2, "0");
      const sec = String(left % 60).padStart(2, "0");
      document.getElementById("flashCountdown").textContent = h + ":" + mi + ":" + sec;
    };
    tick(); setInterval(tick, 1000);
  } catch (e) { /* ignore */ }
}
async function loadFavourites() {
  if (!myPhone) return;
  try {
    const list = await api("/api/favourites?phone=" + encodeURIComponent(myPhone));
    favouriteIds = new Set(list.map((f) => f.menuItemId));
    renderMenu();
  } catch (e) { /* ignore */ }
}
async function toggleFavourite(menuItemId) {
  if (!myPhone) {
    myPhone = prompt("Favourite save korte phone number din:") || "";
    if (!myPhone) return;
    localStorage.setItem("rfs-phone", myPhone);
  }
  try {
    if (favouriteIds.has(menuItemId)) {
      await api("/api/favourites", { method: "DELETE", body: JSON.stringify({ phone: myPhone, menuItemId }) });
      favouriteIds.delete(menuItemId); toast("🤍 Favourite theke bad deoa hoyeche");
    } else {
      await api("/api/favourites", { method: "POST", body: JSON.stringify({ phone: myPhone, menuItemId }) });
      favouriteIds.add(menuItemId); toast("❤️ Favourite e save hoyeche");
    }
    renderMenu();
  } catch (err) { toast("⚠️ " + err.message); }
}
async function checkLoyaltyHint() {
  const phone = document.getElementById("coPhone").value.trim() || myPhone;
  const hint = document.getElementById("loyaltyHint");
  if (!phone || !hint) return;
  try {
    const acc = await api("/api/loyalty/" + encodeURIComponent(phone));
    hint.className = "msg ok";
    hint.textContent = "⭐ " + acc.tier + " member · Balance " + acc.points + " point (= " + taka(acc.points) +
      ") · Referral code: " + acc.referralCode + (acc.subscription ? " · 👑 Pro active, delivery FREE!" : "");
  } catch (e) { /* ignore */ }
}
async function loadSavedAddresses() {
  const phone = document.getElementById("coPhone").value.trim() || myPhone;
  if (!phone) return;
  try {
    const list = await api("/api/addresses?phone=" + encodeURIComponent(phone));
    window._savedAddresses = list;
    document.getElementById("coSavedAddress").innerHTML = `<option value="">— saved address select korun —</option>` +
      list.map((a) => `<option value="${a.id}">${esc(a.label)}: ${esc(a.address)}</option>`).join("");
  } catch (e) { /* ignore */ }
}
function useSavedAddress() {
  const id = Number(document.getElementById("coSavedAddress").value);
  const saved = (window._savedAddresses || []).find((a) => a.id === id);
  if (!saved) return;
  document.getElementById("coAddress").value = saved.address;
  if (saved.zoneId) document.getElementById("coZone").value = saved.zoneId;
  renderSummary();
}
async function reorderOrder(orderId) {
  try {
    const order = await api("/api/orders/" + orderId + "/reorder", { method: "POST", body: JSON.stringify({}) });
    toast("🔁 Reorder hoyeche: " + order.id);
    goTrack(order.id);
  } catch (err) { toast("⚠️ " + err.message); }
}
async function addTip(orderId) {
  try {
    await api("/api/orders/" + orderId + "/tip", { method: "POST", body: JSON.stringify({ tip: 30 }) });
    toast("🛵 Rider tip ৳30 jog hoyeche. Dhonnobad!");
    trackOrder();
  } catch (err) { toast("⚠️ " + err.message); }
}
async function loadPlans() {
  try {
    const plans = await api("/api/subscriptions/plans");
    document.getElementById("planBox").innerHTML = plans.map((plan) => `
      <div class="cart-row"><span><b>👑 ${esc(plan.nameEn)}</b> — ${taka(plan.price)} / ${plan.days} din<br>
      <small>${esc(plan.benefits)}</small></span>
      <button class="btn primary" onclick="subscribePro('${plan.id}')">Subscribe</button></div>`).join("");
    if (myPhone) {
      document.getElementById("accPhone").value = myPhone;
      loadAccount();
    }
  } catch (e) { /* ignore */ }
}
async function subscribePro(planId) {
  const phone = document.getElementById("accPhone").value.trim() || myPhone;
  const msg = document.getElementById("subMsg");
  if (!phone) { msg.className = "msg err"; msg.textContent = "Age phone number din."; return; }
  try {
    const sub = await api("/api/subscriptions", { method: "POST", body: JSON.stringify({
      phone, customerName: document.getElementById("accName").value.trim(), plan: planId }) });
    myPhone = phone; localStorage.setItem("rfs-phone", phone);
    msg.className = "msg ok"; msg.textContent = "👑 " + sub.message + " Meyad: " + sub.endsAt.slice(0, 10);
    loadAccount();
  } catch (err) { msg.className = "msg err"; msg.textContent = "⚠️ " + err.message; }
}
async function saveAddress() {
  const phone = document.getElementById("accPhone").value.trim() || myPhone;
  const msg = document.getElementById("addrMsg");
  if (!phone) { msg.className = "msg err"; msg.textContent = "Age phone number din."; return; }
  try {
    await api("/api/addresses", { method: "POST", body: JSON.stringify({
      phone, label: document.getElementById("addrLabel").value.trim() || "Home",
      address: document.getElementById("addrText").value.trim(),
      zoneId: document.getElementById("addrZone").value, isDefault: true }) });
    msg.className = "msg ok"; msg.textContent = "💾 Address save hoyeche.";
    loadAccount();
  } catch (err) { msg.className = "msg err"; msg.textContent = "⚠️ " + err.message; }
}
async function loadAccount() {
  const phone = document.getElementById("accPhone").value.trim() || myPhone;
  const box = document.getElementById("accountBox");
  if (!phone) { box.innerHTML = `<p class="msg err">Phone number din.</p>`; return; }
  try {
    const [acc, history] = await Promise.all([
      api("/api/loyalty/" + encodeURIComponent(phone)),
      api("/api/customers/" + encodeURIComponent(phone) + "/history")]);
    myPhone = phone; localStorage.setItem("rfs-phone", phone);
    favouriteIds = new Set(history.favourites.map((f) => f.menuItemId));
    box.innerHTML = `
      <div class="loyalty-card">
        <b>⭐ ${esc(acc.tier)} Member</b> · Balance <b>${acc.points} point</b> (= ${taka(acc.points)})<br>
        <small>Lifetime point: ${acc.lifetimePoints}${acc.nextTier ? " · " + acc.nextTier.tier + " hote aro " + acc.nextTier.pointsNeeded + " point" : " · Top tier!"}</small><br>
        🎁 Amar referral code: <b>${esc(acc.referralCode)}</b> <small>(bondhu first order e use korle dujonei 50 point)</small><br>
        ${acc.subscription ? "👑 Kasba Kitchen Pro active — delivery FREE (meyad " + acc.subscription.endsAt.slice(0, 10) + ")" : "👑 Pro nai — subscribe korle delivery FREE"}
      </div>
      <h3>❤️ Favourites</h3>
      ${history.favourites.length ? history.favourites.map((f) => {
        const item = menuItems.find((m) => m.id === f.menuItemId);
        return `<div class="cart-row"><span>${item ? item.icon + " " + esc(item.nameEn) : "Item " + f.menuItemId}</span>
          <button class="btn small primary" onclick="addToCart(${f.menuItemId})">➕ Cart</button></div>`;
      }).join("") : `<p class="empty">Menu te ❤️ diye favourite save korun.</p>`}
      <h3>💾 Saved Addresses</h3>
      ${history.addresses.length ? history.addresses.map((a) =>
        `<div class="cart-row"><span><b>${esc(a.label)}</b>: ${esc(a.address)} ${a.isDefault ? "(default)" : ""}</span></div>`).join("")
        : `<p class="empty">Saved address nai.</p>`}
      <h3>📦 Order History</h3>
      ${history.orders.length ? history.orders.map(orderHtml).join("") : `<p class="empty">Ekhono order nai.</p>`}
      <h3>⭐ Point History</h3>
      ${acc.transactions.length ? acc.transactions.slice(0, 10).map((x) =>
        `<div class="cart-row"><span>${esc(x.type)} ${x.orderId ? "(" + esc(x.orderId) + ")" : ""}<br><small>${esc(x.note || "")}</small></span><b>${x.points > 0 ? "+" : ""}${x.points}</b></div>`).join("")
        : `<p class="empty">Point history nai.</p>`}`;
  } catch (err) { box.innerHTML = `<p class="msg err">⚠️ ${esc(err.message)}</p>`; }
}
async function loadTables() {
  try {
    const tables = await api("/api/tables");
    document.getElementById("qrTable").innerHTML = tables.map((t) =>
      `<option value="${t.tableNo}">Table ${t.tableNo} · ${t.seats} seat · ${esc(t.zone)}</option>`).join("");
    const fromUrl = new URLSearchParams(location.search).get("table");
    if (fromUrl) document.getElementById("qrTable").value = fromUrl;
    document.getElementById("qrArt").textContent = "▦ Table " + document.getElementById("qrTable").value;
    document.getElementById("qrTable").onchange = () =>
      document.getElementById("qrArt").textContent = "▦ Table " + document.getElementById("qrTable").value;
    if (myPhone) document.getElementById("qrPhone").value = myPhone;
  } catch (e) { /* ignore */ }
}
async function placeQrOrder() {
  const msg = document.getElementById("qrMsg");
  if (!cart.length) { msg.className = "msg err"; msg.textContent = "⚠️ Cart khali. Age menu theke khabar add korun."; return; }
  try {
    const order = await api("/api/qr-orders", { method: "POST", body: JSON.stringify({
      tableNo: Number(document.getElementById("qrTable").value),
      customerName: document.getElementById("qrName").value.trim(),
      phone: document.getElementById("qrPhone").value.trim(),
      paymentMethod: "cod",
      items: cart.map((i) => ({ menuItemId: i.menuItemId, qty: i.qty })) }) });
    cart = []; saveCart();
    msg.className = "msg ok";
    msg.innerHTML = `🎉 ${esc(order.message)} Order ID: <b>${order.id}</b> · Total ${taka(order.total)} · ETA ${order.etaMins} min
      <br><button class="btn primary small" onclick="goTrack('${order.id}')">📦 Track korun</button>`;
  } catch (err) { msg.className = "msg err"; msg.textContent = "⚠️ " + err.message; }
}
async function loadAdminAnalytics() {
  try {
    const [a, customers, notifications] = await Promise.all([
      api("/api/admin/analytics"), api("/api/admin/customers"), api("/api/admin/notifications")]);
    const maxOrders = Math.max(1, ...a.peakHours.map((h) => h.orders));
    document.getElementById("adminAnalytics").innerHTML = `
      <div class="payment-totals">
        <span>🔥 Busiest hour: ${a.busiestHour.hour}:00 (${a.busiestHour.orders} order)</span>
        <span>⭐ Loyalty account: ${a.loyalty.accounts} · point baki: ${a.loyalty.pointsOutstanding}</span>
        <span>👑 Pro subscriber: ${a.subscriptions.active}</span>
        <span>📷 QR table order: ${a.qrTableOrders}</span>
        <span>⏰ Scheduled: ${a.scheduledOrders}</span>
        <span>👥 New ${a.customerTiers.New} · Regular ${a.customerTiers.Regular} · VIP ${a.customerTiers.VIP}</span>
      </div>
      <h4>Peak Hours</h4>
      <div class="peak-chart">${a.peakHours.map((h) =>
        `<div class="peak-col" title="${h.hour}:00 - ${h.orders} order"><i style="height:${Math.round(h.orders / maxOrders * 70) + 4}px"></i><small>${h.hour}</small></div>`).join("")}</div>
      <h4>🏆 Top Items</h4>
      ${a.topItems.length ? a.topItems.map((i) => `<div class="cart-row"><span>${esc(i.nameEn)}</span><b>${i.qty} pc · ${taka(i.sales)}</b></div>`).join("") : `<p class="empty">Order ele top item dekhabe.</p>`}
      <p><small>Order type: ${esc(JSON.stringify(a.orderTypes))} · Zone: ${esc(JSON.stringify(a.zones))}</small></p>`;
    document.getElementById("adminCustomers").innerHTML = customers.length ? `
      <table><tr><th>Customer</th><th>Tier</th><th>Point</th><th>Order</th><th>Mot khoroch</th><th>Pro</th></tr>
      ${customers.map((c) => `<tr><td><b>${esc(c.name)}</b><br><small>${esc(c.phone)} · ${esc(c.referralCode)}</small></td>
        <td>${c.tier === "VIP" ? "👑 VIP" : c.tier === "Regular" ? "⭐ Regular" : "New"}</td>
        <td>${c.points}</td><td>${c.totalOrders}</td><td><b>${taka(c.totalSpent)}</b></td>
        <td>${c.subscription ? "👑 Yes" : "-"}</td></tr>`).join("")}</table>`
      : `<p class="empty">Customer nai.</p>`;
    document.getElementById("adminNotifications").innerHTML = notifications.length ? `
      <table><tr><th>Channel</th><th>Phone</th><th>Order</th><th>Template</th><th>Message</th><th>Pathan</th></tr>
      ${notifications.slice(0, 20).map((n) => `<tr><td>${n.channel === "whatsapp" ? "💬 WhatsApp" : "📩 SMS"}</td>
        <td>${esc(n.phone)}</td><td>${esc(n.orderId || "-")}</td><td><small>${esc(n.template || "custom")}</small></td>
        <td><small>${esc(n.message)}</small></td>
        <td>${n.waLink ? `<a class="btn whatsapp small" href="${esc(n.waLink)}" target="_blank" rel="noopener">💬 WhatsApp</a>` : "-"}</td></tr>`).join("")}</table>`
      : `<p class="empty">Notification log khali.</p>`;
  } catch (e) { /* admin analytics na ele baki admin cholbe */ }
}

// ---------- start ----------
applyLang();
saveCart();
loadCategories().then(loadMenu).catch((err) => {
  document.getElementById("menuGrid").innerHTML =
    `<p class="empty">⚠️ Server er sathe connect hoy ni. <b>node backend/server.js</b> chaliye http://localhost:5000 khulun.<br><small>${esc(err.message)}</small></p>`;
});
loadReviews();
loadZones();
loadOffers();
loadFavourites();
if (myPhone) document.getElementById("coPhone").value = myPhone;
document.getElementById("coPhone").addEventListener("change", () => { checkLoyaltyHint(); loadSavedAddresses(); });
const tableParam = new URLSearchParams(location.search).get("table");
if (tableParam) { showView("qr"); }
loadWhatsAppInfo();
const today = new Date().toISOString().slice(0, 10);
document.getElementById("rsvDate").min = today;
document.getElementById("rsvDate").value = today;
