# FleetLine: items for you to review

Everything below works today in test/demo mode. These are the steps that need you (accounts, keys, legal text, or a go-ahead).

## Needs your go-ahead
1. **Force-push the rewritten history.** `main`, `saas/uk-platform` and `kerbside-mobile` have been rewritten locally so every commit is credited only to prodevsaqib, with no Claude credit lines. Reply "force push" in the thread to publish it.
2. **Live since 2 December 2026** from `main`. Add the Azure settings below.

## Azure Web App settings to add (backend `taxi-app-9e8db886`)
| Setting | Why | Example |
|---|---|---|
| `AUTH_SECRET` | Signs sign-in tokens. Without it everyone is signed out on each restart. | any 64+ random characters |
| `ADMIN_KEY` | Unlocks the super-admin console at `/admin`. Without it the console is closed in production. | a long random password |
| `APP_URL` | Where payment gateways send customers back. | `https://mango-cliff-09a292d10.5.azurestaticapps.net` |
| `API_URL` | Public backend URL for gateway return addresses. | `https://taxi-app-9e8db886-fjc2g4f7b7h9dgbp.westus3-01.azurewebsites.net` |
| `CORS_ORIGINS` | Optional: limit the API to your site. | the `APP_URL` value |

## Email (needed now for new sign-ups)
New companies and app passengers must enter a 6-digit code sent to their email. **Until an email provider is set, no code is delivered**: new companies stay on the "Check your email" screen and new passengers cannot book. In the meantime, unblock a company from `/admin` (open the tenant, then **Mark email verified**).
| Setting | Example |
|---|---|
| `RESEND_API_KEY` (resend.com, free tier) or `SENDGRID_API_KEY` | from the provider's dashboard |
| `EMAIL_FROM` | `FleetLine <no-reply@yourdomain.com>`, on a domain you have verified with the provider |

## Google Maps keys
- The website's address search works with the current key (checked 7 December 2026).
- **That key has no restrictions**, and the website exposes it to every visitor. In Google Cloud > Credentials, restrict it to *Websites* `https://mango-cliff-09a292d10.5.azurestaticapps.net/*` (plus your own domain later).
- Once you do, the mobile app's address search (which runs on the server) needs its own key: create a second key restricted to *Places API (New)* only, and add it in Azure as `GOOGLE_PLACES_SERVER_KEY`.

## Payment gateway keys (all optional; each runs a demo checkout until set)
| Gateway | Settings | Where to get them |
|---|---|---|
| Stripe (UK/US) | `STRIPE_SECRET_KEY` (`sk_test_…` first), `STRIPE_WEBHOOK_SECRET`, `STRIPE_TAX=on` to let Stripe add VAT | Stripe Dashboard > Developers. Webhook URL: `<API_URL>/api/billing/webhook` |
| PayPal (UK/US) | `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_ENV=sandbox` (or `live`) | developer.paypal.com > Apps & Credentials |
| JazzCash (PK) | `JAZZCASH_MERCHANT_ID`, `JAZZCASH_PASSWORD`, `JAZZCASH_INTEGRITY_SALT`, `JAZZCASH_ENV=sandbox` | JazzCash merchant portal (sandbox.jazzcash.com.pk). Return URL: `<API_URL>/api/billing/return/jazzcash` |
| Easypaisa (PK) | `EASYPAISA_STORE_ID`, `EASYPAISA_HASH_KEY`, `EASYPAISA_ENV=sandbox`, `EASYPAISA_STATUS_URL` | Easypaisa merchant onboarding. Postback URL: `<API_URL>/api/billing/return/easypaisa`, IPN URL: `<API_URL>/api/billing/return/easypaisa/ipn` |

The JazzCash and Easypaisa request formats were written without merchant documents and have never been run against a sandbox. Check them and run one sandbox payment each before taking real money.

**Until a gateway has keys, its demo checkout lets any company owner switch on a paid plan for free.** Disable a gateway in `/admin` to close that.

## Mobile app notifications (optional)
- Expo-built apps get push notifications with no setup.
- For a native Android app, add `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL` and `FCM_PRIVATE_KEY` from a Firebase service account (Firebase console > Project settings > Service accounts).

## Super admin
- Open `/admin`, enter the `ADMIN_KEY`, and use the **Payment gateways** tab to add, enable or disable JazzCash, Easypaisa, Stripe and PayPal. Changes take effect for visitors within 30 seconds.

## Visitor country detection
- The site guesses the visitor's country from the browser time zone (and from a CDN country header if you later put Azure Front Door or Cloudflare in front). Pakistan sees PKR with JazzCash/Easypaisa; UK and US see GBP/USD with Stripe/PayPal. Visitors can still switch country on the pricing page.

## Placeholders to replace
- Legal pages (`/legal/terms`, `/legal/privacy`, `/legal/dpa`) are templates. Have a UK solicitor review them, and add your company name, address and ICO registration number.
- Support/sales emails use `sales@fleetline.app`. Change to your real address.
- SMS (Twilio) and flight tracking keys are not set, so those features run in log-only mode.

## Data housekeeping
- Production Cosmos still has the `signup-test@example.com` company from the first signup test. Delete it from `/admin` (Delete tenant) once `ADMIN_KEY` is set.

## Tests
- `npm test` in `backend/`: unit tests (fares, phones, tokens, plans, gateway signing).
- `npm run e2e` in `backend/` against a running API: 44 checks across UK, US and Pakistan (signup, fixed currency, drivers and licensing, dispatch, driver app, pre-booking, corporate invoices, booking widget, tracking, billing per gateway, roles, GDPR, tenant isolation, super admin). It deletes all its dummy data at the end.
