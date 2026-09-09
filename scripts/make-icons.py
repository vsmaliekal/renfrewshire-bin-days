#!/usr/bin/env python3
"""Render the app icon to PNG at the sizes iOS and Android ask for.

Kept as a script so the icon stays reproducible: edit the geometry here and
re-run `python3 scripts/make-icons.py` rather than hand-editing binaries.
"""
import struct, zlib, os

BG   = (46, 125, 70)     # --green
FG   = (255, 255, 255)
SS   = 3                 # supersample factor, for smooth edges

def rounded_rect(x, y, w, h, r):
    def inside(px, py):
        if not (x <= px < x + w and y <= py < y + h):
            return False
        for cx, cy in ((x+r, y+r), (x+w-r, y+r), (x+r, y+h-r), (x+w-r, y+h-r)):
            if ((px < x+r) == (cx == x+r)) and ((py < y+r) == (cy == y+r)):
                if (px < x+r or px > x+w-r) and (py < y+r or py > y+h-r):
                    return (px-cx)**2 + (py-cy)**2 <= r*r
        return True
    return inside

def render(size):
    n = size * SS
    lid  = rounded_rect(0.21*n, 0.25*n, 0.58*n, 0.085*n, 0.042*n)
    body_top, body_bot = 0.365*n, 0.78*n
    acc = [[0]*size for _ in range(size)]

    for py in range(n):
        for px in range(n):
            hit = lid(px, py)
            if not hit and body_top <= py <= body_bot:
                # Trapezoid: tapers inward toward the base, like a wheelie bin.
                t = (py - body_top) / (body_bot - body_top)
                half = (0.29 - 0.055 * t) * n
                hit = abs(px - n/2) <= half
            if hit:
                acc[py // SS][px // SS] += 1

    rows = bytearray()
    span = SS * SS
    for y in range(size):
        rows.append(0)
        for x in range(size):
            a = acc[y][x] / span
            for c in range(3):
                rows.append(round(BG[c] * (1 - a) + FG[c] * a))
            rows.append(255)
    return bytes(rows)

def chunk(tag, data):
    return (struct.pack('>I', len(data)) + tag + data
            + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF))

def write_png(path, size):
    raw = render(size)
    png = (b'\x89PNG\r\n\x1a\n'
           + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0))
           + chunk(b'IDAT', zlib.compress(raw, 9))
           + chunk(b'IEND', b''))
    with open(path, 'wb') as f:
        f.write(png)
    print(f'{path}  {size}x{size}  {len(png):,} bytes')

if __name__ == '__main__':
    out = os.path.join(os.path.dirname(__file__), '..', 'public')
    for s in (180, 192, 512):
        write_png(os.path.join(out, f'icon-{s}.png'), s)
