// Small database layer.
// First choice: node:sqlite (built into Node 22.5+ / 24) -> database/restaurant.db
// Fallback: plain JSON file -> database/data.json (older Node eo cholbe)
// Data is kept in memory as simple objects and saved after every change.
// Chhoto project er jonno eta simple, fast, ar bujhte shohoj.

const fs = require("fs");
const path = require("path");
const seed = require("../database/seed-data");

const dbFolder = path.join(__dirname, "..", "database");
const sqliteFile = path.join(dbFolder, "restaurant.db");
const jsonFile = path.join(dbFolder, "data.json");
const schemaFile = path.join(dbFolder, "schema.sql");

let sqliteDb = null;
try {
  const { DatabaseSync } = require("node:sqlite");
  sqliteDb = new DatabaseSync(sqliteFile);
  sqliteDb.exec(fs.readFileSync(schemaFile, "utf8"));
  // purono database hole notun column gulo jog kori (migration)
  const ensureColumn = (table, column, definition) => {
    const cols = sqliteDb.prepare("PRAGMA table_info(" + table + ")").all().map((r) => r.name);
    if (cols.length && !cols.includes(column)) sqliteDb.exec("ALTER TABLE " + table + " ADD COLUMN " + column + " " + definition);
  };
  [["menu_items","calories","INTEGER DEFAULT 0"],["menu_items","protein","INTEGER DEFAULT 0"],
   ["menu_items","allergens","TEXT"],["menu_items","spice_level","INTEGER DEFAULT 0"],
   ["menu_items","is_combo","INTEGER DEFAULT 0"],["menu_items","combo_items","TEXT"],
   ["orders","order_type","TEXT DEFAULT 'delivery'"],["orders","scheduled_for","TEXT"],
   ["orders","zone_id","TEXT"],["orders","zone_name","TEXT"],["orders","table_no","INTEGER"],
   ["orders","tip","INTEGER DEFAULT 0"],["orders","loyalty_redeemed_points","INTEGER DEFAULT 0"],
   ["orders","loyalty_discount","INTEGER DEFAULT 0"],["orders","loyalty_earned_points","INTEGER DEFAULT 0"],
   ["orders","eta_mins","INTEGER"],["customers","referral_code","TEXT"],["customers","referred_by","TEXT"],
   ["notifications","template","TEXT"],["notifications","wa_link","TEXT"]
  ].forEach(([t,c,d]) => ensureColumn(t,c,d));
  console.log("Database: SQLite ->", sqliteFile);
} catch (err) {
  sqliteDb = null;
  console.log("Database: JSON file (node:sqlite paoa jayni) ->", jsonFile);
}

function freshData() {
  return {
    categories: JSON.parse(JSON.stringify(seed.categories)),
    menuItems: JSON.parse(JSON.stringify(seed.menuItems)),
    riders: JSON.parse(JSON.stringify(seed.riders)),
    vouchers: JSON.parse(JSON.stringify(seed.vouchers)),
    customers: [],
    orders: [],
    payments: [],
    gatewaySettings: null, // null = default (sob gateway sandbox mode e on)
    reservations: [],
    reviews: [],
    deliveryZones: JSON.parse(JSON.stringify(seed.deliveryZones)),
    restaurantTables: JSON.parse(JSON.stringify(seed.restaurantTables)),
    subscriptionPlans: JSON.parse(JSON.stringify(seed.subscriptionPlans)),
    loyaltyAccounts: [],
    loyaltyTransactions: [],
    favourites: [],
    savedAddresses: [],
    subscriptions: [],
    notifications: [],
    whatsappSettings: null, // null = default (on, kintu number bosano nai - Admin theke bosate hobe)
    nextOrderNo: 1001,
    nextReservationNo: 1001,
    nextPaymentId: 1,
    nextMenuId: Math.max(...seed.menuItems.map((m) => m.id)) + 1,
    nextRiderId: Math.max(...seed.riders.map((r) => r.id)) + 1,
    nextReviewId: 1,
    nextLoyaltyTxId: 1,
    nextFavouriteId: 1,
    nextAddressId: 1,
    nextSubscriptionId: 1,
    nextNotificationId: 1,
    nextCustomerId: 1
  };
}

let data = freshData();

function loadFromSqlite() {
  const count = sqliteDb.prepare("SELECT COUNT(*) AS c FROM menu_items").get().c;
  if (!count) return false;

  data.categories = sqliteDb.prepare("SELECT * FROM categories").all().map((r) => ({
    id: r.id, nameEn: r.name_en, nameBn: r.name_bn, icon: r.icon
  }));
  data.menuItems = sqliteDb.prepare("SELECT * FROM menu_items").all().map((r) => ({
    id: r.id, categoryId: r.category_id, nameEn: r.name_en, nameBn: r.name_bn,
    price: r.price, oldPrice: r.old_price, rating: r.rating, timeMins: r.time_mins,
    spicy: !!r.spicy, veg: !!r.veg, available: !!r.available, icon: r.icon,
    description: r.description, calories: r.calories || 0, protein: r.protein || 0,
    allergens: r.allergens || "", spiceLevel: r.spice_level || 0,
    isCombo: !!r.is_combo, comboItems: r.combo_items || ""
  }));
  data.riders = sqliteDb.prepare("SELECT * FROM riders").all();
  data.vouchers = sqliteDb.prepare("SELECT * FROM vouchers").all().map((r) => ({
    id: r.id, code: r.code, discountPercent: r.discount_percent,
    minOrder: r.min_order, freeDelivery: !!r.free_delivery, active: !!r.active
  }));
  data.customers = sqliteDb.prepare("SELECT * FROM customers").all();
  const items = sqliteDb.prepare("SELECT * FROM order_items").all();
  data.orders = sqliteDb.prepare("SELECT * FROM orders ORDER BY created_at DESC").all().map((r) => ({
    id: r.id, customerName: r.customer_name, phone: r.phone, address: r.address,
    paymentMethod: r.payment_method, paymentStatus: r.payment_status, status: r.status,
    subtotal: r.subtotal, deliveryFee: r.delivery_fee, discount: r.discount, total: r.total,
    voucherCode: r.voucher_code, note: r.note, riderId: r.rider_id,
    orderType: r.order_type || "delivery", scheduledFor: r.scheduled_for || "",
    zoneId: r.zone_id || "", zoneName: r.zone_name || "", tableNo: r.table_no || null,
    tip: r.tip || 0, loyaltyRedeemedPoints: r.loyalty_redeemed_points || 0,
    loyaltyDiscount: r.loyalty_discount || 0, loyaltyEarnedPoints: r.loyalty_earned_points || 0,
    etaMins: r.eta_mins || null,
    createdAt: r.created_at, updatedAt: r.updated_at,
    items: items.filter((i) => i.order_id === r.id).map((i) => ({
      menuItemId: i.menu_item_id, nameEn: i.name_en, price: i.price, qty: i.qty
    }))
  }));
  data.reservations = sqliteDb.prepare("SELECT * FROM reservations ORDER BY created_at DESC").all().map((r) => ({
    id: r.id, customerName: r.customer_name, phone: r.phone, date: r.date, time: r.time,
    guests: r.guests, tableType: r.table_type, note: r.note, status: r.status, createdAt: r.created_at
  }));
  data.reviews = sqliteDb.prepare("SELECT * FROM reviews ORDER BY id DESC").all().map((r) => ({
    id: r.id, orderId: r.order_id, customerName: r.customer_name,
    rating: r.rating, comment: r.comment, createdAt: r.created_at
  }));
  try {
    data.payments = sqliteDb.prepare("SELECT * FROM payments ORDER BY id ASC").all().map((r) => ({
      id: r.id, orderId: r.order_id, gateway: r.gateway, method: r.method,
      amount: r.amount, currency: r.currency, status: r.status, tranId: r.tran_id,
      gatewayRef: r.gateway_ref || "", mode: r.mode || "sandbox",
      createdAt: r.created_at, updatedAt: r.updated_at
    }));
    const settingRows = sqliteDb.prepare("SELECT * FROM gateway_settings").all();
    if (settingRows.length) {
      data.gatewaySettings = {};
      settingRows.forEach((r) => {
        let cfg = {};
        try { cfg = JSON.parse(r.config_json || "{}"); } catch (e) { cfg = {}; }
        data.gatewaySettings[r.gateway] = Object.assign(cfg, { enabled: !!r.enabled, mode: r.mode });
      });
    }
  } catch (e) {
    // purono database e payments table na thakle khali diye shuru
    data.payments = data.payments || [];
  }
  try {
    const zones = sqliteDb.prepare("SELECT * FROM delivery_zones").all();
    if (zones.length) data.deliveryZones = zones.map((r) => ({ id: r.id, nameEn: r.name_en, nameBn: r.name_bn, fee: r.fee, minOrder: r.min_order, freeAbove: r.free_above, etaMins: r.eta_mins }));
    const tables = sqliteDb.prepare("SELECT * FROM restaurant_tables").all();
    if (tables.length) data.restaurantTables = tables.map((r) => ({ id: r.id, tableNo: r.table_no, seats: r.seats, zone: r.zone, qrCode: r.qr_code }));
    data.loyaltyAccounts = sqliteDb.prepare("SELECT * FROM loyalty_accounts").all().map((r) => ({
      phone: r.phone, customerName: r.customer_name, points: r.points, lifetimePoints: r.lifetime_points,
      tier: r.tier, referralCode: r.referral_code, referredBy: r.referred_by || "", updatedAt: r.updated_at }));
    data.loyaltyTransactions = sqliteDb.prepare("SELECT * FROM loyalty_transactions ORDER BY id ASC").all().map((r) => ({
      id: r.id, phone: r.phone, orderId: r.order_id, type: r.type, points: r.points, note: r.note, createdAt: r.created_at }));
    data.favourites = sqliteDb.prepare("SELECT * FROM favourites ORDER BY id ASC").all().map((r) => ({
      id: r.id, phone: r.phone, menuItemId: r.menu_item_id, createdAt: r.created_at }));
    data.savedAddresses = sqliteDb.prepare("SELECT * FROM saved_addresses ORDER BY id ASC").all().map((r) => ({
      id: r.id, phone: r.phone, label: r.label, address: r.address, zoneId: r.zone_id || "", isDefault: !!r.is_default, createdAt: r.created_at }));
    data.subscriptions = sqliteDb.prepare("SELECT * FROM subscriptions ORDER BY id ASC").all().map((r) => ({
      id: r.id, phone: r.phone, customerName: r.customer_name, plan: r.plan, price: r.price, status: r.status,
      startsAt: r.starts_at, endsAt: r.ends_at, createdAt: r.created_at }));
    data.notifications = sqliteDb.prepare("SELECT * FROM notifications ORDER BY id ASC").all().map((r) => ({
      id: r.id, phone: r.phone, orderId: r.order_id, channel: r.channel, message: r.message,
      template: r.template || "custom", waLink: r.wa_link || "", status: r.status, createdAt: r.created_at }));
    try {
      const waRow = sqliteDb.prepare("SELECT * FROM whatsapp_settings WHERE id = 1").get();
      if (waRow) {
        let templates = {};
        try { templates = JSON.parse(waRow.templates_json || "{}"); } catch (e) { templates = {}; }
        data.whatsappSettings = { enabled: !!waRow.enabled, number: waRow.number || "", templates };
      }
    } catch (e) { /* purono db te table na thakle default */ }
  } catch (e) { /* purono db te table na thakle seed/default thakbe */ }
  // counters abar hisab kore neoa hoy
  const orderNos = data.orders.map((o) => parseInt(String(o.id).replace("ORD-", ""), 10)).filter(Boolean);
  const rsvNos = data.reservations.map((o) => parseInt(String(o.id).replace("RSV-", ""), 10)).filter(Boolean);
  data.nextOrderNo = orderNos.length ? Math.max(...orderNos) + 1 : 1001;
  data.nextReservationNo = rsvNos.length ? Math.max(...rsvNos) + 1 : 1001;
  data.nextMenuId = Math.max(...data.menuItems.map((m) => m.id), 0) + 1;
  data.nextRiderId = Math.max(...data.riders.map((r) => r.id), 0) + 1;
  data.nextReviewId = Math.max(...data.reviews.map((r) => r.id), 0) + 1;
  data.nextPaymentId = Math.max(...(data.payments || []).map((pay) => pay.id), 0) + 1;
  data.nextLoyaltyTxId = Math.max(...(data.loyaltyTransactions || []).map((x) => x.id), 0) + 1;
  data.nextFavouriteId = Math.max(...(data.favourites || []).map((x) => x.id), 0) + 1;
  data.nextAddressId = Math.max(...(data.savedAddresses || []).map((x) => x.id), 0) + 1;
  data.nextSubscriptionId = Math.max(...(data.subscriptions || []).map((x) => x.id), 0) + 1;
  data.nextNotificationId = Math.max(...(data.notifications || []).map((x) => x.id), 0) + 1;
  data.nextCustomerId = Math.max(...data.customers.map((x) => x.id || 0), 0) + 1;
  return true;
}

function saveToSqlite() {
  sqliteDb.exec("BEGIN");
  try {
    for (const t of ["whatsapp_settings", "notifications", "subscriptions", "saved_addresses", "favourites", "loyalty_transactions", "loyalty_accounts", "restaurant_tables", "delivery_zones", "payments", "gateway_settings", "order_items", "reviews", "orders", "reservations", "customers", "menu_items", "categories", "riders", "vouchers"]) {
      sqliteDb.exec("DELETE FROM " + t);
    }
    const insCat = sqliteDb.prepare("INSERT INTO categories (id,name_en,name_bn,icon) VALUES (?,?,?,?)");
    data.categories.forEach((c) => insCat.run(c.id, c.nameEn, c.nameBn, c.icon));
    const insMenu = sqliteDb.prepare("INSERT INTO menu_items (id,category_id,name_en,name_bn,price,old_price,rating,time_mins,spicy,veg,available,icon,description,calories,protein,allergens,spice_level,is_combo,combo_items) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
    data.menuItems.forEach((m) => insMenu.run(m.id, m.categoryId, m.nameEn, m.nameBn || "", m.price, m.oldPrice || 0, m.rating || 0, m.timeMins || 30, m.spicy ? 1 : 0, m.veg ? 1 : 0, m.available === false ? 0 : 1, m.icon || "🍽️", m.description || "", m.calories || 0, m.protein || 0, m.allergens || "", m.spiceLevel || 0, m.isCombo ? 1 : 0, m.comboItems || ""));
    const insRider = sqliteDb.prepare("INSERT INTO riders (id,name,phone,area,status,vehicle) VALUES (?,?,?,?,?,?)");
    data.riders.forEach((r) => insRider.run(r.id, r.name, r.phone || "", r.area || "", r.status || "available", r.vehicle || ""));
    const insVoucher = sqliteDb.prepare("INSERT INTO vouchers (id,code,discount_percent,min_order,free_delivery,active) VALUES (?,?,?,?,?,?)");
    data.vouchers.forEach((v) => insVoucher.run(v.id, v.code, v.discountPercent || 0, v.minOrder || 0, v.freeDelivery ? 1 : 0, v.active === false ? 0 : 1));
    const insCustomer = sqliteDb.prepare("INSERT INTO customers (id,name,phone,address,created_at,referral_code,referred_by) VALUES (?,?,?,?,?,?,?)");
    data.customers.forEach((c) => insCustomer.run(c.id, c.name, c.phone, c.address || "", c.createdAt || new Date().toISOString(), c.referralCode || c.referral_code || "", c.referredBy || c.referred_by || ""));
    const insOrder = sqliteDb.prepare("INSERT INTO orders (id,customer_name,phone,address,payment_method,payment_status,status,subtotal,delivery_fee,discount,total,voucher_code,note,rider_id,created_at,updated_at,order_type,scheduled_for,zone_id,zone_name,table_no,tip,loyalty_redeemed_points,loyalty_discount,loyalty_earned_points,eta_mins) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
    const insItem = sqliteDb.prepare("INSERT INTO order_items (order_id,menu_item_id,name_en,price,qty) VALUES (?,?,?,?,?)");
    data.orders.forEach((o) => {
      insOrder.run(o.id, o.customerName, o.phone, o.address, o.paymentMethod, o.paymentStatus, o.status, o.subtotal, o.deliveryFee, o.discount, o.total, o.voucherCode || "", o.note || "", o.riderId || null, o.createdAt, o.updatedAt || o.createdAt, o.orderType || "delivery", o.scheduledFor || "", o.zoneId || "", o.zoneName || "", o.tableNo || null, o.tip || 0, o.loyaltyRedeemedPoints || 0, o.loyaltyDiscount || 0, o.loyaltyEarnedPoints || 0, o.etaMins || null);
      (o.items || []).forEach((i) => insItem.run(o.id, i.menuItemId, i.nameEn, i.price, i.qty));
    });
    const insRsv = sqliteDb.prepare("INSERT INTO reservations (id,customer_name,phone,date,time,guests,table_type,note,status,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)");
    data.reservations.forEach((r) => insRsv.run(r.id, r.customerName, r.phone, r.date, r.time, r.guests, r.tableType || "", r.note || "", r.status, r.createdAt));
    const insReview = sqliteDb.prepare("INSERT INTO reviews (id,order_id,customer_name,rating,comment,created_at) VALUES (?,?,?,?,?,?)");
    data.reviews.forEach((r) => insReview.run(r.id, r.orderId || null, r.customerName || "", r.rating, r.comment || "", r.createdAt));
    const insPayment = sqliteDb.prepare("INSERT INTO payments (id,order_id,gateway,method,amount,currency,status,tran_id,gateway_ref,mode,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)");
    (data.payments || []).forEach((pay) => insPayment.run(pay.id, pay.orderId, pay.gateway, pay.method || "", pay.amount, pay.currency || "BDT", pay.status, pay.tranId, pay.gatewayRef || "", pay.mode || "sandbox", pay.createdAt, pay.updatedAt || pay.createdAt));
    if (data.gatewaySettings) {
      const insSetting = sqliteDb.prepare("INSERT INTO gateway_settings (gateway,enabled,mode,config_json) VALUES (?,?,?,?)");
      Object.keys(data.gatewaySettings).forEach((name) => {
        const cfg = Object.assign({}, data.gatewaySettings[name]);
        const enabled = cfg.enabled === false ? 0 : 1;
        const mode = cfg.mode || "sandbox";
        delete cfg.enabled; delete cfg.mode;
        insSetting.run(name, enabled, mode, JSON.stringify(cfg));
      });
    }
    const insZone = sqliteDb.prepare("INSERT INTO delivery_zones (id,name_en,name_bn,fee,min_order,free_above,eta_mins) VALUES (?,?,?,?,?,?,?)");
    (data.deliveryZones || []).forEach((z) => insZone.run(z.id, z.nameEn, z.nameBn || "", z.fee, z.minOrder, z.freeAbove, z.etaMins));
    const insTable = sqliteDb.prepare("INSERT INTO restaurant_tables (id,table_no,seats,zone,qr_code) VALUES (?,?,?,?,?)");
    (data.restaurantTables || []).forEach((t) => insTable.run(t.id, t.tableNo, t.seats, t.zone || "", t.qrCode || ""));
    const insLoyalty = sqliteDb.prepare("INSERT INTO loyalty_accounts (phone,customer_name,points,lifetime_points,tier,referral_code,referred_by,updated_at) VALUES (?,?,?,?,?,?,?,?)");
    (data.loyaltyAccounts || []).forEach((a) => insLoyalty.run(a.phone, a.customerName || "", a.points || 0, a.lifetimePoints || 0, a.tier || "New", a.referralCode || "", a.referredBy || "", a.updatedAt || new Date().toISOString()));
    const insLoyaltyTx = sqliteDb.prepare("INSERT INTO loyalty_transactions (id,phone,order_id,type,points,note,created_at) VALUES (?,?,?,?,?,?,?)");
    (data.loyaltyTransactions || []).forEach((x) => insLoyaltyTx.run(x.id, x.phone, x.orderId || "", x.type, x.points, x.note || "", x.createdAt));
    const insFav = sqliteDb.prepare("INSERT INTO favourites (id,phone,menu_item_id,created_at) VALUES (?,?,?,?)");
    (data.favourites || []).forEach((x) => insFav.run(x.id, x.phone, x.menuItemId, x.createdAt));
    const insAddr = sqliteDb.prepare("INSERT INTO saved_addresses (id,phone,label,address,zone_id,is_default,created_at) VALUES (?,?,?,?,?,?,?)");
    (data.savedAddresses || []).forEach((x) => insAddr.run(x.id, x.phone, x.label || "Home", x.address, x.zoneId || "", x.isDefault ? 1 : 0, x.createdAt));
    const insSub = sqliteDb.prepare("INSERT INTO subscriptions (id,phone,customer_name,plan,price,status,starts_at,ends_at,created_at) VALUES (?,?,?,?,?,?,?,?,?)");
    (data.subscriptions || []).forEach((x) => insSub.run(x.id, x.phone, x.customerName || "", x.plan, x.price, x.status || "active", x.startsAt, x.endsAt, x.createdAt));
    const insNotif = sqliteDb.prepare("INSERT INTO notifications (id,phone,order_id,channel,message,status,created_at,template,wa_link) VALUES (?,?,?,?,?,?,?,?,?)");
    (data.notifications || []).forEach((x) => insNotif.run(x.id, x.phone, x.orderId || "", x.channel, x.message, x.status || "simulated", x.createdAt, x.template || "custom", x.waLink || ""));
    if (data.whatsappSettings) {
      sqliteDb.prepare("INSERT INTO whatsapp_settings (id,enabled,number,templates_json,updated_at) VALUES (1,?,?,?,?)")
        .run(data.whatsappSettings.enabled === false ? 0 : 1, data.whatsappSettings.number || "",
          JSON.stringify(data.whatsappSettings.templates || {}), new Date().toISOString());
    }
    sqliteDb.exec("COMMIT");
  } catch (err) {
    sqliteDb.exec("ROLLBACK");
    console.error("SQLite save failed:", err.message);
  }
}

function save() {
  if (sqliteDb) saveToSqlite();
  else fs.writeFileSync(jsonFile, JSON.stringify(data, null, 2));
}

// ---- load on startup ----
if (sqliteDb) {
  if (!loadFromSqlite()) save(); // first run: seed boshao
} else if (fs.existsSync(jsonFile)) {
  try { data = Object.assign(freshData(), JSON.parse(fs.readFileSync(jsonFile, "utf8"))); }
  catch (e) { console.error("data.json pora jayni, seed diye shuru:", e.message); save(); }
} else {
  save();
}

module.exports = {
  get data() { return data; },
  save,
  usingSqlite: !!sqliteDb
};
