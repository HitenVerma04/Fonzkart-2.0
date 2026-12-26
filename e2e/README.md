# Website tests

Two suites for the Next.js website (the repo root). Neither one touches fonzkart.in, the live API, a database or a
mail server.

| Suite | Command | What it runs |
| --- | --- | --- |
| End to end | `npm run test:e2e` | Playwright, `e2e/*.spec.ts`, against `next dev` on port 3210 |
| Unit | `npm run test:unit` | Jest (`jest.config.js`, next/jest), `__tests__/*.test.ts(x)` |

## First run

```bash
npm install                       # adds @playwright/test, jest, @testing-library/* (devDependencies)
npx playwright install chromium   # the only browser the suite uses
npm run test:unit
npm run test:e2e
```

Useful options: `npx playwright test --project=desktop` (or `mobile`), `npx playwright test e2e/scheduling.spec.ts`,
`npx playwright test --ui`, and `npx playwright show-report e2e/.report` after a run. Traces and screenshots of
failures go to `e2e/.results/` (ignored by git).

**Windows Smart App Control.** On some Windows machines the Chromium that Playwright downloads is unsigned and blocked
("spawn UNKNOWN"). `playwright.config.ts` checks for that and then drives the installed Google Chrome instead. Set
`E2E_BROWSER_CHANNEL=chromium` (bundled), `chrome` or `msedge` to choose yourself.

## How the end-to-end tests stay off the live services

The website calls the Spring Boot API from the **server** (server components and server actions in `lib/backend.ts`),
where the browser's `page.route()` cannot reach. So Playwright starts two local servers (`webServer` in
`playwright.config.ts`):

1. **`e2e/mock-backend/server.cjs`** on `127.0.0.1:4510`: a stand-in for the API, answering from the JSON in
   `e2e/fixtures/` (catalog, service area, buy store, orders). Its quote (`pricing.cjs`) is a small, predictable
   formula, so a test can work out the exact price it expects; it is *not* the real pricing engine. It keeps state per
   signed-in user, so tests running in parallel never see each other's orders, and offers test-only routes under
   `/__mock` (load orders, make the next booking fail, read back what the website sent).
2. **`next dev --port 3210`** with `BACKEND_URL` pointed at the mock, every `USE_API_*` switch on (so nothing falls
   back to Prisma), `DATABASE_URL` and `SMTP_*` pointed at dead local ports, and a test-only `AUTH_SECRET`. It is never
   reused from an earlier run, in case something else on that port talks to a real backend. The global setup warms up
   the pages and fails if the website did not ask the mock for the catalog.

In the browser, `e2e/support/test.ts` routes every request: the local site goes through, OpenStreetMap's reverse
geocoding is answered from `fixtures/nominatim-reverse.json`, `/api/festive` is stubbed, and everything else outside
(Google tag, map tiles, remote images) is blocked. A request to `fonzkart.in` fails the test.

Signing in: `e2e/support/session.ts` signs a session cookie with the test secret, exactly as `lib/session.ts` does, so
no sign-in call is made. The `customer` fixture gives each test its own user.

`next dev` (Next 16) writes an `AGENTS.md` at the repo root when it starts; if the run created it, the global
teardown removes it again. Prisma may print "Unable to require ... query_engine" in the server log: nothing in the
tested pages queries it (every part goes to the mock), and `DATABASE_URL` points nowhere anyway.

Clock: slots and express pickup depend on the hour in India. Tests run with `timezoneId: 'Asia/Kolkata'` and freeze
the page clock (`page.clock.setFixedTime`) where it matters; timers keep running, so no sleeps are needed.

## What is covered

Each spec runs on a `desktop` (1366×900 Chrome) and a `mobile` (Pixel 7) project.

- **`valuation.spec.ts`**: brand → model → variant → questionnaire → final offer with the exact price and the
  answers sent for the quote; going back (Recalculate) and changing answers changes the price; the browser Back button
  and a new variant change the max value; required answers on every step; battery health only on iPhones and exactly
  one of the two; an Android phone keeps the plain Battery problem; an iCloud-locked iPhone cannot continue; low
  battery health lowers the offer; a one-variant folding phone skips the variant step and gets the fold check; model
  search and "No models found".
- **`checkout.spec.ts`** (sell booking): address or location plus pincode required; pincode messages (length,
  leading 0, digits only, shown only after leaving the field); unserved pincode → "Area Not Serviceable" → notify
  request recorded; "Change Pincode"; the documented fallback when the availability check fails; "Detect My
  Location" fills address and pincode; UPI and bank transfer field checks; vouchers need no details; no cash wording;
  the happy path (posted body checked, order shown on My Orders); a guest gets the sign-up modal with required
  name/phone and an email-format check (browser validation, nothing sent).
- **`scheduling.spec.ts`**: slots by the time of day (9:30, 10:59, 11:00, 15:59, 16:00, and New Year's Eve), closed
  slots not offered, four days starting tomorrow after 4 PM, express only 10 AM–4 PM; "Choose How You Get Paid" waits
  for a slot or express; express clears the slot; the choice is kept going to payment and back (and posted, and shown
  on My Orders); rescheduling before confirming sends only the new day and slot; express bookings.
- **`payout-status.spec.ts`** (My Orders): signed out → login; empty state; placed; executive assigned (name, tel:
  link); **due → sending → paid** as the backend updates the order between reloads (status text, tracker, invoice
  link); a failed payout; completed; a cancelled pickup with its reason; a price under review; express label.
- **`buy-store.spec.ts`**: only active, in-stock devices; discounts and low-stock notes; condition and brand filters
  and the empty result; signed-out Buy now; checkout field checks (name, phone start digit, repeated digits, +91
  paste, short address); the happy path; a refusal from the backend shown in the dialog; `/screen-guard/cart`
  redirects (the cart is not launched).

The multi-item **cart** (`components/shop/CartCheckout.tsx`) is not reachable on the site yet, so it is tested as a
component in Jest (`__tests__/cart.test.tsx`): add, quantity up/down, the 5-per-guard limit, remove, empty cart, MRP,
savings and total, guards no longer in the store, a broken saved cart, another tab's changes, the checkout fields,
placing the order (stubbed server action) and a refusal.

## Unit tests (`__tests__/`)

- `validate.test.ts`: every booking/checkout field check in `lib/validate.ts` (phone, email, pincode, name, address,
  password, UPI, IFSC, bank account, IMEI, cellular, quantities) and that it agrees with the apps' copy.
- `order-status.test.ts`: status labels and tones, `payoutOf` for no payout / due / sending / failed / paid (wallet
  and by hand), `trackerSteps` for every stage, price reviews, leads, failure reasons, phone and order-ID helpers,
  wallet labels, and parity with the apps' `orderStatus.ts`.
- `booking-slots.test.ts`: pickup days, slots, the express window, booking problems and answers, across month, year
  and leap-day edges. These rules are inline in `FinalQuote.tsx`, so the pure copy in
  `mobile/packages/core/src/booking.ts` (imported read-only) is what is unit-tested; the e2e scheduling spec checks the
  website itself.
- `valuation.test.ts`: which questions each phone gets (iCloud, fold check, side key), `deviceName`, battery cycle
  bands, and parity with the apps' questionnaire. Prices come from the backend's engine, so there is no website
  pricing code to unit-test.
- `buy-repair.test.ts`: rupee formatting and ranges, grades, repair labels, served cities.
- `cart.test.tsx`: see above.

## Small changes made to the app for testing

- `components/sell/FinalQuote.tsx`: `aria-label="Back"` on the three icon-only back buttons of the booking steps
  (address, schedule, payment). No visible change.

## App bugs and gaps the tests found

Fixed (2026-12-20), and their tests now run:

- A refused booking used to send the customer to the sign-in page. `placeOrder` now returns the backend's reason,
  `FinalQuote` shows it above the confirm button and keeps the booking; a lost session opens the sign-in sheet.
  Test: `checkout.spec.ts` → "a refused booking keeps the customer on the page and says why".
- On phones the mobile bottom navigation covered the Buy checkout button. The sheet is now `z-[60]`. Tests: the
  three Buy checkout tests in `buy-store.spec.ts`, on both projects.
- A failed payout used to read "Pending". `OrderCard` now says "Delayed … Our team is retrying it" (never the
  bank's error), and a payout being sent says "On its way". Tests: `payout-status.spec.ts`.

Still open:

- **Signed-in customers are never asked for a phone number.** The contact step is skipped (`bookingStep` starts at
  `quote`) and the session has no phone, so the order's `answers.phone` is sent empty unless the backend fills it in
  from the account. Worth checking on the backend.
- When the service-area check fails (backend error), the booking carries on to the schedule as if the pincode were
  served (commented as intentional in `handleCheckServiceability`).
- The express pickup card is a clickable `div` with no button role or keyboard access.
