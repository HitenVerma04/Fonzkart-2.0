# Razorpay / RazorpayX webhooks, idempotency and retries: audit

Scope: `backend/src/main/java/in/fonzkart/backend/wallet/` (partner wallet top-ups through Razorpay, customer payouts
through RazorpayX for device buybacks). Audited 2026-12-19 on branch `expo-sdk-58`.

Line numbers in **Where** are those of the code *before* this change. Severity: **Critical** (money can be paid or
credited twice, or lost), **High** (wrong money state shown or a payout stuck with no way out), **Medium** (wrong
under rare timing, or no operator visibility), **Low** (hardening).

RazorpayX stays **off by default**: nothing here sends money unless `RAZORPAYX_ACCOUNT_NUMBER` and the RazorpayX keys
are set; with them empty, payouts are still recorded as `due` for an admin to transfer by hand (unchanged).

## What was already right (kept)

| Area | Where | Notes |
|---|---|---|
| Signature over the raw body | `WalletController.java:81-86`, `RazorpaySignatures.java:39-45` | The body is bound as `byte[]`, so the HMAC is over exactly what Razorpay sent. |
| Constant-time compare | `RazorpaySignatures.java:47-50` | `MessageDigest.isEqual`. |
| Missing / empty signature header, empty secret | `RazorpaySignatures.java:40-42`, `RazorpayWebhookService.java:55-66` | Refused (400); no secret configured → 503. Both secrets (Razorpay and RazorpayX) are always checked. |
| Event id idempotency | `RazorpayWebhookService.java:77-85`, `schema.sql` `RazorpayEvent_pkey` | `X-Razorpay-Event-Id` is the primary key and is inserted in the same transaction as the effect (`ON CONFLICT DO NOTHING`), so a second delivery returns `{ok, duplicate}` with 200, and two deliveries at the same moment serialise on the key. |
| Ledger idempotency | `WalletLedger.java:264-273` | Every ledger entry has a unique `idempotencyKey` (`topup:<paymentId>`, `debit:<orderId>`): a payment can only be credited once, an order only charged once. |
| Idempotency key on payout creation | `RazorpayClient.java:262-264`, `CustomerPayoutService.java:230` | `X-Payout-Idempotency = <payoutId>-<attempt>`, the same for every resend of one attempt. |
| Top-up row lock | `WalletTopUpService.java:191-196` | `SELECT … FOR UPDATE` on the top-up, so verify and webhook cannot both credit. |

## Findings

### F1. Critical: a late event of an earlier attempt could fail the current one and lead to paying twice
**Where:** `CustomerPayoutService.java:255-258, 265-268, 273-281`, `payoutBody` `:413`.
**Scenario:** attempt 0 fails (`payout.failed`), an admin retries → attempt 1 is sent and is processing. Every attempt
used the same `reference_id` (the payout id), so a redelivered or late `payout.failed` / `payout.reversed` of attempt 0
was matched to the payout, overwrote `razorpayPayoutId` with attempt 0's id and marked the payout failed while attempt 1
was really on its way. An admin then retries again (attempt 2) → the customer is paid by attempt 1 **and** attempt 2.
**Changed:** later attempts are sent with `reference_id = <payoutId>-<attempt>` (attempt 0 keeps the bare id, so
nothing already sent changes) and `notes.payoutAttempt`. `applyRazorpayPayout` works out the attempt of every entity
(`attemptOf`) and ignores events of another attempt; a stale *processed* is reported to the admins ("the customer may
have been paid twice"). A second RazorpayX id for the same attempt never overwrites the first: the payout goes to an
admin. New class `PayoutTransitions` (reference / key helpers).
**Tests:** `PayoutWebhookEdgeCasesIntegrationTest.anEventOfAnEarlierAttemptDoesNotTouchTheCurrentOne`,
`PayoutTransitionsTest.eachAttemptHasItsOwnReferenceAndKey`.

### F2. High: events out of order could move a payout backwards (reversed → paid)
**Where:** `CustomerPayoutService.java:269-282`.
**Scenario:** RazorpayX sends `processed` then `reversed`, but they arrive reversed first: the payout went `failed`,
then the late `processed` was allowed from `failed` and set it `paid` with a UTR, though the money came back. Also
`processed` arriving before `queued` was harmless only by luck, and the create answer ("processing") racing a faster
webhook had no ordering rule.
**Changed:** an explicit transition table (`PayoutTransitions.allowed`), applied on the last RazorpayX status seen for
the current attempt (new column `CustomerPayout.razorpayStatus`):
`queued/pending/scheduled → anything later`, `processing → processed/reversed/failed`, `processed → reversed`,
`reversed/failed/rejected/cancelled → nothing`. A move the table does not allow is ignored; *failed after processed*
(not a RazorpayX move) is reported to the admins. A reversal only fails a payout the wallet paid (one an admin paid by
hand stays paid).
**Tests:** `payoutEventsOutOfOrderNeverMoveItBackwards`, `PayoutTransitionsTest.aLaterStateIsNeverOverwrittenByAnEarlierOne`.

### F3. High: concurrent webhook / create answer / fetch on one payout raced (read, then write)
**Where:** `CustomerPayoutService.java:250-283` (no lock; the payout was read, decided on, then updated).
**Scenario:** `payout.processed` webhook and the reconciliation fetch arrive together: both read `sending`, both decide.
The `status <> paid` guard kept "paid" single, but the `failed` vs `paid` decisions and the razorpay id overwrite could
interleave, and with F2 a stale state could win.
**Changed:** every entity is applied in one transaction under `SELECT … FOR UPDATE` on the payout row
(`applyLocked`); the decision is made on the locked row.
**Tests:** `aWebhookAndAFetchAtTheSameMomentPayAndNotifyOnce` (10 parallel webhook + direct applies → paid once, one
"Payment sent").

### F4. High: another amount or currency was applied without a check
**Where:** `CustomerPayoutService.java:250-283` (amount/currency never read); `WalletTopUpService.java:198-201`
(top-up amount mismatch only logged; currency never read).
**Scenario:** a payout entity reporting ₹900 for a ₹9,000 debt (a mistyped manual payout in the dashboard, or someone
else's payout carrying our reference) would mark the order paid. A top-up paid in another currency would be credited
as if the minor units were paise.
**Changed:** payouts: an entity whose `amount` or `currency` differs from ours is never applied; the payout gets a
`reviewReason`, everything automatic stops on it and the admins are told (they can mark it paid by hand after checking
RazorpayX). Top-ups: another currency is not credited (`failureReason` + admin alert); another amount in INR is
credited as captured (the money did arrive) and reported to the admins.
**Tests:** `anotherAmountIsNeverAppliedAndStopsEverythingForAnAdmin`, `aPaymentInAnotherCurrencyIsNotCredited`.

### F5. Critical: a create call whose answer was lost could be paid twice, or resent forever
**Where:** `CustomerPayoutService.java:229-243`, `recheckSending` `:328-345`, `WalletJobs.java:28-43`.
**Scenario:** `POST /v1/payouts` times out after RazorpayX made the payout. The payout stayed `sending` with no
RazorpayX id, and every 5 minutes, forever, the job sent the same request again with the same key. That is only safe
while RazorpayX still honours the key and the body is identical: if the order's UPI ID was edited in between, the
resend is refused (same key, other body) → the code marked it `failed` → an admin retry (new key) pays a second time.
And with RazorpayX down, it would be hammered every 5 minutes with no end and no admin signal.
**Changed:** a call with an unknown outcome (timeout, connection lost, 5xx, an error on our side after the call) counts
`sendTries` and waits an exponential backoff (2 min doubling, at most 2 h) in `nextTryAt`. Before any resend, RazorpayX
is asked by `reference_id` (`RazorpayClient.findPayouts`, `GET /v1/payouts?reference_id=`) whether the payout exists;
if it does, it is followed, not sent. A refusal after an unanswered call is not taken as "nothing was paid": the payout
goes to an admin. After `MAX_SEND_TRIES` (8, about 6 hours) it stops and asks an admin (`reviewReason`, admin alert).
An admin's retry of such a payout looks it up again first and only makes a new attempt when RazorpayX has none. One
send per payout at a time (a short claim on `nextTryAt`), so the pickup's own send and the job can never send in
parallel.
**Tests:** `aCreateCallWhoseAnswerIsLostDoesNotPayTwice` (made-but-answer-lost → looked up, not resent; nothing made →
resent with the same key, made once), `afterTheLastTryAnAdminIsAskedAndARetryFollowsWhatRazorpayXMade`.

### F6. High: a handler error made Razorpay retry, and could get the webhook disabled
**Where:** `RazorpayWebhookService.java:77-89`.
**Scenario:** any exception inside the handler (database hiccup, a bug, a row not there yet) rolled back correctly but
answered 500. Razorpay retries with its own schedule and **disables a webhook that keeps failing**, after which every
event (top-ups, payouts) is silently lost. There was also no record of what failed.
**Changed:** a failure is still rolled back as a whole, but the delivery is stored in the retry queue
(`RazorpayEvent.status = retry`, with its body, `attempts`, `nextAttemptAt`, `lastError`) and Razorpay gets 200
`{ok, queued}` at once. `WalletJobs.webhookRetries` (every minute) applies due events under `FOR UPDATE SKIP LOCKED`
with exponential backoff (1 min doubling, at most 6 h); after `MAX_ATTEMPTS` (10) the event is `dead` and the admins
are notified. Admins: `GET /api/staff/wallets/webhook-events?status=open|retry|dead` (no bodies: they hold customer
details), `POST …/{eventId}/retry`, `POST …/{eventId}/dismiss`; the overview shows `deadWebhookEvents`. Only when the
event cannot even be stored is 503 returned (Razorpay then resends). The body is dropped once applied.
**Tests:** `aPayoutHandlerFailingHalfWayIsQueuedRetriedWithBackoffAndDeadLetteredForAdmins`,
`aTopUpHandlerFailingHalfWayIsRolledBackAndNeverCreditsTwice`.

### F7. Medium: notifications were sent inside the webhook transaction
**Where:** `CustomerPayoutService.java:349-367, 369-389`, `WalletTopUpService.java:211-215`.
**Scenario:** inside a webhook, `finishPaid` / `fail` / `applyCaptured` joined the webhook's transaction, so their
"after the transaction" notifications were really sent before it committed. If anything later in the handler failed,
the customer still got "Payment sent" for a change that was rolled back, and the retry sent it again.
**Changed:** new `AfterCommit` helper: notifications run only after the commit, in a new transaction of their own.
**Tests:** the half-way failure test asserts no "Payment sent" before the successful retry and exactly one after.

### F8. High: a capture arriving before (or without) our order id was dropped for good
**Where:** `WalletTopUpService.java:191-198`, `RazorpayWebhookService.java:95-101`.
**Scenario:** `payment.captured` / `order.paid` for a top-up whose row is not found by `razorpay_order_id` (the create
answer was lost after Razorpay made the order, or a race) was recorded as done and never looked at again: the partner
paid, the wallet never got the money.
**Changed:** the top-up is also found through the order's `receipt` / `notes.topUpId` (and its Razorpay order id is
filled in); when the event is marked as a wallet top-up (`notes.purpose = wallet_topup`) but no row exists yet, it goes
to the retry queue (F6) instead of being dropped. Payments that are not top-ups are still ignored.
**Tests:** `aCaptureBeforeOurTopUpRowIsQueuedAndAppliedLater`.

### F9. High: refunds of top-ups were ignored
**Where:** `RazorpayWebhookService.java:94-112` (no refund events).
**Scenario:** a top-up refunded from the Razorpay dashboard left the money in the partner's wallet: the partner can
spend money Fonzkart has already given back.
**Changed:** `refund.created`, `refund.processed`, `payment.refunded` take the refunded amount back out of the wallet
(ledger `ADJUSTMENT` by `razorpay`, key `refund:<paymentId>:<refundId>`, once per refund, never more than the payment
added less earlier refunds; it may take the balance below zero, which only blocks new holds). `refund.failed` gives it
back (once). A refund that arrives before its payment was credited is queued (F6). The partner and the admins are told.
Kind `ADJUSTMENT` was used (not a new kind) so the apps show it without an update.
**Tests:** `refundsTakeMoneyBackOnceAndNeverMoreThanThePaymentAdded`.

### F10. Medium: a late `payment.captured` showing an already refunded payment was not credited
**Where:** `RazorpayWebhookService.java:96-97`.
**Scenario:** a delivery that comes after a quick refund shows `status: refunded`. It was skipped, but the refund event
(now applied, F9) takes money back: the wallet would end up below what is right.
**Changed:** a payment with `captured: true` is credited whatever its later status; refunds are separate events.
**Tests:** no dedicated test (a two-line condition in `RazorpayWebhookService.apply`).

### F11. Medium: reconciliation had no threshold for stuck payouts and no admin signal
**Where:** `CustomerPayoutService.java:328-345`, `WalletJobs.java:28-43`.
**Scenario:** payouts RazorpayX keeps `queued` (low RazorpayX balance) were polled every 5 minutes forever and nobody
was told. The poll condition was based on `updatedAt` only.
**Changed:** `reconcile(Duration)` (WalletJobs, every 5 min): made payouts RazorpayX has not reported on for 10 minutes
(`lastCheckedAt`) are fetched and applied through the transition table; unmade ones are resent only after their
backoff (F5); one kept `queued` or `pending` for more than a day goes to an admin ("often a low RazorpayX balance").
**Tests:** `reconciliationFetchesQuietPayoutsAndAppliesWhatRazorpayXSays`.

### F12. Medium: a double click on "Retry" could make two attempts
**Where:** `CustomerPayoutService.java:317-319` (the update compared the status only).
**Scenario:** before this change that was enough (`failed → sending` happens once). Now a payout waiting for an admin's
check is `sending` and stays `sending` when retried, so a status compare alone would let two clicks both add an
attempt.
**Changed:** the retry update also compares `attempts`, so only one click makes a new attempt.

### F13. Medium: two payout changes could overwrite each other's `answers.payout`
**Where:** `CustomerPayoutService.java:392-400`.
**Scenario:** read-modify-write of the order's `answers` JSON without a lock.
**Changed:** the order row is locked (`SELECT … FOR UPDATE`) before it is read and written. Other writers of `answers`
(the order screens) do not take this lock, so this only serialises payout writers; a full fix needs a version column on
`Order`, which is a Prisma/JPA schema change and was **not** made.

### F14. Low: hardening of the webhook front door
**Where:** `RazorpaySignatures.java:47-50`, `RazorpayWebhookService.java:67-74`.
**Changed:** hex compared in lower case with `Locale.ROOT`; bodies over 1 MB, or that are not a JSON object, are
refused with 400 before anything is written; an absurd `X-Razorpay-Event-Id` (over 100 characters) falls back to a
hash of the body; event names are cut to 100 characters; queued errors store the exception's message only, never a
stack trace; every answer is one of `{ok}`, `{ok, duplicate}`, `{ok, queued}`, `{"error": "Invalid signature" |
"Invalid body" | "Razorpay webhooks are not set up" | "Try again later"}`.
**Tests:** `RazorpayWebhookSignatureTest` (missing / empty / blank / wrong-secret / truncated / extended signature,
one byte of body changed, no secrets, not JSON, a JSON array, empty and oversized bodies, the RazorpayX secret, event
ids), `badSignaturesChangeNothingAndSayNothingInternal` (over HTTP: 400 with exactly `{"error":"Invalid signature"}`,
nothing recorded).

### Checked, no change needed
* **Ledger double debit / credit under partial failure:** the ledger joins the caller's transaction, so a handler that
  fails after the ledger insert rolls the entry back with everything else; the retry inserts it once (key). Verified
  by `aTopUpHandlerFailingHalfWayIsRolledBackAndNeverCreditsTwice`. Payout events never touch the ledger (the debit is
  at pickup, keyed by order), asserted in the concurrency test.
* **Same event delivered concurrently:** serialised by the `RazorpayEvent` primary key (second insert waits, then does
  nothing). `concurrentDeliveriesOfOneEventApplyItOnce` (12 parallel deliveries of one event, and 12 different events
  for one payment).
* **Events for unknown payouts / orders:** recorded as done and ignored (a log line), never an error.
  `anUnknownPayoutIsIgnored`, refund of a non-top-up payment in the refund test.
* **`payment.failed` after `payment.captured`:** only moves a top-up out of `created`, so a paid top-up stays paid.

## Schema

All new columns are created at startup by the existing runner (`WalletSchema`, `@Order(0)`, `wallet/schema.sql`,
`ALTER TABLE … ADD COLUMN IF NOT EXISTS`). The wallet tables are read and written with `JdbcTemplate` only (no JPA
entity), so `ddl-auto: validate` never sees them. Nothing was run against a live database.

* `RazorpayEvent`: `status` (default `done`, so earlier rows count as applied), `attempts`, `nextAttemptAt`,
  `lastError`, `payload`, `updatedAt`, index `(status, nextAttemptAt)`.
* `CustomerPayout`: `razorpayStatus`, `sendTries`, `nextTryAt`, `lastCheckedAt`, `reviewReason`.

## API additions (admins only)

* `GET /api/staff/wallets/payouts?status=review`: payouts waiting for an admin's check. Every payout view now also has
  `needsReview`, `reviewReason`, `razorpayStatus`.
* `GET /api/staff/wallets/webhook-events?status=open|retry|dead`, `POST …/{eventId}/retry`, `POST …/{eventId}/dismiss`.
* `GET /api/staff/wallets` adds `payoutsToCheck` and `deadWebhookEvents`.
* "Mark paid" is now also accepted for a `sending` payout that waits for an admin's check; "Retry" for one looks
  RazorpayX up first.

## Not done / follow-ups

1. **Admin app and website screens** for the new states (payouts to check, webhook events, retry / dismiss buttons):
   the API is there; `mobile/` and the Next.js site were out of scope for this change.
2. **Razorpay dashboard:** subscribe the webhook to `refund.created`, `refund.processed`, `refund.failed` (and keep
   `payment.captured`, `order.paid`, `payment.failed`, `payout.*`) for F9 to take effect.
3. **`Order` version column** for full protection of `answers` against concurrent writers (F13).
4. **RazorpayX idempotency-key lifetime:** the lookup before every resend (F5) means correctness does not depend on how
   long RazorpayX keeps a key, but this should still be confirmed against RazorpayX's current documentation before
   RazorpayX is switched on, as should the `reference_id` filter of `GET /v1/payouts` used by the lookup.
5. **UPI ID verification** before sending (postponed earlier) is unchanged: only the format is checked today.
