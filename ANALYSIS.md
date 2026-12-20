# 📊 System Analysis — Restaurant and Food Services

## 1. Project ta ki

Ekta complete restaurant website jekhane customer menu dekhe order korte pare,
order track korte pare, table book korte pare; restaurant admin menu/order/reservation
manage kore; delivery rider order assign niye delivered mark kore.
Frontend, backend ar database — tin tai ei ek project er vitore.

## 2. Users / Roles

| Role | Ke | Ki korte pare |
|---|---|---|
| Customer | Khabar order kora manush | Menu search/filter, cart, checkout (COD/SSLCommerz/bKash/Nagad/Stripe gateway), voucher, order tracking, table reservation, review |
| Admin | Restaurant malik/manager | Sales stats, order status change, menu item add/edit/on-off/delete, reservation confirm/cancel |
| Delivery Rider | Delivery man | Nijer status (available/offline), assign kora order dekha, delivered mark kora |
| Guest | Account chara visitor | Menu dekha, search, review pora — order dite account lagbe na (phone number ei porichoy) |

## 3. Features

**Customer side**
- 29 ta menu item, 6 ta category (Biryani, Burger, Pizza, Bangla Thali, Kebab, Drinks/Dessert), BDT price, old price discount badge, rating, time, spicy/veg tag
- Search (English + Bangla name), category filter, veg-only filter, price/rating sort
- Cart (browser e save thake, page reload holeo hariye jay na), quantity +/−
- Voucher code (percent discount / free delivery, minimum order check shoho)
- Checkout: name, phone, address, note; payment COD / SSLCommerz / bKash / Nagad / Stripe gateway (default sandbox test mode, live er jonno merchant key lagbe)
- Payment gateway checkout screen (sandbox): bKash/Nagad number+OTP+PIN demo, Stripe/SSLCommerz test card 4242, Success/Fail/Cancel; Transaction ID confirmation + tracking e, unpaid/failed hole Pay Now retry
- Order tracking: Order ID ba phone number diye, 5-step progress bar shoho
- Table reservation: date, time, guest, table type (Family/Couple/VIP/Rooftop)
- Review post + review list
- Bangla / English language toggle, mobile friendly colorful design

**Admin side**
- Payments section: sob gateway transaction, filter (gateway/status), success/refund total, sandbox refund
- Gateway Settings: prottek gateway on/off, sandbox/live mode, merchant key (secret mask kore dekhay)
- Dashboard stats: total order, ajker order, pending, delivered sales (taka), customer, menu item, reservation, available rider
- Sob order list, ek click e status change (pending → confirmed → preparing → on_the_way → delivered / cancelled)
- Menu management: notun item add, price edit, item on/off, delete
- Reservation list, confirm/complete/cancel

**Delivery side**
- Rider list with area, vehicle, status; notun rider add; available/offline toggle
- Active order list, rider assign (assign korlei order "on the way" hoy), delivered mark

## 4. Frontend pages (single page, view switch)

| View | Kaj |
|---|---|
| Menu (Home) | Hero offer, search, category, food card grid, reviews |
| Cart & Checkout | Cart items, voucher, delivery form, payment gateway select |
| Gateway Checkout | Sandbox payment screen (OTP/PIN/card demo), Success/Fail/Cancel, Transaction ID |
| Track Order | Order ID / phone diye status + step progress |
| Reservation | Table booking form |
| Admin | Stats, orders, menu manager, payments + refund, gateway settings, reservations |
| Delivery | Riders, active orders, assign/delivered |

Technology: plain HTML + CSS + JavaScript (kono framework nai, tai fast ar bujhte shohoj).
Sob data backend API theke `fetch()` diye ashe — kono dead button nai.

## 5. Backend API

Node.js, shudhu built-in module (`http`, `fs`, `path`, `node:sqlite`) — `npm install` charai chole.
Port **5000**. Frontend o eki server theke serve hoy, tai ekta command ei sob chole.

| Method | Endpoint | Kaj |
|---|---|---|
| GET | `/api/health` | Server/database status |
| GET | `/api/categories` | Category list |
| GET | `/api/menu?category=&search=` | Menu list, filter/search shoho |
| GET | `/api/vouchers` | Active voucher list |
| POST | `/api/orders` | Notun order (price server nije hisab kore, voucher check kore) |
| GET | `/api/orders/:id` | Ekta order (tracking) |
| GET | `/api/orders?phone=` | Phone number diye customer er sob order |
| PATCH | `/api/orders/:id/status` | Order status change (admin/delivery) |
| PATCH | `/api/orders/:id/assign` | Order e rider assign |
| POST | `/api/reservations` | Table booking |
| GET | `/api/reservations?phone=` | Reservation list |
| PATCH | `/api/reservations/:id/status` | Reservation confirm/cancel |
| GET / POST | `/api/riders` | Rider list / notun rider |
| PATCH | `/api/riders/:id` | Rider status change |
| GET / POST | `/api/reviews` | Review list / notun review |
| GET / POST | `/api/admin/menu` | Admin menu list / item add |
| PATCH / DELETE | `/api/admin/menu/:id` | Item edit / delete |
| GET | `/api/admin/orders` | Sob order |
| GET | `/api/admin/stats` | Dashboard hisab |
| GET | `/api/payments/gateways` | Checkout er jonno gateway list (enabled/mode, key chara) |
| POST | `/api/payments/create` | Order er jonno payment session (amount server order total theke ney) |
| POST | `/api/payments/callback` | Gateway callback/IPN (amount verify + idempotent, duplicate e double credit nai) |
| GET | `/api/payments/:tranId` | Ekta transaction er obostha |
| GET | `/api/admin/payments?gateway=&status=` | Admin transaction list + total hisab |
| POST | `/api/admin/payments/:tranId/refund` | Sandbox refund (live hole merchant panel theke) |
| GET / PUT | `/api/admin/gateway-settings` | Gateway on/off, sandbox/live, merchant key (secret mask kora) |

Security note: order er price frontend theke neoa hoy na — server database er price diye
total hisab kore, tai keu browser theke dam komiye order dite parbe na.

## 6. Database design (ERD)

Runtime: SQLite file `database/restaurant.db` (Node 22.5+/24 er built-in `node:sqlite`).
Purono Node e automatic JSON file fallback (`database/data.json`). Schema: `database/schema.sql`,
seed data: `database/seed-data.js`.

```
categories (1) ───< (many) menu_items
customers  (1) ───< (many) orders        (phone number diye link)
orders     (1) ───< (many) order_items >─── (1) menu_items
riders     (1) ───< (many) orders        (assigned rider)
orders     (1) ───< (many) reviews
orders     (1) ───< (many) payments      (prottek try = ekta transaction)
gateway_settings (prottek gateway er on/off, mode, merchant key)
reservations (standalone booking)
vouchers     (discount code)
```

| Table | Main column gulo |
|---|---|
| `customers` | id, name, phone (unique), address, created_at |
| `categories` | id, name_en, name_bn, icon |
| `menu_items` | id, category_id (FK), name_en, name_bn, price, old_price, rating, time_mins, spicy, veg, available, icon, description |
| `orders` | id (ORD-1001), customer_name, phone, address, payment_method, payment_status, status, subtotal, delivery_fee, discount, total, voucher_code, note, rider_id (FK), created_at |
| `order_items` | id, order_id (FK), menu_item_id (FK), name_en, price, qty |
| `reservations` | id (RSV-1001), customer_name, phone, date, time, guests, table_type, status |
| `riders` | id, name, phone, area, status, vehicle |
| `reviews` | id, order_id (FK), customer_name, rating (1-5), comment |
| `vouchers` | id, code (unique), discount_percent, min_order, free_delivery, active |
| `payments` | id, order_id (FK), gateway, method, amount, currency, status (initiated/pending/success/failed/cancelled/refunded), tran_id (unique), gateway_ref, mode (sandbox/live), created_at, updated_at |
| `gateway_settings` | gateway (PK), enabled, mode, config_json (merchant key; live key env var e rakha best) |

## 7. Order flow

```
Customer menu dekhe → cart e add → voucher (optional) → checkout form
   → POST /api/orders → server price hisab kore, order save (status: pending)
   → Customer Order ID pay, tracking page e status dekhe
Admin: pending → confirmed → preparing
Delivery: rider assign → status on_the_way → rider khabar pouchay → delivered
   (COD hole payment_status automatic "paid" hoye jay)
Customer review dite pare
```

Reservation flow: customer form → `booked` → admin `confirmed` → khaoa sesh e `completed`
(ba dorkar hole `cancelled`).

## 7.1 Payment gateway flow

```
Customer checkout e gateway select kore (SSLCommerz/bKash/Nagad/Stripe)
   → POST /api/orders (order save, payment_status: unpaid)
   → POST /api/payments/create {orderId, gateway}
       server order total theke amount ney (frontend er amount bissash kore na),
       tran_id toiri kore, payments table e status: pending
       sandbox hole website er demo checkout screen, live hole ashol gateway page
   → Customer pay kore → gateway POST /api/payments/callback {tran_id, status, amount}
       server amount miliye dekhe (na mille credit na), status success hole
       order payment_status: paid
       ek-i callback bar bar eleo (duplicate IPN) ekbar-i credit (idempotent)
   → Fail/cancel hole order unpaid/failed thake, tracking theke Pay Now retry
Admin: Payments list/filter/total, sandbox refund (order payment_status: refunded),
       Gateway Settings e on/off + sandbox/live + merchant key
```

Sandbox mode e baire kono call hoy na, real taka kate na. Live mode e key na
thakle clear error ashe — mittha success kokhono na. Live key environment
variable e rakha best (`backend/gateway-config.example.json` e naam deoa ache).

## 8. Boro food app gulo ki valo kore, ar ei project e ki ache

Foodpanda / Pathao Food / HungryNaki type app gulo valo kore: sundor menu card,
search/filter, voucher/offer, live order status, rider info, rating/review,
Bangla-English mix, mobile-first design.

Ei project e segulor moddhe ache: ✅ search + category + veg filter + sort,
✅ discount badge + voucher, ✅ 5-step order tracking, ✅ rider assign + rider info
tracking e, ✅ review, ✅ BN/EN toggle, ✅ mobile design, ✅ table reservation
(eta onek delivery app ei nai, restaurant er nijer website er boro subidha),
✅ admin + delivery panel ek sathe.

Payment gateway (SSLCommerz/bKash/Nagad/Stripe) ekhon ache — sandbox e puro
flow test kora jay, live er jonno merchant account er key lagbe.
Ja ekhono nai (porer step hisebe add kora jay): Nagad live RSA signature setup,
customer login/OTP, Google Map e live rider location,
push/SMS notification, ekadhik restaurant (marketplace), khabarer real photo upload.
Egulo charai project ta ekta restaurant er jonno puropuri usable.

## 9. Technology summary

| Layer | Technology | Keno |
|---|---|---|
| Frontend | HTML, CSS, JavaScript | Simple, fast, jekono browser e chole |
| Backend | Node.js built-in `http` | npm install charai chole, VS Code e shohoje run |
| Database | SQLite (`node:sqlite`) / JSON fallback | Alada database server install korte hoy na |
| Port | 5000 | Fast Saler (4000) er sathe conflict hobe na |

---

## v1.2 — Internet research theke neoa top features (2026-12-20)

Meraj bollo: *"tume internet thaka neja neja bair kora add koro tumer moton kora"*
(internet theke nije nije ber kore, tomar moto kore add koro). Research basis:

| Source | Sekhan theke neoa idea | Ei project e |
|---|---|---|
| foodpanda / Foodi / Pathao Food (BD) | COD+bKash+card, pickup, subscription free-delivery (pandapro), Bangla UI, QR | Kasba Kitchen Pro subscription, pickup order, QR table ordering |
| Toast / Square / ChowNow / Owner.com | Loyalty program, QR table ordering, one-tap reorder, cart upsell, scheduled orders | Loyalty points+tiers, reorder, upsell suggestions, pre-order scheduling |
| Restaurant OS / KDS systems | Kitchen display urgency queue, CRM tiers, peak-hour analytics | Food Service kitchen queue (QR/scheduled age), CRM New/Regular/VIP, peak-hours chart |
| General top apps | Favourites, saved addresses, referral bonus, combo/flash deals, nutrition/allergen info, rider tip, ETA tracking, WhatsApp/SMS updates | Sobgulo add kora hoyeche |

### Notun feature list

- **Loyalty points + tiers (New / Regular / VIP):** proti ৳10 te 1 point (paid/delivered hole),
  1 point = ৳1 redeem (subtotal er max 20%), Regular 200 lifetime point e, VIP 1000 e.
  **Referral:** nijer code bondhu first order e use korle dujonei 50 point.
- **Favourites (❤️), order history (phone diye), one-tap reorder, saved addresses.**
- **Order type:** delivery / pickup / dine-in. **Scheduled pre-order** time.
- **Delivery zones (Kasba/Brahmanbaria):** Kasba Pourashava ৳40 (free ৳500+), Kasba Upazila ৳60
  (free ৳700+), Akhaura ৳80, Brahmanbaria Sadar ৳100, Nabinagar ৳120 — prottektar minimum
  order, free-delivery threshold progress bar ar ETA ache.
- **QR table ordering:** 12 ta table, link `?table=5` scan korlei table number auto boshe,
  order Food Service kitchen queue te jay.
- **Tracking ETA + rider tip** (checkout e othoba tracking theke).
- **Combo/meal deals (4 ta) + flash offer countdown + cart upsell** ("shate egulo nile kemon hoy?").
- **Kasba Kitchen Pro subscription (demo):** ৳199/month ba ৳1499/year — sob delivery FREE.
  Demo mode e real taka kate na.
- **Nutrition/allergen/spice level:** prottek item e kcal, protein, allergen (gluten/milk/egg/
  peanut/fish), jhal er matra 0–3.
- **Admin analytics:** peak-hours chart, busiest hour, top items, order type/zone hisab,
  loyalty/subscription stats. **CRM:** customer tier, point, mot khoroch.
- **WhatsApp/SMS notification simulation:** order/status/payment/rider update e log save hoy
  (real API key chara message jay na — Admin Panel e log dekha jay).

### Notun database table

`delivery_zones`, `restaurant_tables`, `loyalty_accounts`, `loyalty_transactions`,
`favourites`, `saved_addresses`, `subscriptions`, `notifications`.
`menu_items` e jog: calories, protein, allergens, spice_level, is_combo, combo_items.
`orders` e jog: order_type, scheduled_for, zone_id/name, table_no, tip,
loyalty_redeemed_points, loyalty_discount, loyalty_earned_points, eta_mins.
Purono database thakle server start e column migration nijei hoy.

### Notun API

| Method | Route | Kaj |
|---|---|---|
| GET | `/api/zones` `/api/tables` `/api/combos` `/api/offers` `/api/upsell?exclude=1,2` | Zone, table, combo, flash offer, upsell |
| POST | `/api/qr-orders` | QR table dine-in order |
| POST | `/api/orders/:id/reorder` `/api/orders/:id/tip` | One-tap reorder, rider tip |
| GET | `/api/loyalty/:phone` | Point, tier, referral code, point history |
| GET/POST/DELETE | `/api/favourites` | Favourite item |
| GET/POST/DELETE | `/api/addresses` | Saved address |
| GET | `/api/customers/:phone/history` | Order history + loyalty + favourite + address |
| GET/POST | `/api/subscriptions` `/api/subscriptions/plans` | Kasba Kitchen Pro (demo) |
| GET | `/api/notifications` | WhatsApp/SMS simulation log |
| GET | `/api/admin/analytics` `/api/admin/customers` `/api/admin/notifications` | Peak hour/top item, CRM tiers, notification log |

Order create (`POST /api/orders`) ekhon aro ney: `orderType`, `zoneId`, `scheduledFor`,
`tableNo`, `tip`, `redeemPoints`, `referralCode`. Sob taka server-side hisab hoy.


## v1.3 — WhatsApp integration (2026-12-20)

Meraj er kotha: *"koro amar whatsapp ar thaka naow ja ja lagba"* — kintu tar
WhatsApp account connect kora nai, number o jana nai. Tai number **guess na
kore** Admin theke bosanor bebostha kora hoyeche; number bosalei sob WhatsApp
button kaj korbe.

### Ki add holo
- **Admin > WhatsApp Settings:** restaurant WhatsApp number (+880 validation,
  `01...` / `+8801...` duitai chole, database e `8801XXXXXXXXX` format e
  save), enable/disable, 5-ta message template (order confirmed, preparing,
  on the way, delivered, reservation) placeholder shoho.
- **Floating WhatsApp button**, cart/checkout e **Order on WhatsApp**
  (puro order message: item/qty/total/name/phone/address/payment/order
  type), order + reservation confirmation e **WhatsApp-e pathao**, tracking e
  **WhatsApp-e janun** (order ID shoho help message).
- Message text **server e** banano hoy (`backend/whatsapp.js`); cart draft er
  price/total o server menu theke hisab kore — frontend er total biswas
  kora hoy na.
- Number na thakle: *"Admin Panel theke WhatsApp number bosao"* — vul number
  e message jabe na.
- **Notification log** ekhon template er nam + customer ke pathanor wa.me
  link shoho save hoy; order/status/reservation e template message toiri hoy.

### Click-to-chat vs Business API
| | wa.me click-to-chat (ekhon ache) | Meta WhatsApp Business Cloud API |
|---|---|---|
| API key/token | Lage na | Phone Number ID + access token lage |
| Ke Send chap dey | Customer nije | Server auto pathay |
| Template approval | Lage na | Meta te approve korate hoy |
| Khorocho | Free | Conversation onujayi charge hote pare |

Auto-send er placeholder env var `gateway-config.example.json` e ache
(`WHATSAPP_BUSINESS_PHONE_NUMBER_ID`, `WHATSAPP_BUSINESS_ACCESS_TOKEN`);
real token kokhono zip/GitHub/chat e rakha jabe na.

### Notun database
- `whatsapp_settings` (id=1: enabled, number, templates_json, updated_at)
- `notifications` e notun column: `template`, `wa_link` (purono DB auto-migrate)

### Notun API
| Method | Endpoint | Kaj |
|---|---|---|
| GET | `/api/whatsapp/settings` | Public: shudhu `number` + `enabled` (wa.me link er jonno) |
| GET | `/api/admin/whatsapp-settings` | Admin: number, enabled, sob template |
| PUT | `/api/admin/whatsapp-settings` | Number/enable/template save (+880 validation) |
| POST | `/api/whatsapp/order-message` | Order/cart draft theke message text + wa.me URL |
| POST | `/api/whatsapp/reservation-message` | Reservation message text + wa.me URL |
| POST | `/api/whatsapp/help-message` | Tracking help message (order ID shoho) + wa.me URL |
