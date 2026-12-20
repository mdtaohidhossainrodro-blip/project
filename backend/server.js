// Restaurant and Food Services - backend server
// Run: node backend/server.js   (no npm install needed, only built-in modules)
// Open: http://localhost:5000

const http = require("http");
const fs = require("fs");
const path = require("path");
const db = require("./db");
const gateway = require("./payment-gateway");
const whatsapp = require("./whatsapp");

const PORT = process.env.PORT || 5000;
const frontendFolder = path.join(__dirname, "..", "frontend");
const DELIVERY_FEE = 60;
const ORDER_STATUSES = ["pending", "confirmed", "preparing", "on_the_way", "delivered", "cancelled"];

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml"
};

function sendJson(res, statusCode, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = "";
    req.on("data", (chunk) => { raw += chunk; });
    req.on("end", () => {
      if (!raw) return resolve({});
      try { return resolve(JSON.parse(raw)); } catch (e) { /* form data hote pare */ }
      try {
        const form = {};
        new URLSearchParams(raw).forEach((value, key) => { form[key] = value; });
        return resolve(form);
      } catch (e) { return resolve({}); }
    });
  });
}

function findOrder(id) {
  return db.data.orders.find((o) => o.id.toLowerCase() === String(id).toLowerCase());
}

function publicOrder(order) {
  const rider = db.data.riders.find((r) => r.id === order.riderId) || null;
  const payments = (db.data.payments || []).filter((pay) => pay.orderId === order.id);
  const lastPayment = payments.length ? payments[payments.length - 1] : null;
  const etaMins = computeEtaMins(order);
  return Object.assign({}, order, { rider, payments, lastPayment, etaMins,
    etaAt: etaMins === null ? null : new Date(Date.now() + etaMins * 60000).toISOString() });
}

function gatewaySettings() {
  return gateway.resolveSettings(db.data.gatewaySettings);
}

function findPayment(tranId) {
  return (db.data.payments || []).find(
    (pay) => pay.tranId.toLowerCase() === String(tranId || "").toLowerCase());
}

// payment er obostha onujayi order er paymentStatus update
function syncOrderPaymentStatus(order) {
  const payments = (db.data.payments || []).filter((pay) => pay.orderId === order.id);
  if (payments.some((pay) => pay.status === "success")) order.paymentStatus = "paid";
  else if (payments.some((pay) => pay.status === "refunded")) order.paymentStatus = "refunded";
  else if (payments.some((pay) => pay.status === "failed")) order.paymentStatus = "failed";
  else if (order.paymentMethod === "cod") order.paymentStatus = "pay_on_delivery";
  else order.paymentStatus = "unpaid";
  order.updatedAt = new Date().toISOString();
}


// ---------- v1.2: loyalty / zones / subscription / notifications ----------
function ensureCollections() {
  const d = db.data;
  ["loyaltyAccounts","loyaltyTransactions","favourites","savedAddresses","subscriptions","notifications"]
    .forEach((k) => { if (!Array.isArray(d[k])) d[k] = []; });
  if (!d.deliveryZones) d.deliveryZones = [];
  if (!d.restaurantTables) d.restaurantTables = [];
  if (!d.subscriptionPlans) d.subscriptionPlans = [];
  ["nextLoyaltyTxId","nextFavouriteId","nextAddressId","nextSubscriptionId","nextNotificationId","nextCustomerId"]
    .forEach((k) => { if (!d[k]) d[k] = 1; });
}
function tierFor(lifetimePoints) {
  if (lifetimePoints >= 1000) return "VIP";
  if (lifetimePoints >= 200) return "Regular";
  return "New";
}
function referralCodeFor(phone) {
  // full phone theke hash, jate ek-i sesh digit er duita number er code alada hoy
  const digits = String(phone).replace(/\D/g, "");
  let hash = 0;
  for (const ch of digits) hash = (hash * 31 + Number(ch) + 7) >>> 0;
  return "KASBA-" + hash.toString(36).toUpperCase().padStart(6, "0").slice(-6);
}
function ensureLoyalty(phone, customerName) {
  ensureCollections();
  let account = db.data.loyaltyAccounts.find((a) => a.phone === phone);
  if (!account) {
    account = { phone, customerName: customerName || "", points: 0, lifetimePoints: 0,
      tier: "New", referralCode: referralCodeFor(phone), referredBy: "",
      updatedAt: new Date().toISOString() };
    db.data.loyaltyAccounts.push(account);
  }
  if (customerName) account.customerName = customerName;
  return account;
}
function addPoints(phone, points, type, orderId, note) {
  const account = ensureLoyalty(phone);
  account.points = Math.max(0, account.points + points);
  if (points > 0 && type !== "cancel_refund") account.lifetimePoints += points;
  account.tier = tierFor(account.lifetimePoints);
  account.updatedAt = new Date().toISOString();
  db.data.loyaltyTransactions.push({ id: db.data.nextLoyaltyTxId++, phone,
    orderId: orderId || "", type, points, note: note || "", createdAt: new Date().toISOString() });
  return account;
}
// ---------- v1.3: WhatsApp ----------
function whatsappSettings() {
  return whatsapp.resolveSettings(db.data.whatsappSettings);
}
// Number bosano na thakle kokhono guess kora number use hoy na.
const WA_UNSET_MSG = "Admin Panel theke WhatsApp number bosao. Admin > WhatsApp Settings e restaurant er WhatsApp number (+880...) save korun, tarpor WhatsApp button kaj korbe.";
function whatsappReady(res) {
  const settings = whatsappSettings();
  if (!settings.enabled) {
    sendJson(res, 400, { error: "WhatsApp off kora ache. Admin Panel > WhatsApp Settings theke on korun.",
      configured: !!settings.number, enabled: false, number: "", url: null });
    return null;
  }
  if (!settings.number) {
    sendJson(res, 400, { error: WA_UNSET_MSG, configured: false, enabled: true, number: "", url: null });
    return null;
  }
  return settings;
}
// WhatsApp/SMS notification log. WhatsApp entry te template er nam ar
// customer ke pathanor wa.me link thake (admin click kore nije pathate parbe).
// Real auto-send er jonno Meta WhatsApp Business API lagbe (README dekhun).
function notify(phone, orderId, message, template) {
  ensureCollections();
  ["whatsapp", "sms"].forEach((channel) => {
    db.data.notifications.push({ id: db.data.nextNotificationId++, phone, orderId: orderId || "",
      channel, message, template: template || "custom",
      waLink: channel === "whatsapp" ? whatsapp.waMeUrl(phone, message) : "",
      status: "simulated", createdAt: new Date().toISOString() });
  });
}
function notifyOrderTemplate(order, templateKey) {
  const settings = whatsappSettings();
  const message = whatsapp.fillTemplate(
    settings.templates[templateKey] || whatsapp.DEFAULT_TEMPLATES[templateKey] || "",
    whatsapp.templateValuesForOrder(order));
  notify(order.phone, order.id, message, templateKey);
}
function notifyReservationTemplate(rsv) {
  const settings = whatsappSettings();
  const message = whatsapp.fillTemplate(
    settings.templates.reservation || whatsapp.DEFAULT_TEMPLATES.reservation,
    whatsapp.templateValuesForReservation(rsv));
  notify(rsv.phone, rsv.id, message, "reservation");
}
function activeSubscription(phone) {
  ensureCollections();
  const now = Date.now();
  return db.data.subscriptions.find((x) => x.phone === phone && x.status === "active" &&
    new Date(x.endsAt).getTime() > now) || null;
}
function computeEtaMins(order) {
  if (order.status === "delivered") return 0;
  if (order.status === "cancelled") return null;
  if (order.scheduledFor) {
    const diff = Math.round((new Date(order.scheduledFor).getTime() - Date.now()) / 60000);
    if (diff > 0) return diff;
  }
  const base = order.etaMins || (order.orderType === "pickup" ? 20 : order.orderType === "dine_in" ? 15 : 40);
  const factor = { pending: 1, confirmed: 0.85, preparing: 0.65, on_the_way: 0.35 }[order.status] || 1;
  return Math.max(5, Math.round(base * factor));
}
// Paid othoba delivered hole loyalty point: proti 10 takay 1 point
function awardLoyaltyIfEligible(order) {
  if (!order || order.loyaltyEarnedPoints > 0) return 0;
  if (!(order.paymentStatus === "paid" || order.status === "delivered")) return 0;
  const points = Math.floor(order.total / 10);
  if (points <= 0) return 0;
  order.loyaltyEarnedPoints = points;
  addPoints(order.phone, points, "earn", order.id, "Order " + order.id + " theke point");
  return points;
}

function createOrder(body) {
  ensureCollections();
  const data = db.data;
  const name = (body.customerName || "").trim();
  const phone = (body.phone || "").trim();
  let address = (body.address || "").trim();
  const paymentMethod = body.paymentMethod || "cod";
  const cartItems = Array.isArray(body.items) ? body.items : [];
  const orderType = String(body.orderType || "delivery").replace("-", "_");
  const tip = Math.max(0, Math.min(500, Number(body.tip) || 0));
  const tableNo = body.tableNo ? Number(body.tableNo) : null;

  if (!name || !phone) return { status: 400, error: "Name ar phone lagbe." };
  if (!["delivery", "pickup", "dine_in"].includes(orderType)) return { status: 400, error: "Order type hobe delivery, pickup othoba dine_in." };
  if (orderType === "delivery" && !address) return { status: 400, error: "Delivery-r jonno address lagbe." };
  if (orderType === "pickup" && !address) address = "Pickup counter - Kasba Kitchen, Kasba";
  if (orderType === "dine_in") {
    if (!tableNo) return { status: 400, error: "Dine-in / QR order er jonno table number lagbe." };
    if (!address) address = "Dine-in Table " + tableNo + " - Kasba Kitchen";
  }
  if (!cartItems.length) return { status: 400, error: "Cart khali. Age menu theke item add korun." };
  if (!["cod", "sslcommerz", "bkash", "nagad", "stripe", "card-demo"].includes(paymentMethod)) {
    return { status: 400, error: "Payment method thik na." };
  }
  let scheduledFor = "";
  if (body.scheduledFor) {
    const when = new Date(body.scheduledFor);
    if (isNaN(when.getTime())) return { status: 400, error: "Scheduled time thik na." };
    if (when.getTime() < Date.now() - 5 * 60000) return { status: 400, error: "Scheduled time future e hote hobe." };
    scheduledFor = when.toISOString();
  }

  const items = [];
  let subtotal = 0;
  for (const cartItem of cartItems) {
    const menuItem = data.menuItems.find((m) => m.id === Number(cartItem.menuItemId));
    const qty = Math.max(1, Math.min(20, Number(cartItem.qty) || 1));
    if (!menuItem || menuItem.available === false) return { status: 400, error: "Ekta item ekhon available na." };
    items.push({ menuItemId: menuItem.id, nameEn: menuItem.nameEn, nameBn: menuItem.nameBn, price: menuItem.price, qty });
    subtotal += menuItem.price * qty;
  }

  // delivery zone (Kasba/Brahmanbaria)
  let zone = null;
  let deliveryFee = orderType === "delivery" ? DELIVERY_FEE : 0;
  if (body.zoneId && orderType === "delivery") {
    zone = data.deliveryZones.find((z) => z.id === body.zoneId);
    if (!zone) return { status: 400, error: "Delivery zone thik na." };
    if (subtotal < zone.minOrder) return { status: 400, error: zone.nameEn + " zone e minimum order ৳" + zone.minOrder };
    deliveryFee = subtotal >= zone.freeAbove ? 0 : zone.fee;
  }
  const subscription = activeSubscription(phone);
  if (subscription && orderType === "delivery") deliveryFee = 0; // Kasba Kitchen Pro free delivery

  // voucher
  let voucherDiscount = 0;
  let voucherCode = "";
  if (body.voucherCode) {
    const voucher = data.vouchers.find((v) => v.code.toUpperCase() === String(body.voucherCode).toUpperCase() && v.active !== false);
    if (!voucher) return { status: 400, error: "Voucher code thik na." };
    if (subtotal < voucher.minOrder) return { status: 400, error: "Ei voucher er jonno minimum order ৳" + voucher.minOrder };
    voucherCode = voucher.code;
    voucherDiscount = Math.round(subtotal * (voucher.discountPercent || 0) / 100);
    if (voucher.freeDelivery) deliveryFee = 0;
  }

  // loyalty redeem: 1 point = 1 taka, subtotal er max 20%
  const account = ensureLoyalty(phone, name);
  let redeemPoints = Math.max(0, Math.floor(Number(body.redeemPoints) || 0));
  if (redeemPoints > 0) {
    const cap = Math.floor(subtotal * 0.2);
    if (redeemPoints > account.points) return { status: 400, error: "Loyalty point kom ache. Balance: " + account.points + " point." };
    if (redeemPoints > cap) return { status: 400, error: "Ek order e max " + cap + " point redeem kora jabe (subtotal er 20%)." };
  }
  const loyaltyDiscount = redeemPoints;
  const discount = voucherDiscount + loyaltyDiscount;
  const etaMins = zone ? zone.etaMins : (orderType === "pickup" ? 20 : orderType === "dine_in" ? 15 : 40);

  const order = {
    id: "ORD-" + data.nextOrderNo++,
    customerName: name, phone, address, paymentMethod,
    paymentStatus: paymentMethod === "cod" ? "pay_on_delivery" : "unpaid",
    status: "pending", items, subtotal, deliveryFee, discount,
    total: Math.max(0, subtotal + deliveryFee - discount + tip),
    voucherCode, note: (body.note || "").trim(), riderId: null,
    orderType, scheduledFor, zoneId: zone ? zone.id : "", zoneName: zone ? zone.nameEn : "",
    tableNo, tip, loyaltyRedeemedPoints: redeemPoints, loyaltyDiscount,
    loyaltyEarnedPoints: 0, etaMins,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
  };
  data.orders.unshift(order);
  if (redeemPoints > 0) addPoints(phone, -redeemPoints, "redeem", order.id, "Order " + order.id + " e point redeem");

  // referral bonus: notun customer bondhur code use korle dujonei 50 point
  const isFirstOrder = data.orders.filter((o) => o.phone === phone).length === 1;
  if (body.referralCode && isFirstOrder && !account.referredBy) {
    const referrer = data.loyaltyAccounts.find((a) =>
      a.referralCode.toUpperCase() === String(body.referralCode).toUpperCase() && a.phone !== phone);
    if (referrer) {
      account.referredBy = referrer.referralCode;
      addPoints(phone, 50, "referral", order.id, "Referral bonus (" + referrer.referralCode + ")");
      addPoints(referrer.phone, 50, "referral", order.id, "Bondhu order koreche (" + order.id + ")");
    }
  }

  const existing = data.customers.find((c) => c.phone === phone);
  if (existing) { existing.name = name; existing.address = address; existing.referralCode = account.referralCode; }
  else data.customers.push({ id: data.nextCustomerId++, name, phone, address,
    referralCode: account.referralCode, referredBy: account.referredBy || "", createdAt: order.createdAt });

  order.etaMins = etaMins;
  notifyOrderTemplate(order, "order_confirmed");
  db.save();
  return { status: 201, order };
}

// ---------------- API handlers ----------------

async function handleApi(req, res, url) {
  const pathname = url.pathname;
  const method = req.method;
  const data = db.data;

  if (pathname === "/api/health") {
    return sendJson(res, 200, { ok: true, app: "Restaurant and Food Services", database: db.usingSqlite ? "sqlite" : "json" });
  }

  if (pathname === "/api/categories" && method === "GET") {
    return sendJson(res, 200, data.categories);
  }

  if (pathname === "/api/menu" && method === "GET") {
    let items = data.menuItems.filter((m) => m.available !== false);
    const category = url.searchParams.get("category");
    const search = (url.searchParams.get("search") || "").toLowerCase();
    if (category && category !== "all") items = items.filter((m) => String(m.categoryId) === String(category));
    if (search) items = items.filter((m) =>
      m.nameEn.toLowerCase().includes(search) || (m.nameBn || "").includes(search) ||
      (m.description || "").toLowerCase().includes(search));
    return sendJson(res, 200, items);
  }

  if (pathname === "/api/vouchers" && method === "GET") {
    return sendJson(res, 200, data.vouchers.filter((v) => v.active !== false));
  }

  // ---- orders ----
  if (pathname === "/api/orders" && method === "POST") {
    const result = createOrder(await readBody(req));
    if (result.error) return sendJson(res, result.status, { error: result.error });
    return sendJson(res, 201, publicOrder(result.order));
  }

  // QR table ordering: table er QR scan kore dine-in order, Food Service queue te jay
  if (pathname === "/api/qr-orders" && method === "POST") {
    const body = await readBody(req);
    body.orderType = "dine_in";
    if (!body.customerName) body.customerName = "Table " + (body.tableNo || "") + " Guest";
    if (!body.phone) body.phone = "01711000000";
    const result = createOrder(body);
    if (result.error) return sendJson(res, result.status, { error: result.error });
    return sendJson(res, 201, Object.assign(publicOrder(result.order),
      { message: "Table " + result.order.tableNo + " order kitchen e geche!" }));
  }

  const reorderMatch = pathname.match(/^\/api\/orders\/([^/]+)\/reorder$/);
  if (reorderMatch && method === "POST") {
    const body = await readBody(req);
    const old = findOrder(reorderMatch[1]);
    if (!old) return sendJson(res, 404, { error: "Order paoa jayni." });
    const result = createOrder({
      customerName: body.customerName || old.customerName,
      phone: body.phone || old.phone,
      address: body.address || old.address,
      paymentMethod: body.paymentMethod || "cod",
      orderType: body.orderType || old.orderType || "delivery",
      zoneId: body.zoneId || old.zoneId || "",
      tableNo: body.tableNo || old.tableNo || null,
      scheduledFor: body.scheduledFor || "",
      tip: body.tip || 0, note: body.note || ("Reorder of " + old.id),
      voucherCode: body.voucherCode || "", redeemPoints: body.redeemPoints || 0,
      items: old.items.map((i) => ({ menuItemId: i.menuItemId, qty: i.qty }))
    });
    if (result.error) return sendJson(res, result.status, { error: result.error });
    return sendJson(res, 201, publicOrder(result.order));
  }

  const tipMatch = pathname.match(/^\/api\/orders\/([^/]+)\/tip$/);
  if (tipMatch && method === "POST") {
    const body = await readBody(req);
    const order = findOrder(tipMatch[1]);
    const tip = Math.max(0, Math.min(500, Number(body.tip) || 0));
    if (!order) return sendJson(res, 404, { error: "Order paoa jayni." });
    if (!tip) return sendJson(res, 400, { error: "Tip amount din (1-500 taka)." });
    order.tip = (order.tip || 0) + tip;
    order.total += tip;
    order.updatedAt = new Date().toISOString();
    notify(order.phone, order.id, "Dhonnobad! Rider tip ৳" + tip + " jog hoyeche (" + order.id + ").");
    db.save();
    return sendJson(res, 200, publicOrder(order));
  }

  if (pathname === "/api/orders" && method === "GET") {
    const phone = url.searchParams.get("phone");
    let orders = data.orders;
    if (phone) orders = orders.filter((o) => o.phone === phone);
    return sendJson(res, 200, orders.map(publicOrder));
  }

  const orderMatch = pathname.match(/^\/api\/orders\/([^/]+)$/);
  if (orderMatch && method === "GET") {
    const order = findOrder(orderMatch[1]);
    if (!order) return sendJson(res, 404, { error: "Order paoa jayni. Order ID check korun." });
    return sendJson(res, 200, publicOrder(order));
  }

  const statusMatch = pathname.match(/^\/api\/orders\/([^/]+)\/status$/);
  if (statusMatch && method === "PATCH") {
    const body = await readBody(req);
    const order = findOrder(statusMatch[1]);
    if (!order) return sendJson(res, 404, { error: "Order paoa jayni." });
    if (!ORDER_STATUSES.includes(body.status)) return sendJson(res, 400, { error: "Status thik na: " + ORDER_STATUSES.join(", ") });
    const previousStatus = order.status;
    order.status = body.status;
    if (body.status === "delivered" && order.paymentMethod === "cod") order.paymentStatus = "paid";
    if (body.status === "cancelled" && previousStatus !== "cancelled" && order.loyaltyRedeemedPoints > 0) {
      addPoints(order.phone, order.loyaltyRedeemedPoints, "cancel_refund", order.id, "Cancel order er point ferot");
    }
    awardLoyaltyIfEligible(order);
    const statusTemplate = { pending: "order_confirmed", confirmed: "order_confirmed",
      preparing: "preparing", on_the_way: "on_the_way", delivered: "delivered" }[body.status];
    if (statusTemplate) notifyOrderTemplate(order, statusTemplate);
    else notify(order.phone, order.id, "Kasba Kitchen: Order " + order.id + " ekhon " + body.status + ".", "custom");
    order.updatedAt = new Date().toISOString();
    db.save();
    return sendJson(res, 200, publicOrder(order));
  }

  const assignMatch = pathname.match(/^\/api\/orders\/([^/]+)\/assign$/);
  if (assignMatch && method === "PATCH") {
    const body = await readBody(req);
    const order = findOrder(assignMatch[1]);
    const rider = data.riders.find((r) => r.id === Number(body.riderId));
    if (!order) return sendJson(res, 404, { error: "Order paoa jayni." });
    if (!rider) return sendJson(res, 404, { error: "Rider paoa jayni." });
    order.riderId = rider.id;
    rider.status = "busy";
    if (order.status === "pending" || order.status === "confirmed" || order.status === "preparing") order.status = "on_the_way";
    notifyOrderTemplate(order, "on_the_way");
    order.updatedAt = new Date().toISOString();
    db.save();
    return sendJson(res, 200, publicOrder(order));
  }

  // ---- reservations ----
  if (pathname === "/api/reservations" && method === "POST") {
    const body = await readBody(req);
    if (!body.customerName || !body.phone || !body.date || !body.time || !body.guests) {
      return sendJson(res, 400, { error: "Name, phone, date, time ar guest songkhya lagbe." });
    }
    const reservation = {
      id: "RSV-" + data.nextReservationNo++,
      customerName: String(body.customerName).trim(),
      phone: String(body.phone).trim(),
      date: body.date,
      time: body.time,
      guests: Number(body.guests),
      tableType: body.tableType || "Family",
      note: (body.note || "").trim(),
      status: "booked",
      createdAt: new Date().toISOString()
    };
    data.reservations.unshift(reservation);
    notifyReservationTemplate(reservation);
    db.save();
    return sendJson(res, 201, reservation);
  }

  if (pathname === "/api/reservations" && method === "GET") {
    const phone = url.searchParams.get("phone");
    let list = data.reservations;
    if (phone) list = list.filter((r) => r.phone === phone);
    return sendJson(res, 200, list);
  }

  const rsvMatch = pathname.match(/^\/api\/reservations\/([^/]+)\/status$/);
  if (rsvMatch && method === "PATCH") {
    const body = await readBody(req);
    const reservation = data.reservations.find((r) => r.id.toLowerCase() === rsvMatch[1].toLowerCase());
    if (!reservation) return sendJson(res, 404, { error: "Reservation paoa jayni." });
    if (!["booked", "confirmed", "cancelled", "completed"].includes(body.status)) {
      return sendJson(res, 400, { error: "Status thik na." });
    }
    reservation.status = body.status;
    db.save();
    return sendJson(res, 200, reservation);
  }

  // ---- riders ----
  if (pathname === "/api/riders" && method === "GET") {
    return sendJson(res, 200, data.riders);
  }
  if (pathname === "/api/riders" && method === "POST") {
    const body = await readBody(req);
    if (!body.name || !body.phone) return sendJson(res, 400, { error: "Rider er name ar phone lagbe." });
    const rider = {
      id: data.nextRiderId++,
      name: String(body.name).trim(),
      phone: String(body.phone).trim(),
      area: body.area || "",
      status: "available",
      vehicle: body.vehicle || "Motorbike"
    };
    data.riders.push(rider);
    db.save();
    return sendJson(res, 201, rider);
  }
  const riderMatch = pathname.match(/^\/api\/riders\/(\d+)$/);
  if (riderMatch && method === "PATCH") {
    const body = await readBody(req);
    const rider = data.riders.find((r) => r.id === Number(riderMatch[1]));
    if (!rider) return sendJson(res, 404, { error: "Rider paoa jayni." });
    if (body.status) rider.status = body.status;
    if (body.area) rider.area = body.area;
    db.save();
    return sendJson(res, 200, rider);
  }

  // ---- reviews ----
  if (pathname === "/api/reviews" && method === "GET") {
    return sendJson(res, 200, data.reviews);
  }
  if (pathname === "/api/reviews" && method === "POST") {
    const body = await readBody(req);
    const rating = Number(body.rating);
    if (!rating || rating < 1 || rating > 5) return sendJson(res, 400, { error: "Rating 1 theke 5 er moddhe din." });
    const review = {
      id: data.nextReviewId++,
      orderId: body.orderId || null,
      customerName: (body.customerName || "Guest").trim(),
      rating,
      comment: (body.comment || "").trim(),
      createdAt: new Date().toISOString()
    };
    data.reviews.unshift(review);
    db.save();
    return sendJson(res, 201, review);
  }

  // ---- payment gateway ----
  if (pathname === "/api/payments/gateways" && method === "GET") {
    return sendJson(res, 200, gateway.publicGateways(gatewaySettings()));
  }

  if (pathname === "/api/payments/create" && method === "POST") {
    const body = await readBody(req);
    const order = findOrder(body.orderId || "");
    const gatewayName = String(body.gateway || "").toLowerCase();
    if (!order) return sendJson(res, 404, { error: "Order paoa jayni. Age order korun, tarpor payment." });
    if (order.status === "cancelled") return sendJson(res, 400, { error: "Cancel kora order e payment neoa jabe na." });
    if (order.paymentStatus === "paid") return sendJson(res, 400, { error: "Ei order er payment agei hoye geche." });
    if (!gateway.GATEWAY_NAMES.includes(gatewayName)) {
      return sendJson(res, 400, { error: "Gateway thik na. Hobe: " + gateway.GATEWAY_NAMES.join(", ") });
    }
    const settings = gatewaySettings();
    const info = gateway.GATEWAY_INFO[gatewayName];
    const payMethod = info.methods.includes(body.method) ? body.method : info.methods[0];

    // amount kokhono frontend theke neoa hoy na - server order total theke ney
    const payment = {
      id: data.nextPaymentId++,
      orderId: order.id,
      gateway: gatewayName,
      method: payMethod,
      amount: order.total,
      currency: "BDT",
      status: "initiated",
      tranId: gateway.makeTranId(),
      gatewayRef: "",
      mode: settings[gatewayName].mode,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    if (!data.payments) data.payments = [];
    data.payments.push(payment);
    order.paymentMethod = gatewayName;

    const baseUrl = "http://" + (req.headers.host || ("localhost:" + PORT));
    const session = await gateway.createSession({
      gateway: gatewayName, method: payMethod, order,
      tranId: payment.tranId, settings, baseUrl
    });
    if (session.error) {
      payment.status = "failed";
      payment.updatedAt = new Date().toISOString();
      syncOrderPaymentStatus(order);
      db.save();
      return sendJson(res, 400, { error: session.error, payment, tranId: payment.tranId });
    }
    payment.status = "pending";
    payment.gatewayRef = session.gatewayRef || "";
    payment.mode = session.mode;
    payment.updatedAt = new Date().toISOString();
    syncOrderPaymentStatus(order);
    db.save();
    return sendJson(res, 201, {
      payment,
      tranId: payment.tranId,
      orderId: order.id,
      amount: payment.amount,
      currency: payment.currency,
      mode: session.mode,
      checkout: session.checkout
    });
  }

  // Gateway callback / IPN. Sandbox checkout screen o ekhanei result pathay.
  // Ek-i callback bar bar eleo (duplicate IPN) ekbar-i credit hobe.
  if (pathname === "/api/payments/callback" && method === "POST") {
    const body = await readBody(req);
    const tranId = body.tran_id || body.tranId || body.merchantInvoiceNumber || "";
    const payment = findPayment(tranId);
    if (!payment) return sendJson(res, 404, { error: "Transaction paoa jayni: " + tranId });

    // amount verify: gateway joto taka bolche, order er total er sathe milte hobe
    const callbackAmount = body.amount !== undefined ? Number(body.amount) : null;
    if (callbackAmount !== null && callbackAmount !== payment.amount) {
      return sendJson(res, 400, {
        error: "Amount mile ni. Expected ৳" + payment.amount + ", callback e esheche ৳" + callbackAmount +
          ". Payment credit kora hoy ni.",
        payment
      });
    }

    const rawStatus = String(body.status || "").toLowerCase();
    let newStatus = null;
    if (["success", "valid", "paid", "completed"].includes(rawStatus)) newStatus = "success";
    else if (["failed", "fail", "invalid"].includes(rawStatus)) newStatus = "failed";
    else if (["cancelled", "cancel", "canceled"].includes(rawStatus)) newStatus = "cancelled";
    else if (["pending", "initiated"].includes(rawStatus)) newStatus = "pending";
    if (!newStatus) return sendJson(res, 400, { error: "Callback status bujha jayni: " + body.status });

    const order = findOrder(payment.orderId);

    // idempotent: success/refunded hoye gele duplicate callback e kichu bodlay na
    if (payment.status === "success" || payment.status === "refunded") {
      return sendJson(res, 200, {
        ok: true, alreadyProcessed: true,
        message: "Ei transaction agei process hoyeche (" + payment.status + "). Duplicate callback e abar credit hoy ni.",
        payment, order: order ? publicOrder(order) : null
      });
    }
    if ((payment.status === "failed" || payment.status === "cancelled") && newStatus !== "success") {
      return sendJson(res, 200, {
        ok: true, alreadyProcessed: true,
        message: "Ei transaction agei " + payment.status + " hoyeche.",
        payment, order: order ? publicOrder(order) : null
      });
    }

    payment.status = newStatus;
    if (body.gateway_ref || body.val_id || body.paymentID || body.bank_tran_id) {
      payment.gatewayRef = String(body.gateway_ref || body.val_id || body.paymentID || body.bank_tran_id);
    }
    payment.updatedAt = new Date().toISOString();
    if (order) {
      syncOrderPaymentStatus(order);
      if (newStatus === "success") awardLoyaltyIfEligible(order);
      notify(order.phone, order.id, "Payment " + newStatus + ": ৳" + payment.amount +
        " (" + payment.gateway + ", " + payment.tranId + ")" +
        (order.loyaltyEarnedPoints ? ". Loyalty point: " + order.loyaltyEarnedPoints : ""));
    }
    db.save();
    return sendJson(res, 200, {
      ok: true, alreadyProcessed: false,
      message: newStatus === "success"
        ? "Payment successful! Transaction ID: " + payment.tranId
        : "Payment " + newStatus + ". Transaction ID: " + payment.tranId,
      payment, order: order ? publicOrder(order) : null
    });
  }

  const paymentMatch = pathname.match(/^\/api\/payments\/([^/]+)$/);
  if (paymentMatch && method === "GET") {
    const payment = findPayment(decodeURIComponent(paymentMatch[1]));
    if (!payment) return sendJson(res, 404, { error: "Transaction paoa jayni." });
    const order = findOrder(payment.orderId);
    return sendJson(res, 200, { payment, order: order ? publicOrder(order) : null });
  }

  // ---- admin: payments ----
  if (pathname === "/api/admin/payments" && method === "GET") {
    let list = (data.payments || []).slice().reverse();
    const gatewayFilter = url.searchParams.get("gateway");
    const statusFilter = url.searchParams.get("status");
    const orderFilter = url.searchParams.get("orderId");
    if (gatewayFilter) list = list.filter((pay) => pay.gateway === gatewayFilter);
    if (statusFilter) list = list.filter((pay) => pay.status === statusFilter);
    if (orderFilter) list = list.filter((pay) => pay.orderId.toLowerCase() === orderFilter.toLowerCase());
    const all = data.payments || [];
    const totals = {
      totalTransactions: all.length,
      successCount: all.filter((pay) => pay.status === "success").length,
      successAmount: all.filter((pay) => pay.status === "success").reduce((sum, pay) => sum + pay.amount, 0),
      failedCount: all.filter((pay) => pay.status === "failed").length,
      cancelledCount: all.filter((pay) => pay.status === "cancelled").length,
      pendingCount: all.filter((pay) => ["initiated", "pending"].includes(pay.status)).length,
      refundedCount: all.filter((pay) => pay.status === "refunded").length,
      refundedAmount: all.filter((pay) => pay.status === "refunded").reduce((sum, pay) => sum + pay.amount, 0)
    };
    return sendJson(res, 200, { payments: list, totals });
  }

  const refundMatch = pathname.match(/^\/api\/admin\/payments\/([^/]+)\/refund$/);
  if (refundMatch && method === "POST") {
    const payment = findPayment(decodeURIComponent(refundMatch[1]));
    if (!payment) return sendJson(res, 404, { error: "Transaction paoa jayni." });
    if (payment.status === "refunded") {
      return sendJson(res, 200, { ok: true, alreadyProcessed: true, message: "Agei refund hoyeche.", payment });
    }
    if (payment.status !== "success") {
      return sendJson(res, 400, { error: "Shudhu successful payment refund kora jay. Eta ekhon: " + payment.status });
    }
    if (payment.mode === "live") {
      // live refund mittha dekhano hobe na - gateway er merchant panel theke korte hobe
      return sendJson(res, 400, {
        error: "Eta LIVE payment. Refund " + gateway.GATEWAY_INFO[payment.gateway].name +
          " merchant panel theke korun (Tran ID: " + payment.tranId + "), tarpor ekhane status miliye nin."
      });
    }
    payment.status = "refunded";
    payment.updatedAt = new Date().toISOString();
    const order = findOrder(payment.orderId);
    if (order) syncOrderPaymentStatus(order);
    db.save();
    return sendJson(res, 200, {
      ok: true,
      message: "Sandbox refund hoyeche: ৳" + payment.amount + " (" + payment.tranId + "). Real taka ferot jay ni, eta test mode.",
      payment, order: order ? publicOrder(order) : null
    });
  }

  if (pathname === "/api/admin/gateway-settings" && method === "GET") {
    return sendJson(res, 200, gateway.maskedSettings(gatewaySettings()));
  }

  if (pathname === "/api/admin/gateway-settings" && method === "PUT") {
    const body = await readBody(req);
    const saved = data.gatewaySettings || gateway.defaultSettings();
    for (const name of gateway.GATEWAY_NAMES) {
      if (!body[name]) continue;
      if (!saved[name]) saved[name] = { enabled: true, mode: "sandbox" };
      if (body[name].enabled !== undefined) saved[name].enabled = !!body[name].enabled;
      if (body[name].mode !== undefined) {
        if (!["sandbox", "live"].includes(body[name].mode)) {
          return sendJson(res, 400, { error: name + " mode hobe sandbox othoba live." });
        }
        saved[name].mode = body[name].mode;
      }
      for (const field of gateway.GATEWAY_FIELDS[name]) {
        const value = body[name][field.key];
        // khali field ba masked value (****1234) ele purono key-i thakbe
        if (value && !String(value).startsWith("****")) saved[name][field.key] = String(value).trim();
      }
    }
    data.gatewaySettings = saved;
    db.save();
    return sendJson(res, 200, {
      ok: true,
      message: "Gateway setting save hoyeche.",
      settings: gateway.maskedSettings(gatewaySettings())
    });
  }


  // ---- v1.2: zones / combos / offers / tables / upsell ----
  if (pathname === "/api/zones" && method === "GET") { ensureCollections(); return sendJson(res, 200, data.deliveryZones); }
  if (pathname === "/api/tables" && method === "GET") { ensureCollections(); return sendJson(res, 200, data.restaurantTables); }
  if (pathname === "/api/combos" && method === "GET") {
    return sendJson(res, 200, data.menuItems.filter((m) => m.isCombo && m.available !== false));
  }
  if (pathname === "/api/offers" && method === "GET") {
    const ends = new Date(); ends.setHours(23, 59, 59, 999);
    return sendJson(res, 200, {
      flashOffer: { title: "Flash Offer - Combo Deals", endsAt: ends.toISOString(),
        secondsLeft: Math.max(0, Math.floor((ends.getTime() - Date.now()) / 1000)) },
      combos: data.menuItems.filter((m) => m.isCombo && m.available !== false),
      vouchers: data.vouchers.filter((v) => v.active !== false)
    });
  }
  if (pathname === "/api/upsell" && method === "GET") {
    const exclude = String(url.searchParams.get("exclude") || "").split(",").map(Number);
    const suggestions = data.menuItems
      .filter((m) => m.available !== false && !exclude.includes(m.id) && (m.categoryId === 6 || m.isCombo))
      .sort((a, b) => b.rating - a.rating).slice(0, 4);
    return sendJson(res, 200, suggestions);
  }

  // ---- v1.2: loyalty / favourites / addresses / history / subscription ----
  const loyaltyMatch = pathname.match(/^\/api\/loyalty\/([^/]+)$/);
  if (loyaltyMatch && method === "GET") {
    const phone = decodeURIComponent(loyaltyMatch[1]);
    const account = ensureLoyalty(phone);
    db.save();
    return sendJson(res, 200, Object.assign({}, account, {
      nextTier: account.tier === "New" ? { tier: "Regular", pointsNeeded: Math.max(0, 200 - account.lifetimePoints) }
        : account.tier === "Regular" ? { tier: "VIP", pointsNeeded: Math.max(0, 1000 - account.lifetimePoints) } : null,
      transactions: data.loyaltyTransactions.filter((x) => x.phone === phone).slice().reverse(),
      subscription: activeSubscription(phone)
    }));
  }
  if (pathname === "/api/favourites" && method === "GET") {
    ensureCollections();
    const phone = url.searchParams.get("phone") || "";
    const list = data.favourites.filter((f) => f.phone === phone).map((f) =>
      Object.assign({}, f, { item: data.menuItems.find((m) => m.id === f.menuItemId) || null }));
    return sendJson(res, 200, list);
  }
  if (pathname === "/api/favourites" && method === "POST") {
    ensureCollections();
    const body = await readBody(req);
    if (!body.phone || !body.menuItemId) return sendJson(res, 400, { error: "Phone ar menuItemId lagbe." });
    if (!data.menuItems.find((m) => m.id === Number(body.menuItemId))) return sendJson(res, 404, { error: "Menu item paoa jayni." });
    let fav = data.favourites.find((f) => f.phone === body.phone && f.menuItemId === Number(body.menuItemId));
    if (!fav) {
      fav = { id: data.nextFavouriteId++, phone: body.phone, menuItemId: Number(body.menuItemId), createdAt: new Date().toISOString() };
      data.favourites.push(fav); db.save();
    }
    return sendJson(res, 201, fav);
  }
  if (pathname === "/api/favourites" && method === "DELETE") {
    ensureCollections();
    const body = await readBody(req);
    const phone = body.phone || url.searchParams.get("phone") || "";
    const menuItemId = Number(body.menuItemId || url.searchParams.get("menuItemId"));
    data.favourites = data.favourites.filter((f) => !(f.phone === phone && f.menuItemId === menuItemId));
    db.save();
    return sendJson(res, 200, { ok: true });
  }
  if (pathname === "/api/addresses" && method === "GET") {
    ensureCollections();
    return sendJson(res, 200, data.savedAddresses.filter((a) => a.phone === (url.searchParams.get("phone") || "")));
  }
  if (pathname === "/api/addresses" && method === "POST") {
    ensureCollections();
    const body = await readBody(req);
    if (!body.phone || !body.address) return sendJson(res, 400, { error: "Phone ar address lagbe." });
    const isDefault = !!body.isDefault || !data.savedAddresses.some((a) => a.phone === body.phone);
    if (isDefault) data.savedAddresses.forEach((a) => { if (a.phone === body.phone) a.isDefault = false; });
    const saved = { id: data.nextAddressId++, phone: body.phone, label: body.label || "Home",
      address: String(body.address).trim(), zoneId: body.zoneId || "", isDefault, createdAt: new Date().toISOString() };
    data.savedAddresses.push(saved); db.save();
    return sendJson(res, 201, saved);
  }
  const addressMatch = pathname.match(/^\/api\/addresses\/(\d+)$/);
  if (addressMatch && method === "DELETE") {
    ensureCollections();
    data.savedAddresses = data.savedAddresses.filter((a) => a.id !== Number(addressMatch[1]));
    db.save();
    return sendJson(res, 200, { ok: true });
  }
  const historyMatch = pathname.match(/^\/api\/customers\/([^/]+)\/history$/);
  if (historyMatch && method === "GET") {
    ensureCollections();
    const phone = decodeURIComponent(historyMatch[1]);
    return sendJson(res, 200, {
      phone,
      orders: data.orders.filter((o) => o.phone === phone).map(publicOrder),
      loyalty: ensureLoyalty(phone),
      favourites: data.favourites.filter((f) => f.phone === phone),
      addresses: data.savedAddresses.filter((a) => a.phone === phone),
      subscription: activeSubscription(phone),
      reservations: data.reservations.filter((r) => r.phone === phone)
    });
  }
  if (pathname === "/api/subscriptions/plans" && method === "GET") {
    ensureCollections(); return sendJson(res, 200, data.subscriptionPlans);
  }
  if (pathname === "/api/subscriptions" && method === "GET") {
    ensureCollections();
    const phone = url.searchParams.get("phone") || "";
    return sendJson(res, 200, { plans: data.subscriptionPlans,
      active: activeSubscription(phone),
      subscriptions: data.subscriptions.filter((x) => x.phone === phone) });
  }
  if (pathname === "/api/subscriptions" && method === "POST") {
    ensureCollections();
    const body = await readBody(req);
    const plan = data.subscriptionPlans.find((x) => x.id === (body.plan || "pro-monthly"));
    if (!body.phone) return sendJson(res, 400, { error: "Phone lagbe." });
    if (!plan) return sendJson(res, 400, { error: "Plan thik na." });
    const existing = activeSubscription(body.phone);
    if (existing) return sendJson(res, 200, Object.assign({}, existing, { message: "Pro subscription age thekei active ache (demo)." }));
    const now = new Date();
    const sub = { id: data.nextSubscriptionId++, phone: body.phone, customerName: body.customerName || "",
      plan: plan.id, price: plan.price, status: "active", startsAt: now.toISOString(),
      endsAt: new Date(now.getTime() + plan.days * 86400000).toISOString(), createdAt: now.toISOString() };
    data.subscriptions.push(sub);
    ensureLoyalty(body.phone, body.customerName || "");
    notify(body.phone, "", "Kasba Kitchen Pro active (demo)! Ekhon sob delivery FREE. Meyad: " + sub.endsAt.slice(0, 10));
    db.save();
    return sendJson(res, 201, Object.assign({}, sub, { message: "Kasba Kitchen Pro active hoyeche (demo, real taka kate ni). Sob delivery ekhon FREE!" }));
  }
  if (pathname === "/api/notifications" && method === "GET") {
    ensureCollections();
    const phone = url.searchParams.get("phone") || "";
    const orderId = url.searchParams.get("orderId") || "";
    let list = data.notifications.slice().reverse();
    if (phone) list = list.filter((n) => n.phone === phone);
    if (orderId) list = list.filter((n) => n.orderId === orderId);
    return sendJson(res, 200, list.slice(0, 100));
  }


  // ---- v1.3: WhatsApp ----
  // Public: shudhu number + enabled (wa.me link er jonno). Kono secret nai ekhane.
  if (pathname === "/api/whatsapp/settings" && method === "GET") {
    const settings = whatsappSettings();
    return sendJson(res, 200, { number: settings.number, enabled: settings.enabled && !!settings.number });
  }
  if (pathname === "/api/admin/whatsapp-settings" && method === "GET") {
    const settings = whatsappSettings();
    return sendJson(res, 200, Object.assign({}, settings,
      { configured: !!settings.number, templateKeys: whatsapp.TEMPLATE_KEYS }));
  }
  if (pathname === "/api/admin/whatsapp-settings" && method === "PUT") {
    const body = await readBody(req);
    const saved = whatsappSettings();
    if (body.enabled !== undefined) saved.enabled = !!body.enabled;
    if (body.number !== undefined) {
      const raw = String(body.number || "").trim();
      if (!raw) saved.number = ""; // number muche fela jay
      else {
        const normalized = whatsapp.normalizeBdNumber(raw);
        if (!normalized) {
          return sendJson(res, 400, { error: "WhatsApp number thik na. Bangladesh mobile number din, jemon +8801XXXXXXXXX othoba 01XXXXXXXXX." });
        }
        saved.number = normalized;
      }
    }
    if (body.templates && typeof body.templates === "object") {
      for (const key of whatsapp.TEMPLATE_KEYS) {
        if (body.templates[key] === undefined) continue;
        const text = String(body.templates[key] || "").trim();
        if (!text) return sendJson(res, 400, { error: "Template '" + key + "' khali rakha jabe na." });
        if (text.length > 1000) return sendJson(res, 400, { error: "Template '" + key + "' onek boro (max 1000 character)." });
        saved.templates[key] = text;
      }
    }
    data.whatsappSettings = saved;
    db.save();
    return sendJson(res, 200, { ok: true,
      message: saved.number
        ? "WhatsApp setting save hoyeche. Number: +" + saved.number
        : "WhatsApp setting save hoyeche, kintu number bosano nai. " + WA_UNSET_MSG,
      settings: Object.assign({}, saved, { configured: !!saved.number }) });
  }
  // Order er WhatsApp message server theke banano: orderId dile save kora order,
  // na dile cart draft (items menu theke price niye hisab server ei kore).
  if (pathname === "/api/whatsapp/order-message" && method === "POST") {
    const body = await readBody(req);
    let order = body.orderId ? findOrder(body.orderId) : null;
    if (body.orderId && !order) return sendJson(res, 404, { error: "Order paoa jayni." });
    if (!order) {
      const cartItems = Array.isArray(body.items) ? body.items : [];
      if (!cartItems.length) return sendJson(res, 400, { error: "Cart khali. Age menu theke item add korun." });
      const items = []; let subtotal = 0;
      for (const cartItem of cartItems) {
        const menuItem = data.menuItems.find((m) => m.id === Number(cartItem.menuItemId));
        const qty = Math.max(1, Math.min(20, Number(cartItem.qty) || 1));
        if (!menuItem) return sendJson(res, 400, { error: "Ekta item paoa jayni." });
        items.push({ menuItemId: menuItem.id, nameEn: menuItem.nameEn, price: menuItem.price, qty });
        subtotal += menuItem.price * qty;
      }
      const orderType = String(body.orderType || "delivery").replace("-", "_");
      let deliveryFee = orderType === "delivery" ? DELIVERY_FEE : 0;
      let zoneName = "";
      if (body.zoneId && orderType === "delivery") {
        const zone = data.deliveryZones.find((z) => z.id === body.zoneId);
        if (zone) { zoneName = zone.nameEn; deliveryFee = subtotal >= zone.freeAbove ? 0 : zone.fee; }
      }
      let discount = 0;
      if (body.voucherCode) {
        const voucher = data.vouchers.find((v) => v.code.toUpperCase() === String(body.voucherCode).toUpperCase() && v.active !== false);
        if (voucher && subtotal >= voucher.minOrder) {
          discount = Math.round(subtotal * (voucher.discountPercent || 0) / 100);
          if (voucher.freeDelivery) deliveryFee = 0;
        }
      }
      const tip = Math.max(0, Math.min(500, Number(body.tip) || 0));
      order = { id: "", customerName: (body.customerName || "").trim(), phone: (body.phone || "").trim(),
        address: (body.address || "").trim(), paymentMethod: body.paymentMethod || "cod",
        paymentStatus: "", items, subtotal, deliveryFee, discount, tip,
        total: Math.max(0, subtotal + deliveryFee - discount + tip),
        orderType, zoneName, tableNo: body.tableNo ? Number(body.tableNo) : null,
        scheduledFor: body.scheduledFor || "", note: (body.note || "").trim() };
    }
    const text = whatsapp.buildOrderMessage(order);
    const settings = whatsappReady(res);
    if (!settings) return; // number na thakle whatsappReady error pathiye diyeche
    return sendJson(res, 200, { configured: true, enabled: true, number: settings.number,
      orderId: order.id || "", total: order.total, text,
      url: whatsapp.waMeUrl(settings.number, text) });
  }
  if (pathname === "/api/whatsapp/reservation-message" && method === "POST") {
    const body = await readBody(req);
    let rsv = body.reservationId
      ? data.reservations.find((r) => r.id.toLowerCase() === String(body.reservationId).toLowerCase()) : null;
    if (body.reservationId && !rsv) return sendJson(res, 404, { error: "Reservation paoa jayni." });
    if (!rsv) {
      if (!body.customerName || !body.phone || !body.date || !body.time) {
        return sendJson(res, 400, { error: "Name, phone, date ar time lagbe." });
      }
      rsv = { id: "", customerName: String(body.customerName).trim(), phone: String(body.phone).trim(),
        date: body.date, time: body.time, guests: Number(body.guests) || 2,
        tableType: body.tableType || "Family", note: (body.note || "").trim() };
    }
    const text = whatsapp.buildReservationMessage(rsv);
    const settings = whatsappReady(res);
    if (!settings) return;
    return sendJson(res, 200, { configured: true, enabled: true, number: settings.number,
      reservationId: rsv.id || "", text, url: whatsapp.waMeUrl(settings.number, text) });
  }
  if (pathname === "/api/whatsapp/help-message" && method === "POST") {
    const body = await readBody(req);
    const order = findOrder(body.orderId || "");
    if (!order) return sendJson(res, 404, { error: "Order paoa jayni. Order ID check korun." });
    const text = whatsapp.buildHelpMessage(order);
    const settings = whatsappReady(res);
    if (!settings) return;
    return sendJson(res, 200, { configured: true, enabled: true, number: settings.number,
      orderId: order.id, text, url: whatsapp.waMeUrl(settings.number, text) });
  }

  // ---- admin: analytics / CRM ----
  if (pathname === "/api/admin/analytics" && method === "GET") {
    ensureCollections();
    const peakHours = Array.from({ length: 24 }, (_, hour) => ({ hour, orders: 0, sales: 0 }));
    const itemCount = {};
    const orderTypes = {}; const zones = {};
    data.orders.forEach((o) => {
      const hour = new Date(o.createdAt).getHours();
      peakHours[hour].orders++; peakHours[hour].sales += o.total;
      orderTypes[o.orderType || "delivery"] = (orderTypes[o.orderType || "delivery"] || 0) + 1;
      const zoneKey = o.zoneName || (o.orderType === "delivery" ? "Default" : o.orderType);
      zones[zoneKey] = (zones[zoneKey] || 0) + 1;
      (o.items || []).forEach((i) => {
        if (!itemCount[i.menuItemId]) itemCount[i.menuItemId] = { menuItemId: i.menuItemId, nameEn: i.nameEn, qty: 0, sales: 0 };
        itemCount[i.menuItemId].qty += i.qty; itemCount[i.menuItemId].sales += i.price * i.qty;
      });
    });
    const tiers = { New: 0, Regular: 0, VIP: 0 };
    data.loyaltyAccounts.forEach((a) => { tiers[a.tier] = (tiers[a.tier] || 0) + 1; });
    return sendJson(res, 200, {
      peakHours,
      busiestHour: peakHours.slice().sort((a, b) => b.orders - a.orders)[0],
      topItems: Object.values(itemCount).sort((a, b) => b.qty - a.qty).slice(0, 10),
      orderTypes, zones, customerTiers: tiers,
      loyalty: { accounts: data.loyaltyAccounts.length,
        pointsOutstanding: data.loyaltyAccounts.reduce((s, a) => s + a.points, 0),
        pointsEarned: data.loyaltyTransactions.filter((x) => x.points > 0).reduce((s, x) => s + x.points, 0),
        pointsRedeemed: Math.abs(data.loyaltyTransactions.filter((x) => x.type === "redeem").reduce((s, x) => s + x.points, 0)) },
      subscriptions: { active: data.subscriptions.filter((x) => x.status === "active" && new Date(x.endsAt) > new Date()).length,
        total: data.subscriptions.length },
      notifications: data.notifications.length,
      scheduledOrders: data.orders.filter((o) => o.scheduledFor).length,
      qrTableOrders: data.orders.filter((o) => o.orderType === "dine_in").length
    });
  }
  if (pathname === "/api/admin/customers" && method === "GET") {
    ensureCollections();
    const list = data.customers.map((c) => {
      const account = data.loyaltyAccounts.find((a) => a.phone === c.phone) || ensureLoyalty(c.phone, c.name);
      const orders = data.orders.filter((o) => o.phone === c.phone);
      return { id: c.id, name: c.name, phone: c.phone, address: c.address,
        tier: account.tier, points: account.points, lifetimePoints: account.lifetimePoints,
        referralCode: account.referralCode, totalOrders: orders.length,
        totalSpent: orders.filter((o) => o.status !== "cancelled").reduce((s, o) => s + o.total, 0),
        subscription: !!activeSubscription(c.phone),
        lastOrderAt: orders.length ? orders[0].createdAt : null };
    }).sort((a, b) => b.totalSpent - a.totalSpent);
    return sendJson(res, 200, list);
  }
  if (pathname === "/api/admin/notifications" && method === "GET") {
    ensureCollections();
    return sendJson(res, 200, data.notifications.slice().reverse().slice(0, 100));
  }

  // ---- admin ----
  if (pathname === "/api/admin/menu" && method === "GET") {
    return sendJson(res, 200, data.menuItems);
  }
  if (pathname === "/api/admin/menu" && method === "POST") {
    const body = await readBody(req);
    if (!body.nameEn || !body.price || !body.categoryId) {
      return sendJson(res, 400, { error: "Item name, price ar category lagbe." });
    }
    const item = {
      id: data.nextMenuId++,
      categoryId: Number(body.categoryId),
      nameEn: String(body.nameEn).trim(),
      nameBn: (body.nameBn || "").trim(),
      price: Number(body.price),
      oldPrice: Number(body.oldPrice) || 0,
      rating: 4.5,
      timeMins: Number(body.timeMins) || 30,
      spicy: !!body.spicy,
      veg: !!body.veg,
      available: body.available !== false,
      icon: body.icon || "🍽️",
      description: (body.description || "").trim(),
      calories: Number(body.calories) || 450, protein: Number(body.protein) || 20,
      allergens: (body.allergens || "none known").trim(),
      spiceLevel: Math.max(0, Math.min(3, Number(body.spiceLevel) || (body.spicy ? 2 : 0))),
      isCombo: !!body.isCombo, comboItems: (body.comboItems || "").trim()
    };
    data.menuItems.push(item);
    db.save();
    return sendJson(res, 201, item);
  }
  const adminMenuMatch = pathname.match(/^\/api\/admin\/menu\/(\d+)$/);
  if (adminMenuMatch && method === "PATCH") {
    const body = await readBody(req);
    const item = data.menuItems.find((m) => m.id === Number(adminMenuMatch[1]));
    if (!item) return sendJson(res, 404, { error: "Menu item paoa jayni." });
    ["nameEn", "nameBn", "description", "icon", "allergens", "comboItems"].forEach((f) => { if (body[f] !== undefined) item[f] = body[f]; });
    ["price", "oldPrice", "categoryId", "timeMins", "calories", "protein", "spiceLevel"].forEach((f) => { if (body[f] !== undefined) item[f] = Number(body[f]); });
    ["available", "spicy", "veg", "isCombo"].forEach((f) => { if (body[f] !== undefined) item[f] = !!body[f]; });
    db.save();
    return sendJson(res, 200, item);
  }
  if (adminMenuMatch && method === "DELETE") {
    const index = data.menuItems.findIndex((m) => m.id === Number(adminMenuMatch[1]));
    if (index === -1) return sendJson(res, 404, { error: "Menu item paoa jayni." });
    data.menuItems.splice(index, 1);
    db.save();
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === "/api/admin/orders" && method === "GET") {
    return sendJson(res, 200, data.orders.map(publicOrder));
  }

  if (pathname === "/api/admin/stats" && method === "GET") {
    const delivered = data.orders.filter((o) => o.status === "delivered");
    const today = new Date().toISOString().slice(0, 10);
    const stats = {
      totalOrders: data.orders.length,
      todayOrders: data.orders.filter((o) => o.createdAt.slice(0, 10) === today).length,
      pendingOrders: data.orders.filter((o) => o.status === "pending").length,
      preparingOrders: data.orders.filter((o) => o.status === "preparing").length,
      onTheWayOrders: data.orders.filter((o) => o.status === "on_the_way").length,
      deliveredOrders: delivered.length,
      cancelledOrders: data.orders.filter((o) => o.status === "cancelled").length,
      totalSales: delivered.reduce((sum, o) => sum + o.total, 0),
      totalCustomers: data.customers.length,
      totalMenuItems: data.menuItems.length,
      totalReservations: data.reservations.length,
      availableRiders: data.riders.filter((r) => r.status === "available").length,
      paymentSuccessAmount: (data.payments || []).filter((pay) => pay.status === "success")
        .reduce((sum, pay) => sum + pay.amount, 0),
      paymentTransactions: (data.payments || []).length,
      averageRating: data.reviews.length
        ? Math.round(data.reviews.reduce((s, r) => s + r.rating, 0) / data.reviews.length * 10) / 10
        : 0
    };
    return sendJson(res, 200, stats);
  }

  return sendJson(res, 404, { error: "Ei API endpoint nai: " + method + " " + pathname });
}

// ---------------- static frontend ----------------

function serveStatic(req, res, url) {
  let filePath = url.pathname === "/" ? "/index.html" : url.pathname;
  filePath = path.join(frontendFolder, path.normalize(filePath));
  if (!filePath.startsWith(frontendFolder)) {
    res.writeHead(403); return res.end("Forbidden");
  }
  fs.readFile(filePath, (err, content) => {
    if (err) {
      // unknown page hole index.html dekhai (single page app)
      fs.readFile(path.join(frontendFolder, "index.html"), (err2, indexContent) => {
        if (err2) { res.writeHead(404); return res.end("Not found"); }
        res.writeHead(200, { "Content-Type": mimeTypes[".html"] });
        res.end(indexContent);
      });
      return;
    }
    res.writeHead(200, { "Content-Type": mimeTypes[path.extname(filePath)] || "application/octet-stream" });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost:" + PORT);
  try {
    if (url.pathname.startsWith("/api/")) await handleApi(req, res, url);
    else serveStatic(req, res, url);
  } catch (err) {
    console.error(err);
    sendJson(res, 500, { error: "Server error: " + err.message });
  }
});

server.listen(PORT, () => {
  console.log("Restaurant and Food Services cholche: http://localhost:" + PORT);
  console.log("Admin panel: website er upore 'Admin' button | Delivery panel: 'Delivery' button");
});
