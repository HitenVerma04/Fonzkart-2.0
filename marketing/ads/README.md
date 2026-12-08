# Fonzkart ad banners (December 2026)

Six concepts, each made for a different ad slot, all in the website's light theme (background #f8fcf9, text #0a2914, Fonzkart green #16a34a) with the official logos. The finished files are in `out/`: PNGs, plus `out/jpg/` and `out/Fonzkart-Ad-Banners.zip` (everything in one download). `out/Fonzkart-Ad-Banners.pdf` is a one-page overview of all of them.

| # | Concept | Size | Where to use it |
|---|---------|------|-----------------|
| 1 | "Your old phone has one last job: PAY YOU." | 1080 × 1080 | Instagram and Facebook feed; Google responsive display (square) |
| 2 | "Sell your phone from your sofa." (3 steps) | 1080 × 1350 | Instagram and Facebook feed (4:5) |
| 3 | "Phones. Laptops. Watches. Consoles. WE BUY IT ALL." | 1080 × 1920 | Stories, Reels, YouTube Shorts |
| 4 | "Same phone. Better ending." | 1200 × 628 | Google Display and Demand Gen (landscape); Facebook link ads |
| 5 | "What's your old phone worth?" | 300×250, 336×280, 728×90, 300×600, 160×600, 320×100, 320×50 | Google Display Network image ads (each file is under 150 KB) |
| 6 | A4 poster with a QR code | 210 × 297 mm (2481 × 3509 px, 300 dpi) | Print: shop counters, notice boards, flyers. `out/ad6-poster-a4.pdf` is the file for the printer |

## Before running

- ₹18,400 is an example amount, and every ad says so in its small print. Swap in a real recent payout if you like.
- The ads only use claims the website already makes: instant price, free doorstep pickup, paid on the spot by UPI or bank, certified data wipe, now buying in Bengaluru.
- No other brand's names or logos appear anywhere.
- In the Story, the top and bottom 270 px have no text, so the app's bars don't cover anything.
- The poster's QR code opens https://fonzkart.in/?utm_source=poster&utm_medium=print, so visits from print show up as "poster" in the website's analytics. It was checked by decoding the rendered PNG. Print it at least 2.5 cm wide.

## Suggested text to go with them

- **Instagram/Facebook primary text:** Old phone lying in a drawer? Get its price in a minute on fonzkart.in. We pick it up free from your door and pay you on the spot by UPI or bank. Now buying in Bengaluru.
- **Google headlines (30 characters max):** Sell Your Old Phone · Instant Price, Free Pickup · Paid On The Spot · What's Your Phone Worth? · We Buy Laptops & Phones
- **Google long headline:** Sell your old phone from your sofa: instant price, free doorstep pickup, paid on the spot
- **Google descriptions (90 characters max):** Get your phone's price online in a minute. Free pickup in Bengaluru, paid by UPI or bank. · Phones, laptops, watches, consoles and more. Certified data wipe on every device.
- **Call to action:** Get quote / Learn more

## Editing

Each ad is an HTML page in `src/`. They share `base.css` (the theme colours) and `display.css`, the Geist font (the website's), the brand logos, and `icons.js`. After changing a page, run `./render.sh [name]` (Git Bash). It screenshots the page at its exact size with headless Edge, into `out/`; with no name it renders every ad, the poster PDF and the overview. Then run `package.ps1` (PowerShell) to remake the JPGs and the zip. The QR code is `src/qr_fonzkart.svg` (made with the `qrcode` npm package; change it only with a new URL and re-check it scans).
