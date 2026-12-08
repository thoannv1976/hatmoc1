"""Optimize generated product photos while preserving existing catalogue image URLs.

Usage: python scripts/prepare-product-images.py /absolute/path/to/manifest.json
Manifest: {"product-id": "/absolute/path/to/generated-photo.png", ...}.
"""
import base64
import io
import json
import sys
from pathlib import Path
from xml.sax.saxutils import escape

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
catalogue = json.loads((ROOT / 'scripts/seed-data.json').read_text(encoding='utf-8'))
products = {p['id']: p for p in catalogue['products']}
manifest = json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))
if not manifest or not set(manifest).issubset(products):
    raise ValueError('Manifest must reference known catalogue products only')

for product_id, source in manifest.items():
    with Image.open(source) as raw:
        photo = ImageOps.exif_transpose(raw).convert('RGB')
        if min(photo.size) < 500:
            raise ValueError(f'Image too small: {product_id}')
        # Keep the complete composition and the visible Gemini provenance mark.
        photo.thumbnail((960, 960), Image.Resampling.LANCZOS)
        output = io.BytesIO()
        photo.save(output, format='WEBP', quality=86, method=6)
        data = base64.b64encode(output.getvalue()).decode('ascii')
        width, height = photo.size
    title = escape(products[product_id]['name'])
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" '
        f'width="{width}" height="{height}" role="img">\n'
        f'<title>{title} — ảnh minh họa AI</title>\n'
        '<!-- Product illustration generated with Google Gemini; optimized for web. -->\n'
        f'<image width="{width}" height="{height}" href="data:image/webp;base64,{data}"/>\n'
        '</svg>\n'
    )
    destination = ROOT / 'public/img' / f'{product_id}.svg'
    destination.write_text(svg, encoding='utf-8', newline='\n')
    print(f'{product_id}: {width}x{height}, {len(output.getvalue()):,} bytes optimized')
