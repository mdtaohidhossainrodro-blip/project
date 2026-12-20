# Kasba Kitchen backend (live)
- Worker: kasba-kitchen-api -> https://kasba-kitchen-api.kasbakitchen.workers.dev
- D1: kasba-kitchen-db (tables auto-created by worker init: customers, orders,
  order_items, reservations, payments, notifications, settings)
- Worker source: worker.js (this folder). Redeploy: multipart PUT
  /accounts/{id}/workers/scripts/kasba-kitchen-api with metadata bindings
  d1 DB + secret_text ADMIN_TOKEN (token in ../admin-token.txt, chmod 600,
  never print/commit). Then POST .../subdomain {enabled:true}.
- Site wiring: site-integration.js injected into cloudflare-deploy/index.html.
  Pages redeploy: direct-upload flow (upload-token -> check-missing -> upload
  -> upsert-hashes -> deployments manifest, branch main).
- Payment: SANDBOX callback recording only. Live SSLCommerz needs merchant
  Store ID/Password as Worker secrets + val_id Validation API check before paid.
- Web Analytics: RUM site kasba-kitchen.pages.dev created; beacon token stored
  in D1 settings.analytics_id, site loads beacon when set.
