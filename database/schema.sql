-- Restaurant and Food Services - database schema (SQLite)
-- Runtime file: database/restaurant.db (created on first run, node:sqlite)
-- If node:sqlite is not available, backend falls back to database/data.json

CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  address TEXT,
  referral_code TEXT,
  referred_by TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY,
  name_en TEXT NOT NULL,
  name_bn TEXT,
  icon TEXT
);

CREATE TABLE IF NOT EXISTS menu_items (
  id INTEGER PRIMARY KEY,
  category_id INTEGER NOT NULL REFERENCES categories(id),
  name_en TEXT NOT NULL,
  name_bn TEXT,
  price INTEGER NOT NULL,          -- BDT
  old_price INTEGER DEFAULT 0,
  rating REAL DEFAULT 0,
  time_mins INTEGER DEFAULT 30,
  spicy INTEGER DEFAULT 0,
  veg INTEGER DEFAULT 0,
  available INTEGER DEFAULT 1,
  icon TEXT,
  description TEXT,
  calories INTEGER DEFAULT 0,
  protein INTEGER DEFAULT 0,       -- grams
  allergens TEXT,
  spice_level INTEGER DEFAULT 0,   -- 0 none / 1 mild / 2 medium / 3 hot
  is_combo INTEGER DEFAULT 0,
  combo_items TEXT
);

CREATE TABLE IF NOT EXISTS riders (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT,
  area TEXT,
  status TEXT DEFAULT 'available',  -- available / busy / offline
  vehicle TEXT
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,              -- e.g. ORD-1001
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT NOT NULL,
  payment_method TEXT NOT NULL,     -- cod / sslcommerz / bkash / nagad / stripe
  payment_status TEXT DEFAULT 'pending',
  status TEXT DEFAULT 'pending',    -- pending/confirmed/preparing/on_the_way/delivered/cancelled
  subtotal INTEGER NOT NULL,
  delivery_fee INTEGER DEFAULT 60,
  discount INTEGER DEFAULT 0,
  total INTEGER NOT NULL,
  voucher_code TEXT,
  note TEXT,
  rider_id INTEGER REFERENCES riders(id),
  order_type TEXT DEFAULT 'delivery', -- delivery / pickup / dine_in
  scheduled_for TEXT,                 -- pre-order time (ISO)
  zone_id TEXT,
  zone_name TEXT,
  table_no INTEGER,                   -- QR table ordering
  tip INTEGER DEFAULT 0,              -- rider tip BDT
  loyalty_redeemed_points INTEGER DEFAULT 0,
  loyalty_discount INTEGER DEFAULT 0,
  loyalty_earned_points INTEGER DEFAULT 0,
  eta_mins INTEGER,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id TEXT NOT NULL REFERENCES orders(id),
  menu_item_id INTEGER REFERENCES menu_items(id),
  name_en TEXT,
  price INTEGER NOT NULL,
  qty INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS reservations (
  id TEXT PRIMARY KEY,              -- e.g. RSV-1001
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  date TEXT NOT NULL,
  time TEXT NOT NULL,
  guests INTEGER NOT NULL,
  table_type TEXT,
  note TEXT,
  status TEXT DEFAULT 'booked',     -- booked / confirmed / cancelled / completed
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id TEXT REFERENCES orders(id),
  customer_name TEXT,
  rating INTEGER CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS vouchers (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  discount_percent INTEGER DEFAULT 0,
  min_order INTEGER DEFAULT 0,
  free_delivery INTEGER DEFAULT 0,
  active INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id TEXT NOT NULL REFERENCES orders(id),
  gateway TEXT NOT NULL,            -- sslcommerz / bkash / nagad / stripe
  method TEXT,                      -- card / bkash / nagad / bank
  amount INTEGER NOT NULL,          -- BDT, server order total theke ney
  currency TEXT DEFAULT 'BDT',
  status TEXT DEFAULT 'initiated',  -- initiated/pending/success/failed/cancelled/refunded
  tran_id TEXT NOT NULL UNIQUE,     -- amader transaction id, jemon TXN-20261220-8F3K2A91
  gateway_ref TEXT,                 -- gateway er nijer reference (session/payment id)
  mode TEXT DEFAULT 'sandbox',      -- sandbox / live
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS gateway_settings (
  gateway TEXT PRIMARY KEY,         -- sslcommerz / bkash / nagad / stripe
  enabled INTEGER DEFAULT 1,
  mode TEXT DEFAULT 'sandbox',      -- sandbox / live
  config_json TEXT                  -- merchant key gulo (JSON); live key env var e rakha best
);

-- Helpful indexes
CREATE INDEX IF NOT EXISTS idx_menu_category ON menu_items(category_id);
CREATE INDEX IF NOT EXISTS idx_orders_phone ON orders(phone);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);
CREATE INDEX IF NOT EXISTS idx_payments_gateway ON payments(gateway);


-- v1.2 internet-researched features
CREATE TABLE IF NOT EXISTS delivery_zones (
  id TEXT PRIMARY KEY, name_en TEXT, name_bn TEXT,
  fee INTEGER, min_order INTEGER, free_above INTEGER, eta_mins INTEGER
);
CREATE TABLE IF NOT EXISTS restaurant_tables (
  id INTEGER PRIMARY KEY, table_no INTEGER UNIQUE, seats INTEGER, zone TEXT, qr_code TEXT
);
CREATE TABLE IF NOT EXISTS loyalty_accounts (
  phone TEXT PRIMARY KEY, customer_name TEXT,
  points INTEGER DEFAULT 0, lifetime_points INTEGER DEFAULT 0,
  tier TEXT DEFAULT 'New',            -- New / Regular / VIP
  referral_code TEXT UNIQUE, referred_by TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS loyalty_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, phone TEXT, order_id TEXT,
  type TEXT,                          -- earn / redeem / referral / cancel_refund
  points INTEGER, note TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS favourites (
  id INTEGER PRIMARY KEY AUTOINCREMENT, phone TEXT, menu_item_id INTEGER,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE(phone, menu_item_id)
);
CREATE TABLE IF NOT EXISTS saved_addresses (
  id INTEGER PRIMARY KEY AUTOINCREMENT, phone TEXT, label TEXT, address TEXT,
  zone_id TEXT, is_default INTEGER DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, phone TEXT, customer_name TEXT,
  plan TEXT, price INTEGER, status TEXT DEFAULT 'active', -- demo subscription
  starts_at TEXT, ends_at TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT, phone TEXT, order_id TEXT,
  channel TEXT,                       -- whatsapp / sms (simulation log)
  message TEXT, status TEXT DEFAULT 'simulated',
  template TEXT,                      -- order_confirmed/preparing/on_the_way/delivered/reservation/custom
  wa_link TEXT,                       -- customer ke pathanor wa.me link (whatsapp channel e)
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
-- v1.3 WhatsApp click-to-chat settings (ekta row, id = 1)
-- number khali thakle WhatsApp button kaj korbe na - Admin theke bosate hobe.
-- Ekhane kono secret/token thake na; Business API token env var e thakbe.
CREATE TABLE IF NOT EXISTS whatsapp_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  enabled INTEGER DEFAULT 1,
  number TEXT DEFAULT '',             -- 8801XXXXXXXXX (wa.me format)
  templates_json TEXT,                -- message template gulo JSON
  updated_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_loyalty_phone ON loyalty_transactions(phone);
CREATE INDEX IF NOT EXISTS idx_fav_phone ON favourites(phone);
CREATE INDEX IF NOT EXISTS idx_addr_phone ON saved_addresses(phone);
CREATE INDEX IF NOT EXISTS idx_sub_phone ON subscriptions(phone);
CREATE INDEX IF NOT EXISTS idx_notif_order ON notifications(order_id);
