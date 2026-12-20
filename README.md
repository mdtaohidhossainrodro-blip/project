# Kasba Kitchen — Restaurant & Food Services

Kasba, Brahmanbaria-r jonno banano ekta restaurant website. Customer menu
dekhe order korte pare, order track korte pare, table book korte pare.
Admin panel theke order, menu ar payment manage kora jay.

Live site: https://kasba-kitchen.pages.dev

Ami Meraj, ei project-ta nije baniyechi. Frontend, backend, database —
shob ekhanei ache.

## Run kora

Node.js thaklei hobe, `npm install` lagbe na. Backend shudhu Node-er
built-in module use kore.

```
node backend/server.js
```

Tarpor browser-e: http://localhost:5000

VS Code-e khulte chaile folder-ta open kore terminal theke uporer
command-tai chalao.

## Ja ja ache

- Menu (biryani, burger, pizza, Bangla thali, kebab, drinks), search, filter, sort
- Cart, voucher code (WELCOME10, BIRYANI20, FREEDEL), combo deal
- Checkout: cash on delivery, SSLCommerz, bKash, Nagad, Stripe card
- Order tracking — order id ba mobile number diye
- Table reservation, customer review
- Loyalty points, referral code, favourite item, saved address, reorder
- Delivery / pickup / dine-in, age theke scheduled order, zone onujayi delivery charge
- Table-er QR scan kore order
- WhatsApp-e order pathano (admin theke number bosate hoy)
- Admin panel: order status, menu add/edit, payment list, refund, gateway settings
- Food service panel: kitchen queue, rider assign, delivered mark

## Payment niye kotha

Payment ekhon **test mode**-e ache. Test card 4242 4242 4242 4242, test
OTP 123456 diye try kora jay, real taka katbe na.

Live payment chalu korte SSLCommerz merchant account lagbe. Store ID ar
Store Password pele `backend/gateway-config.example.json` dekhe config
bosate hobe, ba environment variable-e dite hobe. Key kokhono code-e ba
GitHub-e rakha jabe na.

## Folder gula

```
frontend/    index.html, style.css, app.js
backend/     server.js, payment-gateway.js, whatsapp.js, db.js
database/    schema.sql, seed-data.js (prothom bar-er menu data)
cloudflare/  live site-er backend worker ar site wiring
```

Database SQLite-e save hoy, na cholle JSON file-e fallback kore. Prothom
run-e menu nije thekei seed hoye jay.

## Note

- WhatsApp number admin panel theke na bosale WhatsApp button kaj korbe na,
  vul number-e khulbe na.
- Live site Cloudflare-e host kora, order server database-e save hoy.

— Meraj
