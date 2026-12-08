# Product illustrations

The catalogue uses a coordinated set of product illustrations generated with Google
Gemini: coffee, nuts, pepper, cocoa, brewing accessories, gift sets and tea.
The fictional products retain their existing names, prices and availability.

Each image is optimized to fit within 960 by 960 pixels and encoded as WebP inside
its existing SVG asset. Keeping the original asset URLs updates the catalogue,
product details, saved carts and administration views together, without rewriting
database records. The complete composition and visible Gemini provenance mark are
preserved.

All 13 catalogue images are included (12 active products and the hidden tea item).
Nginx asks browsers to revalidate `/img/` assets, so later image updates refresh in
the catalogue, product details, cart and administration views.

To prepare a replacement image, install Pillow and run:

```sh
python scripts/prepare-product-images.py /absolute/path/to/local-manifest.json
```

The local manifest maps known product IDs to source image paths. Keep machine-specific
paths out of version control. Commit the generated files in `public/img` after visual
review. Do not run the original placeholder-image generator over this photo set.

These are AI-generated illustrations for an educational demo, rather than photographs
of inventory offered for commercial sale.
