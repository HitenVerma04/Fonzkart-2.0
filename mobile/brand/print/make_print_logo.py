# Redraws the Fonzkart stacked logo as clean vector art for large prints (A1): the cart over "Fonzkart" lettered
# as in the website header. Run from mobile/brand: python print/make_print_logo.py (writes out/).
# Coordinates are in the pixel space of mobile/brand/fonzkart_lockup_stacked.png (1408 x 1001).
# Letters, devices and wheels are exact geometry measured from that file; the free-form curves
# (cart frame, lime stripe, F leaves) are taken from the image's edges at sub-pixel precision and
# drawn as smooth Bezier curves, so nothing is jagged at any size.
import cv2, numpy as np
from PIL import Image

SRC = np.array(Image.open("fonzkart_lockup_stacked.png").convert("RGBA")).astype(np.float32)
UP = 8

def contour_paths(strength, smooth=2.5, step=5.0):
    """strength: float array 0..1 (1 = inside). Returns an SVG path 'd' (source px) for the 0.5 iso-edge."""
    h, w = strength.shape
    big = cv2.resize(strength, (w * UP, h * UP), interpolation=cv2.INTER_CUBIC)
    m = (big > 0.5).astype(np.uint8)
    cs, _ = cv2.findContours(m, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    d = []
    for c in cs:
        if cv2.contourArea(c) < 40 * UP * UP:
            continue
        p = c[:, 0, :].astype(np.float64)
        # circular gaussian smoothing to remove the pixel grid
        k = int(smooth * 3) * 2 + 1
        g = cv2.getGaussianKernel(k, smooth)[:, 0]
        pad = np.concatenate([p[-k:], p, p[:k]])
        sm = np.stack([np.convolve(pad[:, i], g, mode="same")[k:-k] for i in range(2)], 1)
        # resample evenly along the outline
        seg = np.linalg.norm(np.diff(np.vstack([sm, sm[:1]]), axis=0), axis=1)
        L = np.concatenate([[0], np.cumsum(seg)])
        n = max(8, int(L[-1] / step))
        t = np.linspace(0, L[-1], n, endpoint=False)
        loop = np.vstack([sm, sm[:1]])
        pts = np.stack([np.interp(t, L, loop[:, i]) for i in range(2)], 1) / UP + 0.5 / UP
        # Catmull-Rom -> cubic Bezier
        s = f"M{pts[0][0]:.2f},{pts[0][1]:.2f}"
        N = len(pts)
        for i in range(N):
            p0, p1, p2, p3 = pts[i - 1], pts[i], pts[(i + 1) % N], pts[(i + 2) % N]
            c1 = p1 + (p2 - p0) / 6
            c2 = p2 - (p3 - p1) / 6
            s += f"C{c1[0]:.2f},{c1[1]:.2f} {c2[0]:.2f},{c2[1]:.2f} {p2[0]:.2f},{p2[1]:.2f}"
        d.append(s + "Z")
    return "".join(d)

def rr(x0, y0, x1, y1, r, fill, extra=""):
    return f'<rect x="{x0}" y="{y0}" width="{x1 - x0:.2f}" height="{y1 - y0:.2f}" rx="{r}" fill="{fill}"{extra}/>'

alpha = SRC[:, :, 3] / 255.0
R = SRC[:, :, 0]

# ---- Cart frame: one stroked centreline (straight runs joined by true arcs), measured by fitting
# lines and circles to the brand file's edges. Frame 29.8 wide; the lime stripe 18.7 wide on the same centreline.
def unit(v): v = np.asarray(v, float); return v / np.linalg.norm(v)
HANDLE_Y, BOTTOM_Y = 23.94, 432.44
ARM_P, ARM_D = np.array([478.6, 205.0]), unit([0.16135, 0.98690])        # left arm, pointing down
RARM_P, RARM_D = np.array([1008.6, 320.0]), unit([0.35635, -0.93435])    # right arm, pointing up
END = np.array([1041.49, 233.79])                                         # round end of the right arm
FR = 50.5                                                                 # corner radius on the centreline

def at_y(p, d, y): return p + d * ((y - p[1]) / d[1])
def fillet(p_in, d_in, p_out, d_out, r):
    """Arc of radius r joining line (p_in, d_in) to line (p_out, d_out); returns tangent points and sweep flag."""
    # corner point
    A = np.array([d_in, -d_out]).T
    t = np.linalg.solve(A, p_out - p_in)[0]
    c = p_in + d_in * t
    half = np.arccos(np.clip(np.dot(-d_in, d_out), -1, 1)) / 2
    k = r / np.tan(half)
    t1, t2 = c - d_in * k, c + d_out * k
    sweep = 1 if (d_in[0] * d_out[1] - d_in[1] * d_out[0]) > 0 else 0
    return t1, t2, sweep

top = at_y(ARM_P, ARM_D, HANDLE_Y)                       # handle meets the arm
l1, l2, ls = fillet(ARM_P, ARM_D, np.array([0, BOTTOM_Y]), np.array([1.0, 0]), FR)
r1, r2, rs = fillet(np.array([0, BOTTOM_Y]), np.array([1.0, 0]), RARM_P, RARM_D, FR)
f = lambda p: f"{p[0]:.2f},{p[1]:.2f}"
frame_path = (f"M366.9,{HANDLE_Y}L{f(top)}L{f(l1)}A{FR},{FR} 0 0,{ls} {f(l2)}"
              f"L{f(r1)}A{FR},{FR} 0 0,{rs} {f(r2)}L{f(END)}")
lime_path = f"M561.54,{BOTTOM_Y}L{f(r1)}A{FR},{FR} 0 0,{rs} {f(r2)}L{f(END)}"

# ---- F leaves (white in the phones), from the large F mark
fm = np.array(Image.open("fonzkart_f_mark.png").convert("RGBA")).astype(np.float32)
fa = fm[:, :, 3] / 255.0
ys, xs = np.nonzero(fa > 0.5)
fb = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
f_d = contour_paths(fa, smooth=6.0, step=12.0)

def f_in(x0, y0, x1, y1):
    s = min((x1 - x0) / (fb[2] - fb[0]), (y1 - y0) / (fb[3] - fb[1]))
    ox = x0 + ((x1 - x0) - (fb[2] - fb[0]) * s) / 2 - fb[0] * s
    oy = y0 + ((y1 - y0) - (fb[3] - fb[1]) * s) / 2 - fb[1] * s
    return f'<path transform="matrix({s:.6f} 0 0 {s:.6f} {ox:.3f} {oy:.3f})" fill="#ffffff" d="{f_d}"/>'

def phone(x0, y0, x1, y1, ring, rim, r, fbox):
    return (rr(x0, y0, x1, y1, r, "#27272a")
            + rr(x0 + ring, y0 + ring, x1 - ring, y1 - ring, r - ring * 0.7, "#0b0b0c")
            + rr(x0 + ring + rim, y0 + ring + rim, x1 - ring - rim, y1 - ring - rim, r - ring * 0.7 - rim, "#159c4f")
            + f_in(*fbox))

def wheel(cx, cy):
    return (f'<path fill="#16a34a" fill-rule="evenodd" d="M{cx - 50.6},{cy}a50.6,50.6 0 1,0 101.2,0a50.6,50.6 0 1,0 -101.2,0Z'
            f'M{cx - 24.5},{cy}a24.5,24.5 0 1,0 49,0a24.5,24.5 0 1,0 -49,0Z"/>'
            f'<circle cx="{cx}" cy="{cy}" r="11.2" fill="#4ade80"/>')

cart = []
# Basket fill (light green, as in the brand file), under everything else
cart.append('<path fill="#20c55a" fill-opacity="0.12" d="M478,270.5 H1012 L962,410 Q955,426 930,426 H560 Q522,426 516,392 Z"/>')
# Laptop
cart += [rr(541, 213, 701, 313.5, 8, "#475569"), rr(545, 217, 697, 313.5, 5, "#0f172a"),
         rr(552.5, 224, 691.5, 309, 3, "#6366f1"),
         rr(566.5, 239.5, 631, 247.5, 4, "#a1a3f7"), rr(566.5, 258, 659, 266, 4, "#9294f5"), rr(566.5, 276.5, 641, 284.5, 4, "#8a8cf5"),
         rr(527.5, 312, 715.5, 337.5, 7, "#64748b"), rr(530.5, 315, 712.5, 334.5, 5, "#cbd5e1"), rr(599, 323, 646, 331, 4, "#94a3b8")]
# Camera
cart += [rr(566.5, 95.5, 622.5, 118, 4, "#64748b"),
         rr(522.5, 112, 666, 207.5, 12, "#475569"), rr(526.5, 116, 662, 203.5, 9, "#0f172a"),
         '<circle cx="593.5" cy="160.5" r="35" fill="#38bdf8"/><circle cx="593.5" cy="160.5" r="28" fill="#0f172a"/>',
         '<circle cx="593.5" cy="160.5" r="21" fill="#0ea5e9"/><circle cx="589" cy="150" r="6.5" fill="#7dd3fc"/>',
         '<circle cx="646" cy="132" r="6.5" fill="#ef4444"/>']
# Tablet
cart += ['<defs><clipPath id="tabclip"><rect x="733.5" y="215.5" width="195.5" height="102.5" rx="3"/></clipPath></defs>',
         rr(722.5, 204, 939.5, 328.5, 9, "#475569"), rr(726.5, 208, 935.5, 324.5, 6, "#0f172a"),
         rr(733.5, 215.5, 929, 318, 3, "#0284c7"),
         '<path clip-path="url(#tabclip)" fill="#1b90cd" d="M733.5,215.5 H929 V263.5 L733.5,297 Z"/>',
         rr(778, 225, 795, 257.5, 4, "#ef4444"), rr(808.5, 225, 855, 257.5, 5, "#f6a823"),
         rr(869, 225, 915.5, 258, 5, "#6366f1"), rr(872.5, 228.5, 912, 254.5, 3, "#1b90cd"),
         rr(733.5, 272, 915, 284.5, 6, "#ffffff", ' fill-opacity="0.25"')]
# Watch
cart += [rr(874, 85.5, 920, 122, 2, "#64748b"), rr(874, 214, 920, 253, 2, "#64748b"),
         rr(849, 117, 945, 223, 18, "#475569"), rr(853, 121, 941, 219, 14, "#0f172a"),
         rr(869, 142, 925, 155.5, 5, "#38bdf8"),
         '<circle cx="896.5" cy="178" r="15.5" fill="none" stroke="#f97316" stroke-width="5.5"/>']
# Phone with the F
cart.append(phone(679, 82, 789, 289.5, 4.5, 4.5, 18, (707.5, 144, 761, 228.5)))
# Frame on top, then the lime stripe, then the wheels
cart.append(f'<path fill="none" stroke="#16a34a" stroke-width="29.8" stroke-linecap="round" stroke-linejoin="round" d="{frame_path}"/>')
cart.append(f'<path fill="none" stroke="#a3e635" stroke-width="18.7" stroke-linecap="round" stroke-linejoin="round" d="{lime_path}"/>')
cart += [wheel(591.5, 526.25), wheel(914, 526.25)]

# ---- Wordmark: "Fonzkart" as the website header writes it (Geist, weight 900, letter-spacing -0.035em), "Fonz" in
# ink and "kart" in the website's green. No F-phone and no rupee. Outlines from print/wordmark_from_geist.py.
import json
WM = json.load(open("print/wordmark_geist.json"))
INK, GREEN = "#111827", "#16a34a"  # app/globals.css: .fz-fonz and --primary
word_l, word_r = 114, 1294         # about 1.7 times the cart's width, centred where the old wordmark was
CAP_TOP = 664                      # about 0.45 of a capital's height below the wheels
s = (word_r - word_l) / (WM["right"] - WM["left"])
tx, ty = word_l - WM["left"] * s, CAP_TOP - WM["top"] * s
word = [f'<g transform="matrix({s:.6f} 0 0 {s:.6f} {tx:.3f} {ty:.3f})">'
        f'<path fill="{INK}" d="{WM["fonz"]}"/><path fill="{GREEN}" d="{WM["kart"]}"/></g>']
word_bottom = ty + WM["bottom"] * s

# ---- Layout: the cart body (midpoint between the wheels) on the wordmark's centre line
word_c = (word_l + word_r) / 2
cart_body_c = (591.5 + 914) / 2
dx = word_c - cart_body_c
cart_l, cart_r = 352 + dx, 1055 + dx
margin = 60
L = min(word_l, cart_l) - margin
Rr = max(word_r, cart_r) + margin
T, B = 9 - margin, word_bottom + margin
W, H = Rr - L, B - T

def svg(width_attr, height_attr, bg=None):
    body = (f'<g transform="translate({-L:.2f},{-T:.2f})">'
            f'<g transform="translate({dx:.2f},0)">{"".join(cart)}</g>'
            f'{"".join(word)}</g>')
    back = f'<rect width="{W:.2f}" height="{H:.2f}" fill="{bg}"/>' if bg else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W:.2f} {H:.2f}" width="{width_attr}" height="{height_attr}">'
            f'<title>Fonzkart</title>{back}{body}</svg>')

# Physical size: 594 mm wide (the short side of A1), height in proportion
mm_w = 594.0
mm_h = mm_w * H / W
open("out/fonzkart_logo_A1.svg", "w").write(svg(f"{mm_w}mm", f"{mm_h:.1f}mm"))
open("out/fonzkart_logo_A1_white.svg", "w").write(svg(f"{mm_w}mm", f"{mm_h:.1f}mm", "#ffffff"))
print("viewBox", round(W, 1), round(H, 1), "size mm", mm_w, round(mm_h, 1), "cart shift", round(dx, 1))
print("centres: wordmark", word_c, "cart body", cart_body_c + dx)

# Side-by-side check against the brand file (same coordinates, no shift)
cmp_svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1408 1001" width="1408" height="1001">'
           f'<rect width="1408" height="1001" fill="#fff"/>{"".join(cart)}{"".join(word)}</svg>')
open("out/compare.svg", "w").write(cmp_svg)

# The cart on its own, for the website (public/brand/fonzkart_cart.svg): same drawing, tight box.
cart_svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="351 8 706 570" width="706" height="570">'
            f'<title>Fonzkart</title>{"".join(cart)}</svg>')
open("out/fonzkart_cart.svg", "w").write(cart_svg)

# The empty cart (frame, basket and wheels, no devices), for the website's launch animation
# (public/brand/fonzkart_cart_empty.svg): the service icons jump into it there.
empty = [cart[0]] + cart[-4:]
open("out/fonzkart_cart_empty.svg", "w").write(
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="351 8 706 570" width="706" height="570"><title>Fonzkart</title>{"".join(empty)}</svg>')

# EPS for printers. PostScript has no transparency, so this copy uses the solid colours the see-through parts
# make on white: the basket's light green, and the tablet's highlight bar over the two blues of its screen.
flat = svg(f"{mm_w}mm", f"{mm_h:.1f}mm", "#ffffff")
flat = flat.replace('<path fill="#20c55a" fill-opacity="0.12"', '<path fill="#e4f8eb"')
bar = '<rect x="733.5" y="272" width="181.50" height="12.50" rx="6" fill="#ffffff" fill-opacity="0.25"/>'
assert bar in flat
flat = flat.replace(bar, '<clipPath id="tabup"><path d="M733.5,215.5 H929 V263.5 L733.5,297 Z"/></clipPath>'
                         '<rect x="733.5" y="272" width="181.50" height="12.50" rx="6" fill="#41a3d5"/>'
                         '<rect x="733.5" y="272" width="181.50" height="12.50" rx="6" fill="#54acda" clip-path="url(#tabup)"/>')
assert "opacity" not in flat
import cairosvg
cairosvg.svg2eps(bytestring=flat.encode(), write_to="out/fonzkart_logo_A1.eps")

# PDF, and 300 dpi pictures: see-through PNG, PNG and JPG on white.
cairosvg.svg2pdf(bytestring=svg(f"{mm_w}mm", f"{mm_h:.1f}mm").encode(), write_to="out/fonzkart_logo_A1.pdf")
px = round(mm_w / 25.4 * 300)
for name, bg in (("fonzkart_logo_A1_300dpi.png", None), ("fonzkart_logo_A1_300dpi_white.png", "#ffffff")):
    cairosvg.svg2png(bytestring=svg(W, H, bg).encode(), output_width=px, write_to="out/" + name)
    Image.open("out/" + name).save("out/" + name, dpi=(300, 300), optimize=True)
Image.open("out/fonzkart_logo_A1_300dpi_white.png").convert("RGB").save("out/fonzkart_logo_A1_300dpi.jpg", quality=93, dpi=(300, 300))
