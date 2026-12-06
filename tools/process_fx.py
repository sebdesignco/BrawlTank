"""Explosions-Sprite-Sheets (Magnific, schwarzer Grund) -> WebP mit Alpha.
Aufruf: python3 tools/process_fx.py <boom.png> <nuke.png> <Game/assets>"""
import sys
import numpy as np
from PIL import Image, ImageFilter

def cut(src, cols, rows, cw, ch, out, glow, feather):
    im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32)
    H, W, _ = im.shape
    sheet = Image.new('RGBA', (cols * cw, rows * ch))
    for r in range(rows):
        for c in range(cols):
            y0, y1, x0, x1 = round(r * H / rows), round((r + 1) * H / rows), round(c * W / cols), round((c + 1) * W / cols)
            cell = im[y0:y1, x0:x1]
            mx = cell.max(axis=2)
            g = glow[r * cols + c] if r * cols + c < len(glow) else 0                    # frühe Bilder: Lichtschein statt Rauch
            sat = np.clip((mx - cell.min(axis=2)) / np.maximum(mx, 1) * 2.2, 0, 1) * g
            soft = np.asarray(Image.fromarray(mx.astype(np.uint8)).filter(ImageFilter.GaussianBlur(5))).astype(np.float32)
            a_smoke = np.clip((np.maximum(soft, mx) - 9) / 26, 0, 1)                    # Rauch: dunkel, aber deckend
            a_glow = np.clip(mx / 255, 0, 1) ** .8                                       # Glut: hell, je nach Leuchtkraft transparent
            a = a_smoke + (a_glow - a_smoke) * sat
            lit = cell / np.maximum(mx, 1)[..., None] * 255
            rgb = np.clip(cell + (lit - cell) * sat[..., None], 0, 255)
            h, w = a.shape                                                # Zellränder weich ausblenden
            fx = np.clip(np.minimum(np.arange(w), w - 1 - np.arange(w)) / (w * feather), 0, 1)
            fy = np.clip(np.minimum(np.arange(h), h - 1 - np.arange(h)) / (h * feather), 0, 1)
            a = a * fx[None, :] * fy[:, None]
            rgba = np.dstack([rgb, a * 255]).astype(np.uint8)
            sheet.paste(Image.fromarray(rgba, 'RGBA').resize((cw, ch), Image.LANCZOS), (c * cw, r * ch))
    sheet.save(out, 'WEBP', quality=86, method=6)
    print(out, sheet.size)

boom, nuke, dst = sys.argv[1:4]
cut(boom, 4, 4, 256, 256, dst + '/fx_boom.webp', [1, 1, 1, 1, 1, .45], .2)
cut(nuke, 4, 2, 344, 384, dst + '/fx_nuke.webp', [1, .5], .05)
