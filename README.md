# 🍽️ Restaurant and Food Services

Frontend + Backend + Database — shob ek project e. Menu, cart, checkout,
order tracking, table reservation, Admin Panel, Delivery Panel,
**Payment Gateway (SSLCommerz / bKash / Nagad / Stripe)**.

**Live website:** https://kasba-kitchen.pages.dev

**Kono `npm install` lagbe na.** Backend shudhu Node.js er built-in module use kore.

---

## Folder structure

```
restaurant-food-services/
├── frontend/
│   ├── index.html      <- main page (menu, cart, track, reservation, admin, delivery)
│   ├── style.css       <- colorful design, mobile friendly
│   └── app.js          <- sob button er kaj, API call
├── backend/
│   ├── server.js       <- Node.js server + REST API (port 5000)
│   ├── payment-gateway.js          <- SSLCommerz/bKash/Nagad/Stripe gateway
│   ├── gateway-config.example.json <- key er example (real key ekhane na!)
│   └── db.js           <- database layer (SQLite / JSON fallback)
├── database/
│   ├── schema.sql      <- table design (customers, orders, menu_items...)
│   ├── seed-data.js    <- prothom bar er menu, category, rider, voucher
│   └── restaurant.db   <- runtime database (prothom run e toiri hobe)
├── ANALYSIS.md         <- system analysis
├── package.json
└── README.md
```

## VS Code e khola (Windows)

1. Zip file ta extract korun, jemon `C:\Users\afradi\Desktop\Projects\restaurant-food-services`
2. VS Code khulun → **File → Open Folder** → `restaurant-food-services` folder ta select korun
3. VS Code er vitore terminal khulun: **Terminal → New Terminal** (ba `Ctrl + `` `)

## Run kora

Terminal e likhun:

```
node backend\server.js
```

Ba:

```
npm start
```

Tarpor browser e khulun:

```
http://localhost:5000
```

Server bondho korte terminal e `Ctrl + C` chap din.

> Node.js install na thakle https://nodejs.org theke LTS version install korun.
> Node 22.5+ / 24 hole database hobe SQLite (`database/restaurant.db`).
> Purono Node hole automatic JSON file database hobe (`database/data.json`) —
> duitotei sob feature cholbe, kichu install korte hobe na.

## Admin Panel ar Delivery Panel

Website er upore menu bar e button ache:

- **Admin** — sales stats, sob order er status change, menu item add / price edit /
  on-off / delete, reservation confirm-cancel, **Payments** (transaction list, refund),
  **Gateway Settings** (gateway on/off, sandbox/live, merchant key)
- **Delivery** — rider list, notun rider add, order e rider assign, delivered mark

## Test order deoar steps

1. `node backend\server.js` chaliye http://localhost:5000 khulun
2. Menu theke **Chicken Biryani** te "কার্টে দিন" chap din, aro 1-2 ta item add korun
3. Upore **🛒 কার্ট** button e jan, voucher box e `WELCOME10` likhe Apply korun (300+ taka order e 10% off)
4. Name, phone, address likhun, payment **Cash on Delivery** select kore **অর্ডার করুন** chap din
5. Order ID paben, jemon `ORD-1001` — "Order track korun" button e chap dile status dekhabe
6. **Admin** panel e giye oi order er status `Preparing` → `On the way` korun
7. **Delivery** panel e rider assign korun, tarpor **Delivered** mark korun
8. Abar **অর্ডার ট্র্যাক** page e Order ID diye dekhun — sob step green hoye geche 🎉
9. **টেবিল বুকিং** page theke ekta table reservation kore dekhun, Admin panel e seta dekhabe

## 💳 Payment Gateway (SSLCommerz / bKash / Nagad / Stripe)

Checkout e ekhon payment gateway ache: **Cash on Delivery, SSLCommerz, bKash,
Nagad, Stripe**. Order er por gateway checkout page khulbe, payment hole
**Transaction ID** (jemon `TXN-20261220-8F3K2A91`) paben — tracking page eo
dekhabe. Payment fail/cancel hole order save thakbe, tracking page theke
**Pay Now** diye abar payment kora jabe. Admin Panel er **Payments** section e
sob transaction, total hisab ar refund button ache.

### Sandbox mode (default) — age eta diye test korun

Default sob gateway **sandbox (test) mode** e thake: **real taka kate na**,
baire kono API call o hoy na. Website er vitorei demo gateway page ashe:

1. Menu theke khabar cart e din, checkout e **SSLCommerz** (ba bKash/Nagad/Stripe) select korun
2. Name/phone/address diye **অর্ডার করুন** chap din — gateway checkout page khulbe
3. Demo info din: card hole `4242 4242 4242 4242`, bKash/Nagad hole jekono
   11 digit number, OTP `123456`, PIN jekono
4. **✅ Pay (Success test)** chap din — Payment Successful + Transaction ID dekhabe
5. **Fail / Cancel test** button diye fail hole ki hoy setao dekhte parben
6. Admin Panel → **Payments** e transaction dekhun, chaile **Refund** test korun

### Live mode — real taka nite hole ja lagbe

Real payment er jonno prottek gateway er **merchant account** lagbe. Account
khulle tara key dibe, sei key bosalei live payment chalu hobe:

| Gateway | Account kothay khulben | Ja ja lagbe (key) |
|---|---|---|
| **SSLCommerz** (Bangladesh er jonno best — card + bKash + Nagad + bank ek sathe) | https://sslcommerz.com — merchant signup, trade licence / NID / bank account lagte pare | Store ID, Store Password |
| **bKash** | https://www.bkash.com — merchant account er jonno apply, tarpor payment gateway (Tokenized Checkout) access | App Key, App Secret, Username, Password, Merchant Number |
| **Nagad** | https://nagad.com.bd — merchant account + payment gateway onboarding | Merchant ID, Merchant Number, PG Public Key, Merchant Private Key |
| **Stripe** | https://stripe.com — account khule API keys (Bangladesh theke sorasori account khola jay na, bideshi business/bank lagte pare) | Publishable Key (`pk_...`), Secret Key (`sk_...`) |

**Key bosanor 2 ta upay:**

1. **Environment variable (best, safe)** — server chalanor age terminal e set korun.
   Windows PowerShell e jemon:
   ```
   $env:SSLCOMMERZ_STORE_ID="apnar_store_id"
   $env:SSLCOMMERZ_STORE_PASSWORD="apnar_store_password"
   $env:SSLCOMMERZ_MODE="live"
   node backend\server.js
   ```
   Bakigulor naam `backend/gateway-config.example.json` file e deoa ache
   (`BKASH_APP_KEY`, `NAGAD_MERCHANT_ID`, `STRIPE_SECRET_KEY` ityadi).
2. **Admin Panel theke** — Admin → Gateway Settings e giye key likhe Mode
   **Live** kore Save korun. Secret key mask kore dekhano hoy.

> ⚠️ **Live key kokhono GitHub, zip ba karo sathe share korben na.**
> Key chara Live mode e payment korte gele clear error dekhabe —
> mittha "payment successful" kokhono dekhabe na.
> Nagad live er jonno Nagad er RSA signature setup lagbe, tai ekhon Nagad
> payment SSLCommerz diye neoa-i shohoj (SSLCommerz er vitorei Nagad ache).
> Live payment er age website ta public server e (domain + HTTPS) tulte hobe,
> karon gateway callback/IPN localhost e ashte pare na.

## Voucher codes (test er jonno)

| Code | Subidha | Minimum order |
|---|---|---|
| `WELCOME10` | 10% discount | ৳300 |
| `BIRYANI20` | 20% discount | ৳600 |
| `FREEDEL` | Free delivery | ৳500 |

## Database reset korte chaile

Server bondho kore `database/restaurant.db` (ba `data.json`) file ta delete kore
abar server chalale fresh seed data diye notun database toiri hobe.

---

## v1.2 Notun Feature (internet research theke)

- **⭐ Rewards (upore button):** phone diye loyalty point, tier (New/Regular/VIP),
  referral code, favourite, saved address, order history + reorder dekhun.
  Proti ৳10 order e 1 point, 1 point = ৳1 discount (max subtotal er 20%).
  Bondhu apnar referral code diye first order korle dujonei 50 point.
- **🎁 Combo deals + ⚡ Flash offer countdown** homepage e. Menu te ❤️ diye favourite save.
  Prottek khabare kcal/protein/allergen/jhal er matra dekhano hoy.
- **Checkout e:** Delivery / Pickup / Dine-in, delivery zone (Kasba Pourashava ৳40 theke
  Nabinagar ৳120, boro order e free delivery progress bar), scheduled pre-order time,
  saved address, loyalty point redeem, referral code, rider tip.
  Cart e upsell suggestion ashe ("shate egulo nile kemon hoy?").
- **📷 QR Table:** table er QR link `http://localhost:5000/?table=5` — scan korlei
  table number boshe jabe, order kitchen queue te jabe. Food Service panel e queue dekhun.
- **👑 Kasba Kitchen Pro:** Rewards page theke subscribe (demo, real taka katbe na) —
  tarpor sob delivery FREE.
- **Tracking e:** ETA (koto minute lagbe), rider tip button, one-tap reorder button.
- **Admin Panel e:** Analytics (peak hour chart, top item), Customers CRM (tier/point),
  Notification log (WhatsApp template + wa.me link shoho; v1.3 e real WhatsApp click-to-chat add hoyeche — niche dekhun).

Test order sajano: menu theke combo add → cart e zone select → order → Rewards page e
phone diye point check → tracking theke reorder.


## 💬 WhatsApp (v1.3)

### Prothome ja korte hobe (ekta matro kaj)
1. Website khulun → **Admin** button → **💬 WhatsApp Settings**
2. **Restaurant WhatsApp Number** ghore apnar WhatsApp number bosan
   (jemon `+8801XXXXXXXXX` othoba `01XXXXXXXXX`), **WhatsApp on** tick rekhe
   **Save** korun.

Bas, erpor:
- **Floating 💬 WhatsApp button** (screen er dan-dike niche) — customer click
  korlei apnar WhatsApp e chat khulbe.
- **Cart e "💬 Order on WhatsApp"** — puro order (item, qty, total, name,
  phone, address, payment, order type) message akare ready hoye apnar
  WhatsApp e jabe; customer nije **Send** chap dibe.
- Order confirmation, reservation confirmation ar tracking page e
  **"WhatsApp-e pathao" / "WhatsApp-e janun"** button (order ID shoho).
- Admin > **Notification Log** e prottek order/status er WhatsApp template
  message + customer ke pathanor **wa.me link** thakbe — click kore nije
  pathate parben.

> Number bosano na thakle WhatsApp button e click korle
> *"Admin Panel theke WhatsApp number bosao"* dekhabe. Vul/guess kora
> number kokhono use hobe na.

### Message template bodlano
Admin > WhatsApp Settings e 5-ta template ache: Order Confirmed, Preparing,
On the way, Delivered, Reservation. `{orderId}` `{name}` `{total}` `{eta}`
`{payment}` `{reservationId}` `{date}` `{time}` `{guests}` likhle order er
tothyo auto boshe jabe.

### Auto-send chaile (customer ke nije nije message)
Click-to-chat e customer nije Send chap dey — etar jonno kono API key lage
na. Kintu server theke **auto message** pathate hole Meta-r **WhatsApp
Business Cloud API** lagbe:
1. [Meta for Developers](https://developers.facebook.com/) e app baniye
   WhatsApp product add korun, business number verify korun.
2. **Phone Number ID** ar **Access Token** pan; message **template**
   Meta te submit kore approve koran (24 ghontar baire template chara
   message jay na).
3. Token environment variable e rakun (zip/GitHub/chat e kokhono na):
   `WHATSAPP_BUSINESS_PHONE_NUMBER_ID`, `WHATSAPP_BUSINESS_ACCESS_TOKEN`
   (`backend/gateway-config.example.json` e placeholder ache).
4. Tarpor backend theke Graph API
   `POST https://graph.facebook.com/v21.0/<PHONE_NUMBER_ID>/messages`
   call kore template message pathano jabe. Ei version e auto-send code
   nai — token chara mittha "message geche" dekhano hoy na; log + wa.me
   link diye kaj chole.
