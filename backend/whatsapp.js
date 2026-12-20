// WhatsApp click-to-chat helper (v1.3)
// wa.me link banano hoy - kono API key lage na, customer er WhatsApp khule
// message ta ready thake, customer nije Send chap dey.
// Real auto-send (customer ke nije nije message) chaile Meta WhatsApp
// Business Cloud API lagbe - README.md te steps ache. Ekhane kono token nai.

const TEMPLATE_KEYS = ["order_confirmed", "preparing", "on_the_way", "delivered", "reservation"];

const DEFAULT_TEMPLATES = {
  order_confirmed:
    "Assalamu alaikum {name}! Kasba Kitchen theke bolchi. Apnar order {orderId} confirm hoyeche. " +
    "Mot: ৳{total}. Payment: {payment}. Pray {eta} minute e peye jaben, In Sha Allah. Dhonnobad!",
  preparing:
    "Assalamu alaikum {name}! Apnar order {orderId} ekhon kitchen e toiri hocche. Mot: ৳{total}.",
  on_the_way:
    "Assalamu alaikum {name}! Apnar order {orderId} rider niye ber hoyechen. " +
    "Pray {eta} minute e pouche jabe. Mot: ৳{total} ({payment}).",
  delivered:
    "Alhamdulillah {name}! Apnar order {orderId} delivery hoye geche. Mot: ৳{total}. " +
    "Khabar kemon laglo janaben. Abar order korben, In Sha Allah!",
  reservation:
    "Assalamu alaikum {name}! Kasba Kitchen e apnar table booking {reservationId} confirm: " +
    "{date}, {time}, {guests} jon, {tableType} table. Somoy moto chole ashben, In Sha Allah!"
};

function defaultSettings() {
  return { enabled: true, number: "", templates: Object.assign({}, DEFAULT_TEMPLATES) };
}

// Bangladesh mobile number wa.me format e neoa: 8801XXXXXXXXX
// Accept kore: 01XXXXXXXXX, +8801XXXXXXXXX, 8801XXXXXXXXX, majhe space/dash
// Vul hole null ferot dey - kokhono guess kore number banano hoy na.
function normalizeBdNumber(raw) {
  let digits = String(raw || "").replace(/[^\d]/g, "");
  if (!digits) return "";
  if (digits.startsWith("880")) digits = digits;
  else if (digits.startsWith("0")) digits = "88" + digits;
  else if (digits.startsWith("1") && digits.length === 10) digits = "880" + digits;
  if (!/^8801[3-9]\d{8}$/.test(digits)) return null;
  return digits;
}

function resolveSettings(saved) {
  const base = defaultSettings();
  if (!saved || typeof saved !== "object") return base;
  return {
    enabled: saved.enabled !== false,
    number: saved.number ? (normalizeBdNumber(saved.number) || "") : "",
    templates: Object.assign({}, base.templates, saved.templates || {})
  };
}

// {orderId} {name} {total} er moto placeholder puron kora
function fillTemplate(template, values) {
  return String(template || "").replace(/\{(\w+)\}/g, (match, key) =>
    values[key] === undefined || values[key] === null ? "" : String(values[key]));
}

function waMeUrl(number, text) {
  const normalized = normalizeBdNumber(number);
  if (!normalized) return "";
  return "https://wa.me/" + normalized + (text ? "?text=" + encodeURIComponent(text) : "");
}

function paymentLabel(order) {
  const labels = { cod: "Cash on Delivery", sslcommerz: "SSLCommerz", bkash: "bKash",
    nagad: "Nagad", stripe: "Stripe", "card-demo": "Card (demo)" };
  const name = labels[order.paymentMethod] || order.paymentMethod || "Cash on Delivery";
  return name + (order.paymentStatus ? " (" + order.paymentStatus + ")" : "");
}

function orderTypeLabel(order) {
  if (order.orderType === "pickup") return "Pickup (nije niye jabo)";
  if (order.orderType === "dine_in") return "Dine-in, Table " + (order.tableNo || "");
  return "Delivery" + (order.zoneName ? " - " + order.zoneName : "");
}

function itemsText(items) {
  return (items || []).map((i) =>
    "- " + i.nameEn + " x " + i.qty + " = ৳" + (i.price * i.qty)).join("\n");
}

// Customer restaurant ke je message pathabe (Order on WhatsApp)
function buildOrderMessage(order) {
  const lines = [
    "Assalamu alaikum Kasba Kitchen! Ami ekta order korte chai.",
    order.id ? "Order ID: " + order.id : "",
    "",
    itemsText(order.items),
    "",
    "Subtotal: ৳" + order.subtotal,
    order.discount ? "Discount: -৳" + order.discount : "",
    order.deliveryFee ? "Delivery fee: ৳" + order.deliveryFee : "Delivery fee: FREE / ৳0",
    order.tip ? "Rider tip: ৳" + order.tip : "",
    "Mot / Total: ৳" + order.total,
    "",
    "Name: " + order.customerName,
    "Phone: " + order.phone,
    "Address: " + order.address,
    "Order type: " + orderTypeLabel(order),
    order.scheduledFor ? "Scheduled time: " + new Date(order.scheduledFor).toLocaleString("en-GB") : "",
    "Payment: " + paymentLabel(order),
    order.note ? "Note: " + order.note : ""
  ];
  return lines.filter((l) => l !== "").join("\n");
}

function buildReservationMessage(rsv) {
  return [
    "Assalamu alaikum Kasba Kitchen! Ami table book korte chai.",
    rsv.id ? "Booking ID: " + rsv.id : "",
    "Name: " + rsv.customerName,
    "Phone: " + rsv.phone,
    "Date: " + rsv.date,
    "Time: " + rsv.time,
    "Guests: " + rsv.guests + " jon",
    "Table: " + (rsv.tableType || "Family"),
    rsv.note ? "Note: " + rsv.note : ""
  ].filter(Boolean).join("\n");
}

function buildHelpMessage(order) {
  return "Assalamu alaikum Kasba Kitchen! Amar order " + order.id +
    " niye jante chai. Status ekhon: " + order.status +
    ". Mot: ৳" + order.total + ". Name: " + order.customerName +
    ", Phone: " + order.phone + ".";
}

function templateValuesForOrder(order) {
  return {
    orderId: order.id, name: order.customerName, phone: order.phone,
    total: order.total, status: order.status, payment: paymentLabel(order),
    address: order.address, items: itemsText(order.items),
    eta: order.etaMins || 40, restaurant: "Kasba Kitchen"
  };
}

function templateValuesForReservation(rsv) {
  return {
    reservationId: rsv.id, name: rsv.customerName, phone: rsv.phone,
    date: rsv.date, time: rsv.time, guests: rsv.guests,
    tableType: rsv.tableType || "Family", restaurant: "Kasba Kitchen"
  };
}

module.exports = {
  TEMPLATE_KEYS, DEFAULT_TEMPLATES, defaultSettings, normalizeBdNumber,
  resolveSettings, fillTemplate, waMeUrl, buildOrderMessage,
  buildReservationMessage, buildHelpMessage,
  templateValuesForOrder, templateValuesForReservation
};
