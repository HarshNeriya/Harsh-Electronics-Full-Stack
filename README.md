# Harsh Electronics

React + Vite storefront and an Express API backed by MongoDB. The verified Jodhpur address and WhatsApp number are already included.

## Run the full stack

1. Install Node.js and start MongoDB locally, or create a MongoDB Atlas database with a read/write database user. If you use Docker for a local database, run `docker run -d --name harsh-mongo -p 127.0.0.1:27017:27017 -v harsh-mongo-data:/data/db mongo:8`.
2. From the extracted project folder, run `npm install`. In Windows PowerShell you can use `npm.cmd install`.
3. Copy `server/.env.example` to `server/.env`. Set `MONGODB_URI`, an administrator password of at least 12 characters, and a separate session secret of at least 32 characters. Generate a secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Keep this file on the server.
4. Run `npm run build` and `npm start` from the project folder. Open http://127.0.0.1:3001/ and visit http://127.0.0.1:3001/admin/ to sign in.
5. For frontend editing, leave the API running and use `npm run dev` in a second terminal. Vite proxies `/api` to Express on port 3001.

MongoDB is seeded once with 32 illustrative products. The storefront reads live database quantities and prices. Checkout creates an order request with server-calculated amounts. Repair requests and order requests receive references and appear in the authenticated admin dashboard. Admin can update products, inventory and order/repair statuses. The database must remain accessible while the app runs. Admin confirmation reserves stock atomically across the entire order. Cancelling a confirmed order restores the available units. Stock reservations require Atlas or a MongoDB replica set. A standalone MongoDB server still supports catalog, repair and pending order workflows.

Categories, brands, banners, product photos, customer accounts and customer sessions are stored in MongoDB in full-stack mode. Customer sessions last seven days and are revoked on sign-out. Orders placed while signed in appear in that customer's account history. Guest and older orders without a customer ID can be tracked by reference. Browser-only demo profiles are separate from customer accounts. Wishlist, cart, newsletters and demo reviews remain browser-local. Customers attach repair photos in WhatsApp. Earlier demo orders and repair records remain in the browser.

## Verify and deploy

`npm test` runs an integration check against a temporary MongoDB replica set. The first run may download MongoDB. Set `MONGODB_TEST_URI` to use a replica-set test server instead. The test creates and drops a uniquely named test database.

For production, deploy the Node app on a Node-capable host with a persistent MongoDB server or Atlas. Run the build before starting Express. Serve the frontend and API on the same HTTPS origin, set `SECURE_COOKIES=true`, and set `HOST` and `PORT` as required by your host. Configure `TRUST_PROXY=true` only if exactly one trusted reverse proxy is in front of Express. Keep the MongoDB URI, password and signing secret in the hosting environment. The existing static Sites deployment runs separately and does not host this Express server.

Use `npm run build:demo` only when intentionally building the browser-only storefront.

## Online payments

Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` in Render’s **Environment** settings or in `server/.env` for local development. Start with a matched pair of Razorpay Test Mode keys. Checkout offers Cash on Delivery when Razorpay is unconfigured.

In the same Razorpay mode, enable automatic capture and configure a webhook at `https://YOUR-HOST/api/payments/razorpay/webhook` for `payment.captured` and `refund.processed`. Use the same webhook secret as the server. The webhook requires a public HTTPS endpoint. Verify a completed test checkout and the webhook before using Live Mode credentials.

The admin order details show the payment reference, test mode and refunded amount. Online payments charge the server-calculated merchandise total after coupons. Admin confirmation reserves stock. If stock cannot be fulfilled, process the refund in Razorpay and wait for it to appear in the admin panel before cancelling the order.
# Customer notifications and dashboard

The account order history displays status changes. Giveaway winners see their prize in their order history. The admin overview includes low-stock alerts, top products and offer usage.

For email delivery, configure `SMTP_HOST`, `SMTP_PORT` (default 587), `SMTP_FROM`, and, if required, `SMTP_USER` and `SMTP_PASSWORD` on the server. Set `SMTP_SECURE=true` for implicit TLS on port 465. The server retries failed deliveries every minute. Without SMTP configuration, account notifications remain available and emails are disabled.

When `SMTP_USER` is an email address, the service sends one setup-check email to that address and records successful delivery in MongoDB. Failed attempts are retried.

### Render Free email delivery

Render Free blocks outbound SMTP ports 25, 465 and 587. For HTTPS delivery, configure a verified Brevo sender and set `BREVO_API_KEY` and `BREVO_SENDER_EMAIL` in Render. Optionally set `BREVO_TEST_EMAIL` for the one-time setup check. Brevo takes precedence when both required values are present. Keep API keys in Render's environment settings.

### Account recovery and admin sign-in

Password reset and email verification use the configured mail provider. Account links use `APP_ORIGIN` or Render's external service URL. Verification is shown on the customer account page. Existing customers can request a link there. Password reset invalidates earlier sessions and requires a fresh sign-in.

Admin sign-in uses the configured `ADMIN_PASSWORD`. The server no longer uses `ADMIN_TOTP_SECRET`; remove the unused variable from your hosting environment. Use a strong unique admin password and keep `SESSION_SECRET` private.

### Sales invoices without GST

Confirmed orders receive a sales invoice snapshot in MongoDB. Customers can view their own invoices in Order history, and admins can open invoices from Orders. Use Print / Save PDF in the browser to export a copy. Test-payment and cancelled orders do not show an invoice. This format does not collect GST and is not a GST tax invoice. If your business must register for GST, consult your accountant before using this format for taxable sales.
