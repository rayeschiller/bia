# Payments and practice reminders

The free path ends after **At the Table**. Lesson bodies, vocabulary, review items and paid audio are served after an access check. The public path shows lesson titles. Google sign-in and Redis are required to buy and to schedule push. The calendar option works without an account.

## Stripe Checkout

Use the existing Stripe account’s test environment for validation. The Stripe connection in chat and the credentials used by the deployed app are separate. Keep secrets in a local ignored `.env.local` for development or in the hosting provider’s secret store. Never put them in a browser bundle, source control or a message.

| Server setting | Purpose |
| --- | --- |
| Auth.js and Redis settings | Follow the [account setup](../README.md#accounts--sync-setup). Use an isolated test database for preview. |
| `BIA_SITE_URL` | Canonical HTTPS origin with no trailing slash. Local testing can use `http://localhost:3000`. Redirect other domains to the canonical one. |
| `BIA_STRIPE_MODE` | Set to `test` for phone testing, including on the production domain. Hosting a beta there requires an explicit mode. Only an approved live rollout should set `live`, which is accepted only on Vercel production. Test purchases stay separate from live purchases. |
| `STRIPE_PRICE_ID` | The one-time Price ID from the Bia product in this environment. |
| `STRIPE_SECRET_KEY` | Prefer a [restricted server key](https://docs.stripe.com/keys) with Checkout Sessions write and Products and Prices read access. Use a test key locally and in preview. Only Vercel production accepts a live key. |
| `STRIPE_WEBHOOK_SECRET` | Signing secret for the exact endpoint in the same Stripe environment. The CLI listener has its own signing secret. |
| `BIA_SUPPORT_EMAIL` | Public support address shown on the unlock page. Set a monitored inbox before enabling checkout. |
| `BIA_OWNER_EMAIL` | The course owner's exact, verified Google sign-in email. Set this as a server-side secret in Production only. Leave it unset to disable owner tools. |

### Complimentary access

The owner has full access and can open **Settings → Give free access**. Add the exact email shown in the learner’s Google account. Bia sends no invitation. Ask the learner to sign in or refresh the course. Sessions created before email verification was recorded may need to sign in again. Each grant binds to the first verified Google account that uses it. Remove and re-add the address to grant it to a different account.

Only the owner can read or edit the list. Redis keeps the email and a reference to the claiming account separately from purchases and progress. Removing a grant leaves paid access and saved progress intact. An already open Stripe page can still take payment, so ask recipients to close any existing checkout first.

### Checkout display name

New Bia Checkout Sessions set `branding_settings.display_name` to `Bia`. This changes the hosted heading only. [Stripe’s Checkout reference](https://docs.stripe.com/api/checkout/sessions/create?query=branding_settings) explains which surfaces use the account name. An existing session keeps its original parameters until it expires.

The [Checkout Session](https://docs.stripe.com/api/checkout/sessions/create) uses a Stripe catalog price for **US$9.99 plus applicable tax**. The server checks the one-time price, currency, tax behavior and course against [course.ts](../src/lib/course.ts) before redirecting. No browser Stripe key is required. Adaptive currency conversion is disabled. The webhook checks that Stripe Tax completed and that only tax changed the total. Before changing the price, version the offer and update the amount checks so already-open sessions can still be fulfilled.

### Test catalog and tax

The existing account’s test environment has a product named **Bia · Conversational Farsi** with product metadata `course=bia-farsi-6-13` and an exclusive USD price of 999 cents. Use the same metadata when creating a separately approved live product. The [Stripe product tax code](https://docs.stripe.com/tax/tax-codes) selected for testing is `txcd_20060058`, self-study web training. Confirm the live product’s classification before selling.

Checkout has automatic tax on. [Stripe Tax setup](https://docs.stripe.com/tax/set-up) requires an active registration for each jurisdiction in which Stripe should collect. Test and live settings are separate. Review **Tax → Locations** in the relevant Dashboard before launch.

### Webhook setup

In Stripe Workbench, add an HTTPS event destination at `/api/stripe/webhook` on the canonical domain for each environment. Use snapshot events with the SDK’s API version. Make sure deployment protection allows Stripe to reach that endpoint. Subscribe to all five events.

- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`
- `checkout.session.async_payment_failed`
- `checkout.session.expired`
- `charge.refunded`

For local development with the existing test profile, use the [Stripe CLI](https://docs.stripe.com/cli/listen) and the local listener secret. Keep the listener running during manual testing. It can forward test events without creating a Dashboard endpoint.

```sh
stripe listen --latest --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,checkout.session.expired,charge.refunded --forward-to localhost:3000/api/stripe/webhook
```

Only a verified paid webhook grants access. The return page refreshes the stored purchase state. Delayed payments remain pending. A full refund revokes the corresponding purchase, and a partial refund leaves access in place. Monitor disputes separately. For a missing purchase, check the event delivery status in Stripe and resend a failed event after fixing the error. Avoid asking the learner to pay again. Keep durable backups of Redis purchase records and monitor eviction.

### Payment acceptance checks

1. In preview, use the same origin for OAuth, checkout and the Stripe webhook. Confirm the **Stripe test mode** banner. Sign in with a test Google account. A guest visiting `/lesson/feelings-1` should land at `/unlock`.
2. Cancel Checkout. Verify free review still works. Retry twice and confirm both attempts use one session. Use [Stripe’s test payment methods](https://docs.stripe.com/testing) in the test environment only.
3. Complete a $9.99 test purchase. Confirm the webhook returns 200, the status becomes purchased and a second purchase is unavailable. Unit 6 opens after all 11 free lessons. Repeat sign-in on another device. Before launching in a location where tax applies, verify the expected tax on a test payment with a matching registration.
4. Test delayed success and failure, duplicate delivery and a full refund. Refresh the paid lesson after a refund. It should return to the purchase page. Verify a second account cannot see the first account’s purchase.
5. When ready for a separately approved production rollout, configure the corresponding live secrets and webhook on the final domain. Never copy test purchases into production.

### Payment recovery

Alert on failed Stripe webhook deliveries and the log message `Bia payment validation failed`. Use the logged Stripe event ID to investigate. Check the course, buyer, mode, price and tax against the original session before replaying. Retrying unchanged invalid data will fail again. Reconcile paid sessions with course access before asking anyone to try checkout again.

## Daily practice

The ten-second test bypasses daily scheduling. To test production scheduling on an iPhone, use the installed Home Screen app, select a time a few minutes ahead, save on this device, then lock the phone. Check for one alert and restore the preferred time. A second save after a successful delivery on the same local date will still respect the daily limit.

Confirm Vercel lists the minute cron for `/api/cron/practice` and the `bia-daily-practice` queue trigger for `/api/queues/daily`. Production saves start a delayed backup wake-up for the earliest due reminder. The callback schedules the next wake-up, and Redis prevents double sends when cron overlaps. This adds queue usage. Existing users can save again to start the backup. Watch for `Practice backup scheduling failed`, `Practice scheduler failed` and `Practice notifications failed`. A successful push request means the push provider accepted the message. Check phone delivery separately.


**Send test in 10 seconds** schedules one notification and leaves the daily schedule unchanged. Close Bia or lock the device after tapping it. Each device can request one test every 30 seconds.

On a protected Vercel preview, set `BIA_PREVIEW_REMINDERS=1` with preview-only VAPID credentials and Redis. This option uses a temporary browser cookie. It schedules the next two daily reminders using Vercel Queues, with a separate Redis namespace per deployment. The messages contain only a scheduled time. Turning off reminders removes the subscription. This route never enables anonymous testing on the public site.

In **Settings → Daily practice reminder**, select a time. **Add to calendar** downloads a recurring five-minute event with an alert. Save the event and check the calendar’s alert settings. Change or remove the series in the calendar. Avoid setting up both methods if you only want one alert.

To offer background Web Push, configure these server variables and redeploy.

| Server setting | Purpose |
| --- | --- |
| `BIA_WEB_PUSH` | Set to `1` to enable the minute schedule in [vercel.ts](../vercel.ts). This requires a plan supporting [per-minute scheduling](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing). |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Generate a stable pair once per environment with `npx web-push generate-vapid-keys` in a private terminal. Only the public key is sent to the browser. |
| `VAPID_SUBJECT` | A monitored `mailto:` address or HTTPS contact URL for the sender. |
| `CRON_SECRET` | A separate random secret of at least 16 characters. Vercel adds it to the [scheduled request](https://vercel.com/docs/schedules/cron-jobs/manage-cron-jobs). |

One signed-in Google account can schedule one device. Saving on a new device replaces the old one. The schedule stays in the saved time zone and adjusts for daylight saving. Save again after traveling if desired. Signing out and resetting learning progress do not cancel a reminder. Use **Turn off notifications** to remove it.

Test a few minutes ahead on Android Chrome and on an [iPhone Home Screen web app](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) running iOS 16.4 or later. Allow notifications, close Bia, wait for delivery, and tap the notification to reopen it. Test changing the time, permission denial and turning it off. Keep the calendar option available. The job processes up to 100 due reminders per minute, skips sends over an hour late and removes expired subscriptions. It prioritizes avoiding duplicates over retrying ambiguous push failures. Monitor failures and queue delays before growing beyond the initial audience.

## Local checks

Run `npm test`, `npm run lint` and `npm run build`. The optional Redis integration tests use the installed `redis-cli` against an empty, disposable Unix socket. They simulate Stripe and push delivery locally.

```sh
BIA_TEST_REDIS_SOCKET=/path/to/disposable/redis.sock npm test
```

### Optional Stripe test transaction

This separate check **creates Stripe test records** in the selected account. It uses a synthetic Google identity and disposable Redis. The application creates and expires one checkout, then opens a second checkout for the same test learner. A Stripe CLI test fixture completes the second checkout with a test card. The check verifies the signed purchase event, confirms a different account still has free access, and refunds only its own synthetic payment to verify revocation. No real card or money is involved.

Use the existing test profile, matching local credentials, and a fresh Redis Unix socket. The check starts its own temporary listener. It assumes the configured San Francisco test address has a zero-tax result and requires permission to retrieve the synthetic payment and refund it in test mode. Keep the hosted app’s key limited to the permissions listed above.

```sh
BIA_TEST_REDIS_SOCKET=/path/to/disposable/redis.sock BIA_VERIFY_STRIPE_TEST=1 \
  node --env-file=.env.local node_modules/vitest/vitest.mjs run \
  src/lib/server/billing.test.ts -t 'creates a Stripe test checkout'
```

This checks the server flow. Test the real Google login, hosted checkout UI, return to the course and a second device separately before launch.
