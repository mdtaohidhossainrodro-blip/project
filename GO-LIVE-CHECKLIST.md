# কসবা কিচেন — Go-Live Checklist

## ✅ Ekhon real hoye geche (done)

- **Public website live:** https://kasba-kitchen.pages.dev
  - Cloudflare Pages project: `kasba-kitchen` (free `pages.dev` domain), HTTPS automatic
  - Verified: HTTP 200, title/menu/Payment Gateway live page-e ache
- **Real backend + database live:**
  - API: https://kasba-kitchen-api.kasbakitchen.workers.dev
    - `GET /api/health`, `GET /api/menu`, `POST /api/orders`, `GET /api/orders/:id`,
      `GET /api/orders?phone=`, `POST /api/reservations`, `POST /api/payments/callback`
    - Admin (token lagbe): `GET /api/admin/orders`, `PATCH /api/admin/orders/:id`,
      `PUT /api/admin/settings`
  - Database: Cloudflare **D1** `kasba-kitchen-db` — orders, order_items, reservations,
    payments, customers/loyalty, notifications, settings table
  - Website theke order dile **server-e save hoy**, Server ID (KK-…) ashe; oi ID ba
    mobile number diye jekono device theke tracking hobe. API bondho thakle order
    browser-e fallback hishebe thakbe ar website janiye dibe
  - Admin Panel → **☁️ Server Orders** theke shob customer-er order dekha + status
    change kora jabe (admin token lagbe, niche dekho)
- **PWA installable:** manifest + icon + service worker — phone-e "Add to Home Screen"
  kore app-er moto use kora jabe. Favicon, 404 page, cache header-o ache
- **Facebook share button** homepage-e ache; Messenger chat button ready
  (Page username bosale khulbe, niche dekho)
- **Cloudflare Web Analytics chalu** — visitor koto ashe Cloudflare dashboard-e
  (Analytics → Web Analytics) dekha jabe
- **SEO:** title, meta description, Open Graph (Facebook/WhatsApp share preview +
  chhobi), Restaurant JSON-LD schema, `robots.txt`, `sitemap.xml`
- Website-e ache: menu, cart, voucher, checkout, Payment Gateway
  (SSLCommerz/bKash/Nagad/Stripe), Payment Card, Admin Panel, Food Service Panel,
  loyalty points, QR table order, delivery zone, combo offer, WhatsApp order button

## 🔑 Admin token

- Server order dekhte/status change korte **admin token** lagbe
- Token-ta website-e ba chat-e lekha nai — Muse-er kache secure-e rakha ache
- **Token pete Muse-ke bolo: "admin token dao"** — tarpor website-e
  Admin Panel → ☁️ Server Orders → token bosiye "Server Order Load Koro"
- Token browser-e save thakbe, prottekbar bosate hobe na
- Token onno karo hate gele Muse-ke bolo, notun token baniye puranota bondho kore dibe

## ⚠️ Mone rakho — ekhono demo / simito

- **Payment ekhono Sandbox/Demo** — real taka katbe na. Gateway callback server-e
  record hoy (duplicate callback-e double count hoy na, amount mismatch reject hoy),
  kintu live payment-er jonno merchant key lagbe (niche)
- WhatsApp auto-message jabe na — customer button chepe WhatsApp-e message pathabe
- Demo order (ORD-1001/1002/1003) panel-e demo hishebe-i ache; real order server theke ashbe

## 🔑 Shudhu Meraj-ke korte hobe (Muse parbe na)

1. **Live payment (SSLCommerz merchant account)**
   - sslcommerz.com-e merchant signup (trade licence / NID / bank account lagte pare)
   - Pabe: **Store ID + Store Password**
   - Shegula chat-e pathabe na — Muse-ke bolle Worker secret hishebe bosiye
     live validation (IPN + Validation API) chalu kore dibe
   - Backend ekhon-i public HTTPS-e ache, tai callback (IPN) ashte problem nai

2. **WhatsApp number bosano**
   - Website → Admin Panel → ☁️ Server Settings → WhatsApp number (`+8801XXXXXXXXX`)
     → Save (admin token lagbe). Ekbar bosale **shob visitor-er** jonno kaj korbe

3. **Facebook Page username bosano**
   - Admin Panel → ☁️ Server Settings → Facebook Page + Messenger username → Save
   - Tarpor Messenger chat button tomar Page-e khulbe

4. **Custom domain (optional, taka lagbe)**
   - Jemon `kasbakitchen.com` / `kasbakitchen.com.bd` kinle Cloudflare Pages-e
     connect kore deya jabe. `.com.bd`-er jonno NID/trade licence lagte pare
   - Free `kasba-kitchen.pages.dev` diye ekhon-i cholbe

## 🔍 Google-e ashte (Search Console)

1. https://search.google.com/search-console-e nijer Google account diye login
2. Property add koro: **URL prefix** → `https://kasba-kitchen.pages.dev`
3. Verification method: **HTML tag** — je meta tag dibe, sheta Muse-ke dile
   website-e bosiye abar deploy kore dibe
4. Verify hole **Sitemaps**-e giye submit koro: `sitemap.xml`
5. Google index korte koyek din lagte pare

## 📋 Porer step (order onujayi)

1. Muse theke admin token niye Server Orders check koro
2. WhatsApp number + Facebook Page username bosao (2 minute)
3. Search Console-e site add + sitemap submit
4. SSLCommerz merchant account khulo → live payment
5. Chaile custom domain kino
