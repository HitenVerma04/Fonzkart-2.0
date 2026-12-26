# Model landing pages: copy deck

For the buyback model pages (`/sell/[brand]/[model]`, template `components/seo/SellModelLanding.tsx`) and the
refurbished model pages (`/buy/[model]`, template `components/seo/RefurbishedModelLanding.tsx`). The formulas live in
code (`lib/seo/model-seo.ts`, `lib/seo/faq.ts`, `lib/seo/condition-tiers.ts`), so a change here must be made there too.

## Copy rules

- Plain, honest Indian English. Short sentences. "Phone", not "device", in customer copy.
- **Never the word "cash"**, anywhere. Sellers are paid online: "paid by UPI or bank transfer", "paid online".
  Refurbished buyers "pay on delivery". The JSON-LD validator rejects "cash".
- No fake urgency ("only 2 left", "offer ends tonight"), no counts we do not have ("10,000 happy customers"), no
  ratings or reviews until real ones are collected (no `AggregateRating` / `Review` in JSON-LD).
- Every price comes from data: the model's max value, the engine's condition cuts, or the store's listings. Estimates
  are called estimates. Say "up to" for buyback prices and "from" for refurbished prices.
- Only claims the service backs today: free doorstep pickup in the areas we serve, the phone is checked at the door,
  a revised price can be refused at no charge (refund policy), payment before the executive leaves (about page),
  a registered company (`lib/company.ts`).
- Never another model's photo: a model without its own photo shows the neutral drawing (`/models/generic-device/`).
- Device names: brand said once (`fullDeviceName`): "Apple iPhone 15", "OnePlus Nord 4", "Samsung Galaxy S26 5G".

## Titles and descriptions

| Page | Title formula | Description formula |
|---|---|---|
| Buyback model, priced | `Sell {Device} for up to ₹{max} \| Fonzkart` | `Sell your used {Device} for up to ₹{max}. Instant quote, free doorstep pickup, paid by UPI or bank transfer once it is checked.` |
| Buyback model, no price yet | `Sell Your Used {Device} Online \| Fonzkart` (page is `noindex` until priced) | `Sell your used {Device} online. Instant quote, free doorstep pickup, paid by UPI or bank transfer once it is checked.` |
| Brand list | `Sell Used {Brand} Phones Online \| Fonzkart` | `Sell your used {Brand} phone for up to ₹{brand max}. Instant quote, free doorstep pickup, and paid by UPI or bank transfer once the phone is checked.` |
| Refurbished model | `Refurbished {Device} from ₹{lowest} \| Fonzkart` | `Buy a checked, refurbished {Device} from ₹{lowest} with a {n}-month warranty. Graded by condition, delivered to your door, pay on delivery.` |

- `{max}` is the dearest variant's max value (flawless, works fully, with box and bill). `{lowest}` is the cheapest
  in-stock listing. Prices in Indian grouping: ₹1,23,456.
- Keep titles near 60 characters and descriptions under 155; the batch script
  (`node scripts/seo/generate-jsonld.ts`) flags longer ones.
- Every page sets its canonical URL; a differently written address (capitals, brand twice) redirects to it.

## Hero

- **Buyback**: H1 `Sell your used {Device}`. Line: `Get up to ₹{max} for the {best variant}`. Support line:
  `Instant quote online, free pickup from your door, and paid by UPI or bank transfer once the phone is checked.`
  Buttons: `Get my exact quote` (opens the sell flow at this model's variants), `Prices by condition`.
  No price yet: `Answer a few questions to see what your phone is worth.`
- **Refurbished**: H1 `Refurbished {Device}`. Line: `From ₹{lowest}` (MRP struck through only when the listing has a
  higher MRP). Support line: `Checked and graded, with a {n}-month warranty. Delivered to your door, and you pay on
  delivery.` Buttons: `See it in the store`, `Prices by grade`.

## Condition tiers (buyback)

Prices are estimates from the model's max value, using the pricing engine's own screen and body cuts
(`MarketCuts.java`: screen good 15%, average 30%, below average 50%; body good 5.4%, average 12.6%, below average
22.7%), multiplied as the engine does, never below its lowest offer (15%), rounded down to ₹10
(`estimateTierPricesFromMaxValue`). Column heading: "Up to".

| Tier | Summary | What we check | Price |
|---|---|---|---|
| Like new | No scratches on the screen or body. | Screen without a mark · Body without dents or scratches · Everything works | max value |
| Good | Light scratches you notice only up close. | A few light screen scratches · Minor marks on the body · Everything works | max × 0.85 × 0.946 |
| Fair | Clear signs of use, still works fully. | Visible screen scratches · Scuffs or small dents on the body · Everything works | max × 0.70 × 0.874 |
| Heavy wear | Deep scratches, dents or a bent frame. | Deep screen scratches · Heavy dents, cracks on the back or a bent frame · Screen still works | max × 0.50 × 0.773 |

Note under the table (always shown):

> These are estimates. Your quote also counts the phone's age, anything that needs repair (a cracked screen, a weak
> battery) and a missing box, bill or charger, and shows you each change. Something not working? You can still sell
> it: the quote takes off the repair cost.

Why there is no priced "Needs repair" tier: a repair is taken off in rupees by part and model (a foldable screen costs
far more than a budget phone's), so one honest number per model does not exist. The note sends those sellers to the
quote instead.

Alternative tier wording (for A/B tests; keep the meaning):

| Tier | Variant A (default) | Variant B (shorter, for mobile) | Variant C (seller's voice) |
|---|---|---|---|
| Like new | No scratches on the screen or body. | Spotless | "It looks like the day I bought it." |
| Good | Light scratches you notice only up close. | Light marks | "A few marks, but you have to look for them." |
| Fair | Clear signs of use, still works fully. | Used, works fine | "It's clearly been used, but it works." |
| Heavy wear | Deep scratches, dents or a bent frame. | Well worn | "It's had a hard life, but the screen works." |

## Grades (refurbished)

From the store (`DEVICE_GRADES` in `lib/buyRepair.ts`), shown with the cheapest in-stock price per grade, its storage
options and warranty; a grade with nothing in stock says "Not in stock now".

| Grade | Wording |
|---|---|
| Superb | Looks like new, with no visible marks. |
| Good | Light marks you may notice up close. |
| Fair | Visible signs of use. Works perfectly. |

Note: "Every grade works fully. The grade only tells you how the phone looks."

## How it works

- **Buyback**: 1 `Get an instant quote`: Pick your {Device} variant and answer a few questions about its condition.
  Your price shows straight away. 2 `Free pickup at your door`: Choose a time. Our executive comes to you and checks the
  phone in front of you. 3 `Get paid online`: Once the phone is checked, you are paid by UPI or bank transfer before the
  executive leaves.
- **Refurbished**: 1 `Pick your phone` 2 `Order with your address` (we call you before delivery) 3 `Pay on delivery`.

## Trust points

- **Buyback**: Paid online, on the spot · No surprises at the door (revised price can be refused at no charge) · Free
  doorstep pickup · A registered company ({legal name}, GSTIN {gstin}).
- **Refurbished**: Checked and graded · {n}-month warranty (from the listings) · Delivered to your door · Pay on
  delivery.

## FAQ

The page and its FAQPage JSON-LD use the same list (`lib/seo/faq.ts`).

Buyback: How much can I get for my {Device}? · How is the final price decided? · How do I get paid? · Is pickup free?
· What should I do before I hand over my {Device}? · Does a missing box, bill or charger matter?

Refurbished: What condition is a refurbished {Device} in? · Does it come with a warranty? · How do I pay? · What is the
difference between the grades?

## Sticky call to action

- Buyback: `Sell your {Device} for up to ₹{max}` + button `Get my quote`.
- Refurbished: `Refurbished {Device} from ₹{lowest}` + button `See it in the store`.
