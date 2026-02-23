# Table Content Limitations (Bullet Lists & Code Blocks)

## Issue

Some Doxygen descriptions contain bullet lists or code examples inside parameter/enum descriptions. When rendered into markdown table cells, these break standard markdown table formatting because markdown tables don't support block-level elements (lists, code blocks) inside cells.

## Examples

- `lv_display_set_color_format` has a bullet list of valid color formats inside a parameter description
- `lv_label_set_text_fmt` has a code example inside a parameter description

## Why This Is a Template/Preset Concern, Not a Parser Bug

MDX (used by Fumadocs, Docusaurus, etc.) supports richer table cell content than plain markdown. The `.mdx` output format can render bullet lists and code blocks inside table cells correctly.

This means:
- The **parser** should preserve the full structured content (lists, code blocks) in descriptions
- The **template/preset** is responsible for choosing the right output format:
  - Plain `.md` templates may need to flatten lists to inline text or move code blocks outside the table
  - `.mdx` templates can use JSX table components that support block content in cells

## Action

- Do NOT strip or flatten rich content in the parser or core renderer
- Handle this in preset-specific templates when building the markdown preset
- The fumadocs MDX preset should pass through rich content as-is
