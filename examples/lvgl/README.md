# LVGL example

A working `Doxyfile` for [LVGL](https://github.com/lvgl/lvgl) preconfigured for the doxymark pipeline.

## What this Doxyfile changes vs upstream

Three sets of edits on top of the stock LVGL `docs/Doxyfile`:

1. **`EXTRACT_ALL = YES`** — emit XML for every symbol, not just those with explicit doc comments.
2. **`GENERATE_XML = YES`** — turn on the XML output directory that doxymark consumes.
3. **`PREDEFINED` expansion** — treat every optional LVGL feature macro (`LV_USE_*`) as enabled so conditional declarations behind `#if LV_USE_LABEL` etc. are parsed and documented instead of being preprocessed out.

Everything else matches upstream.

## How to use

Clone LVGL anywhere, drop this Doxyfile into its `docs/` directory (or point `INPUT` at your own LVGL source tree), and run Doxygen:

```bash
git clone https://github.com/lvgl/lvgl.git
cp examples/lvgl/Doxyfile lvgl/docs/Doxyfile
cd lvgl/docs
doxygen Doxyfile
```

This produces XML at `lvgl/docs/doxygen/xml/`. Then run doxymark against it:

```bash
cd /path/to/doxymark-mdx
npx tsx src/cli.ts \
  --input /path/to/lvgl/docs/doxygen/xml \
  --output /path/to/your/docs/api \
  --index /path/to/your/docs/api-index.json \
  --preset fumadocs \
  --auto-group \
  --source-url https://github.com/lvgl/lvgl/blob/master/src
```

The result is ~736 MDX files covering LVGL's public API plus an `api-index.json` (~8700 symbols) for client-side search, ready to drop into a Fumadocs site.
