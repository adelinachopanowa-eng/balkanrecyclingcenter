"""Make WebP copies of the site photos in several widths.

Run from the repository root after adding or changing a photo:
    python3 scripts/webp.py

For every JPEG in src/images (and its subfolders) that is not itself a
resized copy (name ending in -640, -1200 ...), it writes
<name>-<width>.webp files and records them in src/images/webp.json.
build.mjs reads that file and points every <img> at the WebP files
with a srcset. The JPEGs stay for social-share previews.
"""
import json
import os
import re
from PIL import Image

ROOT = os.path.join('src', 'images')
QUALITY = 78
MAX_WIDTH = 1600  # wider copies cost a lot and are rarely shown


def widths_for(w):
    if w <= 900:
        steps = [480]
    else:
        steps = [640, 800, 960, 1280]  # 800 suits most phones (390 px at 2x)
    out = [s for s in steps if s < w - 100]
    out.append(min(w, MAX_WIDTH))
    return out


manifest = {}
for folder, _, files in os.walk(ROOT):
    names = {f for f in files if f.lower().endswith('.jpg')}
    for f in sorted(names):
        stem = f[:-4]
        m = re.match(r'(.+)-\d+$', stem)
        if m and m.group(1) + '.jpg' in names:
            continue  # a resized copy of another photo
        src = os.path.join(folder, f)
        im = Image.open(src).convert('RGB')
        w, h = im.size
        key = os.path.relpath(os.path.join(folder, stem), ROOT).replace(os.sep, '/')
        entries = []
        for tw in widths_for(w):
            th = round(h * tw / w)
            out = os.path.join(folder, f'{stem}-{tw}.webp')
            img = im if tw == w else im.resize((tw, th), Image.LANCZOS)
            img.save(out, 'WEBP', quality=QUALITY, method=6)
            entries.append([tw, '/images/' + key + f'-{tw}.webp'])
        manifest[key] = {'width': w, 'height': h, 'files': entries}

with open(os.path.join(ROOT, 'webp.json'), 'w') as fh:
    json.dump(manifest, fh, indent=1, sort_keys=True)
print(len(manifest), 'photos')
