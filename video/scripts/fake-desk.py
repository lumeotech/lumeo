# A desk seen by a webcam, as a .y4m for Chrome's fake camera: oak top in window light, a mug, a notebook, a pencil,
# with a slow handheld drift and sensor noise. Usage: desk.py out.y4m [seconds]
import sys, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H, FPS = 1280, 720, 30
secs = float(sys.argv[2]) if len(sys.argv) > 2 else 8
BW, BH = 1600, 900  # drawn bigger so the drift never shows an edge
rng = np.random.default_rng(7)

y, x = np.mgrid[0:BH, 0:BW].astype(np.float32)
# oak: long grain along x with ring wobble
g = np.sin((y * 0.045 + 3.0 * np.sin(x * 0.0021 + y * 0.004) + 1.6 * np.sin(x * 0.0007)) * 2.2)
fine = rng.normal(0, 1, (BH // 3 + 1, BW // 3 + 1)).astype(np.float32)
fine = np.array(Image.fromarray(fine).resize((BW, BH), Image.BILINEAR))[:BH, :BW]
fine = np.array(Image.fromarray(fine).filter(ImageFilter.GaussianBlur(0)))
grain = 0.55 + 0.12 * g + 0.05 * fine
base = np.stack([196 * grain + 40, 150 * grain + 26, 104 * grain + 16], -1)
# planks
for py in (300, 610):
    base[py - 2:py + 2] *= 0.55
# window light from the upper left, falling off to the lower right, a warm wall behind at the top
light = 0.55 + 0.6 * np.exp(-(((x - 300) / 900) ** 2 + ((y - 120) / 700) ** 2))
img = base * light[..., None]
wall = y < 170
img[wall] = np.stack([np.full_like(x, 214), np.full_like(x, 206), np.full_like(x, 194)], -1)[wall] * (0.75 + 0.3 * np.exp(-((x[wall] - 400) / 700) ** 2))[..., None]
edge = (y >= 170) & (y < 182)
img[edge] *= 0.45
im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))

def shadow(draw_fn, blur, offset, strength):
    m = Image.new("L", (BW, BH), 0)
    draw_fn(ImageDraw.Draw(m))
    m = m.filter(ImageFilter.GaussianBlur(blur))
    a = np.array(m, np.float32) / 255 * strength
    a = np.roll(np.roll(a, offset[1], 0), offset[0], 1)
    arr = np.array(im, np.float32) * (1 - a[..., None])
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))

# notebook (lower right), shadow then body
nb = [(1040, 520), (1460, 470), (1500, 800), (1080, 850)]
im = shadow(lambda d: d.polygon(nb, 255), 22, (26, 30), 0.55)
d = ImageDraw.Draw(im)
d.polygon(nb, (38, 52, 66))
d.polygon([(1048, 528), (1452, 478), (1460, 500), (1056, 550)], (54, 70, 86))
d.line([(1092, 512), (1132, 842)], (24, 32, 42), 4)
# elastic band
d.line([(1400, 478), (1440, 808)], (20, 20, 22), 6)
# pencil
im = shadow(lambda dd: dd.line([(880, 760), (1010, 600)], 255, 16), 8, (14, 16), 0.5)
d = ImageDraw.Draw(im)
d.line([(880, 760), (1010, 600)], (226, 176, 52), 13)
d.line([(1010, 600), (1022, 585)], (232, 206, 170), 12)
d.line([(1022, 585), (1027, 579)], (40, 40, 40), 6)
# mug (left), shadow, body with shading, rim, coffee
cx, cy, r = 330, 520, 120
im = shadow(lambda dd: dd.ellipse([cx - r + 30, cy - r * 0.55 + 40, cx + r + 70, cy + r * 0.55 + 70], 255), 30, (0, 0), 0.6)
mug = np.array(im, np.float32)
yy, xx = np.mgrid[0:BH, 0:BW].astype(np.float32)
body = ((xx - cx) / r) ** 2 + ((yy - cy) / (r * 0.6)) ** 2 < 1.0
side = (np.abs(xx - cx) < r) & (yy > cy) & (yy < cy + 120)
cyl = (side | body) & (((xx - cx) / r) ** 2 + ((yy - (cy + 120)) / (r * 0.6)) ** 2 < 1.0) | side & (yy < cy + 120)
shade = 0.55 + 0.45 * np.clip(1 - ((xx - (cx - r * 0.35)) / (r * 1.3)) ** 2, 0, 1)
mugcol = np.stack([236 * shade, 233 * shade, 226 * shade], -1)
mask = cyl | body
mug[mask] = mugcol[mask]
rim = ((xx - cx) / r) ** 2 + ((yy - cy) / (r * 0.6)) ** 2 < 1.0
inner = ((xx - cx) / (r * 0.86)) ** 2 + ((yy - cy) / (r * 0.6 * 0.86)) ** 2 < 1.0
mug[rim & ~inner] = np.array([248, 246, 240])
mug[inner] = np.array([58, 36, 24]) * (0.8 + 0.3 * np.clip((xx[inner] - cx) / r, -1, 1))[..., None]
im = Image.fromarray(np.clip(mug, 0, 255).astype(np.uint8))
d = ImageDraw.Draw(im)
d.arc([cx + r - 30, cy + 10, cx + r + 60, cy + 100], -80, 80, (226, 222, 214), 16)
# leaf shadows from a plant out of frame (crisp-ish, no blobs)
lm = Image.new("L", (BW, BH), 0)
ld = ImageDraw.Draw(lm)
for k in range(7):
    a = -0.6 + k * 0.22
    ld.polygon([(80 + k * 20, 182), (80 + k * 20 + 380 * math.cos(a) - 30, 182 + 380 * math.sin(a + 1.2)), (80 + k * 20 + 360 * math.cos(a) + 25, 182 + 360 * math.sin(a + 1.2) + 10)], 255)
lm = lm.filter(ImageFilter.GaussianBlur(9))
arr = np.array(im, np.float32) * (1 - 0.22 * np.array(lm, np.float32)[..., None] / 255)
scene = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))
scene.save(sys.argv[1].replace(".y4m", "-still.png"))

n = int(secs * FPS)
with open(sys.argv[1], "wb") as f:
    f.write(f"YUV4MPEG2 W{W} H{H} F{FPS}:1 Ip A1:1 C420jpeg\n".encode())
    for i in range(n):
        t = i / FPS
        # loop-friendly handheld drift
        ph = 2 * math.pi * t / secs
        dx = 22 * math.sin(ph) + 6 * math.sin(3 * ph)
        dy = 12 * math.sin(2 * ph + 0.7)
        rot = 0.6 * math.sin(ph + 1.1)
        fr = scene.rotate(rot, resample=Image.BILINEAR, center=(BW / 2, BH / 2))
        l, t0 = (BW - W * 1.15) / 2 + dx, (BH - H * 1.15) / 2 + dy
        fr = fr.crop((round(l), round(t0), round(l + W * 1.15), round(t0 + H * 1.15))).resize((W, H), Image.BILINEAR)
        a = np.array(fr, np.float32) + rng.normal(0, 2.2, (H, W, 1)).astype(np.float32)
        fr = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).convert("YCbCr")
        Y, Cb, Cr = fr.split()
        f.write(b"FRAME\n")
        f.write(Y.tobytes())
        f.write(Cb.resize((W // 2, H // 2), Image.BILINEAR).tobytes())
        f.write(Cr.resize((W // 2, H // 2), Image.BILINEAR).tobytes())
print("frames", n)
