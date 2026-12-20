// Payment gateway module: SSLCommerz, bKash, Nagad, Stripe
//
// IMPORTANT (sotto kotha):
// - Default mode = "sandbox". Sandbox e kono real taka kate na, baire kono
//   API call o hoy na. Website er vitorei ekta demo gateway checkout page
//   dekhay, jekhane Success / Fail / Cancel chap diye puro flow test kora jay.
// - "live" mode e real taka nite hole prottek gateway er merchant account
//   theke paoa key lagbe (README.md te step deoa ache). Key na thakle live
//   payment clear error dibe - kokhono mittha "paid" dekhabe na.
// - Key rakhar best jayga environment variable. Admin Panel thekeo save kora
//   jay (local test er jonno), kintu live key kokhono GitHub / zip e pathaben na.
//
// Config priority: environment variable > Admin Panel setting > default sandbox.

const https = require("https");
const crypto = require("crypto");

// prottek gateway er setting field gulo. secret: true hole admin API te mask kore dekhay.
const GATEWAY_FIELDS = {
  sslcommerz: [
    { key: "storeId", label: "Store ID", secret: false, env: "SSLCOMMERZ_STORE_ID" },
    { key: "storePassword", label: "Store Password", secret: true, env: "SSLCOMMERZ_STORE_PASSWORD" }
  ],
  bkash: [
    { key: "appKey", label: "App Key", secret: false, env: "BKASH_APP_KEY" },
    { key: "appSecret", label: "App Secret", secret: true, env: "BKASH_APP_SECRET" },
    { key: "username", label: "Username", secret: false, env: "BKASH_USERNAME" },
    { key: "password", label: "Password", secret: true, env: "BKASH_PASSWORD" },
    { key: "merchantNumber", label: "Merchant bKash Number", secret: false, env: "BKASH_MERCHANT_NUMBER" }
  ],
  nagad: [
    { key: "merchantId", label: "Merchant ID", secret: false, env: "NAGAD_MERCHANT_ID" },
    { key: "merchantNumber", label: "Merchant Nagad Number", secret: false, env: "NAGAD_MERCHANT_NUMBER" },
    { key: "publicKey", label: "PG Public Key", secret: true, env: "NAGAD_PUBLIC_KEY" },
    { key: "privateKey", label: "Merchant Private Key", secret: true, env: "NAGAD_PRIVATE_KEY" }
  ],
  stripe: [
    { key: "publishableKey", label: "Publishable Key (pk_...)", secret: false, env: "STRIPE_PUBLISHABLE_KEY" },
    { key: "secretKey", label: "Secret Key (sk_...)", secret: true, env: "STRIPE_SECRET_KEY" }
  ]
};

const GATEWAY_INFO = {
  sslcommerz: {
    name: "SSLCommerz",
    icon: "💳",
    blurb: "Card + bKash + Nagad + bank, sob ek gateway te (Bangladesh er jonno best)",
    methods: ["card", "bkash", "nagad", "bank"],
    // live payment er jonno obosshoi lagbe
    requiredLiveKeys: ["storeId", "storePassword"]
  },
  bkash: {
    name: "bKash",
    icon: "📱",
    blurb: "bKash merchant payment (Tokenized Checkout)",
    methods: ["bkash"],
    requiredLiveKeys: ["appKey", "appSecret", "username", "password"]
  },
  nagad: {
    name: "Nagad",
    icon: "📱",
    blurb: "Nagad merchant payment",
    methods: ["nagad"],
    requiredLiveKeys: ["merchantId", "publicKey", "privateKey"]
  },
  stripe: {
    name: "Stripe",
    icon: "💳",
    blurb: "International card payment (Visa/Mastercard/Amex)",
    methods: ["card"],
    requiredLiveKeys: ["secretKey"]
  }
};

const GATEWAY_NAMES = Object.keys(GATEWAY_INFO);

function defaultSettings() {
  const settings = {};
  for (const name of GATEWAY_NAMES) {
    settings[name] = { enabled: true, mode: "sandbox" };
    for (const field of GATEWAY_FIELDS[name]) settings[name][field.key] = "";
  }
  return settings;
}

// save kora setting + env variable miliye final config banay
function resolveSettings(saved) {
  const settings = defaultSettings();
  if (saved && typeof saved === "object") {
    for (const name of GATEWAY_NAMES) {
      if (!saved[name]) continue;
      if (saved[name].enabled !== undefined) settings[name].enabled = !!saved[name].enabled;
      if (["sandbox", "live"].includes(saved[name].mode)) settings[name].mode = saved[name].mode;
      for (const field of GATEWAY_FIELDS[name]) {
        if (saved[name][field.key]) settings[name][field.key] = String(saved[name][field.key]);
      }
    }
  }
  // environment variable thakle setai final (live key rakhar safe jayga)
  for (const name of GATEWAY_NAMES) {
    const modeEnv = process.env[name.toUpperCase() + "_MODE"];
    if (["sandbox", "live"].includes(modeEnv)) settings[name].mode = modeEnv;
    for (const field of GATEWAY_FIELDS[name]) {
      if (process.env[field.env]) settings[name][field.key] = process.env[field.env];
    }
  }
  return settings;
}

function maskValue(value) {
  if (!value) return "";
  const text = String(value);
  return "****" + text.slice(-4);
}

// Admin Panel e dekhanor jonno: secret key mask kore, full key kokhono pathay na
function maskedSettings(settings) {
  const result = {};
  for (const name of GATEWAY_NAMES) {
    const cfg = settings[name];
    result[name] = {
      name: GATEWAY_INFO[name].name,
      icon: GATEWAY_INFO[name].icon,
      blurb: GATEWAY_INFO[name].blurb,
      enabled: cfg.enabled,
      mode: cfg.mode,
      configured: GATEWAY_INFO[name].requiredLiveKeys.every((k) => !!cfg[k]),
      fields: GATEWAY_FIELDS[name].map((field) => ({
        key: field.key,
        label: field.label,
        secret: field.secret,
        env: field.env,
        value: field.secret ? maskValue(cfg[field.key]) : (cfg[field.key] || ""),
        hasValue: !!cfg[field.key],
        fromEnv: !!process.env[field.env]
      }))
    };
  }
  return result;
}

// customer checkout e dekhanor jonno (key chara, shudhu enabled/mode)
function publicGateways(settings) {
  return GATEWAY_NAMES
    .filter((name) => settings[name].enabled)
    .map((name) => ({
      id: name,
      name: GATEWAY_INFO[name].name,
      icon: GATEWAY_INFO[name].icon,
      blurb: GATEWAY_INFO[name].blurb,
      methods: GATEWAY_INFO[name].methods,
      mode: settings[name].mode
    }));
}

function makeTranId() {
  // jemon: TXN-20261220-8F3K2A91 (unique, gateway teo pathano jay)
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  return "TXN-" + date + "-" + crypto.randomBytes(4).toString("hex").toUpperCase();
}

// chhoto https POST helper (built-in module, npm lagbe na)
function httpsPost(hostname, pathName, headers, body) {
  return new Promise((resolve, reject) => {
    const req = https.request(
      { hostname, path: pathName, method: "POST", headers, timeout: 15000 },
      (res) => {
        let raw = "";
        res.on("data", (chunk) => { raw += chunk; });
        res.on("end", () => {
          let json = {};
          try { json = JSON.parse(raw); } catch (e) { json = { raw }; }
          resolve({ statusCode: res.statusCode, json });
        });
      }
    );
    req.on("timeout", () => req.destroy(new Error("Gateway timeout")));
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

// ------------------------------------------------------------------
// Payment session toiri kora.
// Sandbox: website er demo checkout screen er info ferot dey (bairer call nai).
// Live: key thakle ashol gateway API call kore redirect URL ney;
//       key na thakle clear error - mittha success kokhono na.
// ------------------------------------------------------------------
async function createSession({ gateway, method, order, tranId, settings, baseUrl }) {
  const info = GATEWAY_INFO[gateway];
  if (!info) return { error: "Ei gateway nai: " + gateway };
  const cfg = settings[gateway];
  if (!cfg.enabled) return { error: info.name + " ekhon off kora ache. Onno payment method nin." };

  if (cfg.mode === "sandbox") {
    return {
      mode: "sandbox",
      gateway,
      method: method || info.methods[0],
      checkout: {
        type: "sandbox",
        title: info.name + " Sandbox Checkout",
        note: "Eta TEST mode. Real taka katbe na. Niche demo info diye Success / Fail / Cancel test korun.",
        testHints: sandboxHints(gateway)
      }
    };
  }

  // ---- live mode ----
  const missing = info.requiredLiveKeys.filter((k) => !cfg[k]);
  if (missing.length) {
    return {
      error: info.name + " LIVE mode e ache kintu key deoa nai (" + missing.join(", ") +
        "). README.md dekhe merchant key boshan, othoba Admin Panel theke Sandbox mode e ferot jan. " +
        "Key chara real payment neoa jabe na."
    };
  }

  try {
    if (gateway === "sslcommerz") return await sslcommerzLiveSession(cfg, order, tranId, baseUrl);
    if (gateway === "stripe") return await stripeLiveSession(cfg, order, tranId, baseUrl);
    if (gateway === "bkash") return await bkashLiveSession(cfg, order, tranId, baseUrl);
    if (gateway === "nagad") {
      // Nagad live API te RSA signature lage; merchant onboarding er somoy
      // Nagad theke paoa key diye ei ongsho chalu korte hobe. Totodin
      // mittha success na dekhiye clear kotha bola hocche.
      return {
        error: "Nagad LIVE session ekhono chalu kora hoyni (Nagad er RSA signature setup lagbe). " +
          "Ekhon SSLCommerz diye Nagad payment nin, othoba Nagad Sandbox mode e test korun."
      };
    }
  } catch (err) {
    return { error: info.name + " gateway te connect hoy ni: " + err.message };
  }
  return { error: "Gateway session toiri hoy ni." };
}

function sandboxHints(gateway) {
  if (gateway === "bkash") {
    return {
      accountLabel: "bKash number",
      accountPlaceholder: "01XXXXXXXXX",
      accountHint: "Jekono 11 digit er number din (demo)",
      otpHint: "Demo OTP: 123456",
      pinHint: "Demo PIN: jekono 5 digit"
    };
  }
  if (gateway === "nagad") {
    return {
      accountLabel: "Nagad number",
      accountPlaceholder: "01XXXXXXXXX",
      accountHint: "Jekono 11 digit er number din (demo)",
      otpHint: "Demo OTP: 123456",
      pinHint: "Demo PIN: jekono 4 digit"
    };
  }
  if (gateway === "stripe") {
    return {
      cardHint: "Test card: 4242 4242 4242 4242, jekono future expiry, jekono CVC"
    };
  }
  // sslcommerz
  return {
    cardHint: "Test card: 4242 4242 4242 4242, othoba bKash/Nagad number diye demo",
    accountLabel: "Mobile banking number (bKash/Nagad hole)",
    accountPlaceholder: "01XXXXXXXXX",
    otpHint: "Demo OTP: 123456"
  };
}

// SSLCommerz live: session API call kore GatewayPageURL neoa hoy.
// Docs: https://developer.sslcommerz.com/doc/v4/
async function sslcommerzLiveSession(cfg, order, tranId, baseUrl) {
  const form = new URLSearchParams({
    store_id: cfg.storeId,
    store_passwd: cfg.storePassword,
    total_amount: String(order.total),
    currency: "BDT",
    tran_id: tranId,
    success_url: baseUrl + "/api/payments/callback",
    fail_url: baseUrl + "/api/payments/callback",
    cancel_url: baseUrl + "/api/payments/callback",
    ipn_url: baseUrl + "/api/payments/callback",
    shipping_method: "NO",
    product_name: "Food order " + order.id,
    product_category: "Food",
    product_profile: "general",
    cus_name: order.customerName,
    cus_email: "customer@example.com",
    cus_add1: order.address,
    cus_city: "Brahmanbaria",
    cus_country: "Bangladesh",
    cus_phone: order.phone
  }).toString();
  const { json } = await httpsPost(
    "securepay.sslcommerz.com",
    "/gwprocess/v4/api.php",
    { "Content-Type": "application/x-www-form-urlencoded", "Content-Length": Buffer.byteLength(form) },
    form
  );
  if (json.status === "SUCCESS" && json.GatewayPageURL) {
    return { mode: "live", gateway: "sslcommerz", checkout: { type: "redirect", url: json.GatewayPageURL }, gatewayRef: json.sessionkey || "" };
  }
  return { error: "SSLCommerz session hoy ni: " + (json.failedreason || json.status || "unknown error") };
}

// Stripe live: Checkout Session toiri kore hosted page er URL neoa hoy.
// Docs: https://docs.stripe.com/api/checkout/sessions/create
async function stripeLiveSession(cfg, order, tranId, baseUrl) {
  const form = new URLSearchParams({
    mode: "payment",
    success_url: baseUrl + "/?payment=success&tran_id=" + tranId,
    cancel_url: baseUrl + "/?payment=cancelled&tran_id=" + tranId,
    client_reference_id: tranId,
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "bdt",
    // Stripe e amount chhoto unit e (poisha); ৳1 = 100 poisha
    "line_items[0][price_data][unit_amount]": String(Math.round(order.total * 100)),
    "line_items[0][price_data][product_data][name]": "Food order " + order.id
  }).toString();
  const { json } = await httpsPost(
    "api.stripe.com",
    "/v1/checkout/sessions",
    {
      "Content-Type": "application/x-www-form-urlencoded",
      "Content-Length": Buffer.byteLength(form),
      Authorization: "Bearer " + cfg.secretKey
    },
    form
  );
  if (json.url) {
    return { mode: "live", gateway: "stripe", checkout: { type: "redirect", url: json.url }, gatewayRef: json.id || "" };
  }
  return { error: "Stripe session hoy ni: " + ((json.error && json.error.message) || "unknown error") };
}

// bKash live (Tokenized Checkout): age token, tarpor payment create.
// Docs: https://developer.bka.sh/docs/tokenized-checkout-overview
async function bkashLiveSession(cfg, order, tranId, baseUrl) {
  const tokenBody = JSON.stringify({ app_key: cfg.appKey, app_secret: cfg.appSecret });
  const tokenRes = await httpsPost(
    "tokenized.pay.bka.sh",
    "/v1.2.0-beta/tokenized/checkout/token/grant",
    {
      "Content-Type": "application/json",
      "Content-Length": Buffer.byteLength(tokenBody),
      username: cfg.username,
      password: cfg.password
    },
    tokenBody
  );
  const idToken = tokenRes.json.id_token;
  if (!idToken) {
    return { error: "bKash token paoa jayni: " + (tokenRes.json.statusMessage || tokenRes.json.msg || "username/password/app key check korun") };
  }
  const createBody = JSON.stringify({
    mode: "0011",
    payerReference: order.phone,
    callbackURL: baseUrl + "/api/payments/callback",
    amount: String(order.total),
    currency: "BDT",
    intent: "sale",
    merchantInvoiceNumber: tranId
  });
  const createRes = await httpsPost(
    "tokenized.pay.bka.sh",
    "/v1.2.0-beta/tokenized/checkout/create",
    {
      "Content-Type": "application/json",
      "Content-Length": Buffer.byteLength(createBody),
      Authorization: "Bearer " + idToken,
      "X-APP-Key": cfg.appKey
    },
    createBody
  );
  if (createRes.json.bkashURL) {
    return { mode: "live", gateway: "bkash", checkout: { type: "redirect", url: createRes.json.bkashURL }, gatewayRef: createRes.json.paymentID || "" };
  }
  return { error: "bKash payment create hoy ni: " + (createRes.json.statusMessage || "unknown error") };
}

module.exports = {
  GATEWAY_INFO,
  GATEWAY_FIELDS,
  GATEWAY_NAMES,
  defaultSettings,
  resolveSettings,
  maskedSettings,
  publicGateways,
  makeTranId,
  createSession
};
