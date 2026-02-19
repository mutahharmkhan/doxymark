# RST / Sphinx — Base Knowledge

## What They Are

**reStructuredText (RST)** is a plaintext markup language used primarily in the Python ecosystem. It is more powerful and structured than Markdown but also more verbose.

**Sphinx** is a documentation generator built on top of RST. It takes RST source files and produces HTML, PDF, ePub, and other formats. Sphinx adds a layer of features on top of plain RST: cross-referencing, domain-specific roles (for C/C++/Python APIs), extension plugins (like Breathe for Doxygen integration), and a table-of-contents tree system.

In this project, Sphinx + RST is the **old system** being replaced. We are converting ~400 RST guide pages to MDX and replacing the Breathe/Doxygen pipeline with our own `doxygen-to-mdx` tool.

## Context7 Library IDs

Sphinx itself is not directly on Context7 as a standalone library. Related resources:
- `/websites/pydata-sphinx-theme_readthedocs_io_en_v0_16_1` (PyData Sphinx Theme, 1217 snippets)
- `/svenevs/exhale` (Exhale — Breathe + Doxygen wrapper, 236 snippets)

---

## RST Basics

### Headings (by underline/overline characters)

```rst
Page Title
==========

Section
-------

Subsection
^^^^^^^^^^

Sub-subsection
""""""""""""""
```

There is no fixed hierarchy — Sphinx infers heading levels from the order they first appear. Common conventions use `=`, `-`, `^`, `"`, `~`.

### Inline Markup

```rst
*italic*                          -> <em>
**bold**                          -> <strong>
``inline code``                   -> <code>
:ref:`label_name`                 -> cross-reference (Sphinx resolves to URL)
:cpp:func:`lv_obj_create`         -> C++ domain cross-reference
:doc:`path/to/page`               -> link to another document
`Link text <https://example.com>`_ -> external hyperlink
```

### Lists

```rst
- Bullet item 1
- Bullet item 2
  - Nested item

1. Numbered item 1
2. Numbered item 2
```

### Code Blocks

```rst
.. code-block:: c

    lv_obj_t *obj = lv_obj_create(parent);
    lv_obj_set_size(obj, 100, 50);
```

### Images

```rst
.. image:: /path/to/image.png
   :alt: Alt text
   :width: 300px
```

---

## Sphinx Directives (the `..` elements)

Directives are RST's extension mechanism — block-level constructs introduced with `.. name::`. Sphinx adds many of its own. These are the key ones relevant to this project:

### Content Organization

| Directive | Purpose | MDX Equivalent |
|-----------|---------|---------------|
| `.. toctree::` | Defines page hierarchy / sidebar navigation | `meta.json` files in Fumadocs |
| `.. include:: /path/to/file.rst` | Inline another RST file's content | Inline content or Fumadocs `<include>` |
| `.. contents::` | Auto-generated table of contents | Fumadocs TOC (built-in) |

```rst
.. toctree::
   :maxdepth: 2
   :caption: Widgets

   button
   slider
   checkbox
```

### Admonitions

```rst
.. note::
    This is a note.

.. warning::
    Be careful about this.

.. tip::
    A helpful tip.

.. admonition:: Custom Title
    Custom admonition with arbitrary title.

.. danger::
    Critical danger warning.

.. important::
    Important information.
```

**MDX equivalents** (GitHub-flavored callout syntax that Fumadocs supports):
```mdx
> [!note]
> This is a note.

> [!warning]
> Be careful about this.

> [!tip] Custom Title
> Custom admonition with arbitrary title.
```

### Cross-Reference Directives & Labels

```rst
.. _my_label:

Section Title
=============

Some content here. Link back to this section with :ref:`my_label`.
```

The `.. _label:` directive creates a named anchor. `:ref:`label`` resolves to a link at build time. This is one of Sphinx's most powerful features — and one of the hardest to replicate in MDX.

---

## Sphinx Roles (the `:name:` inline elements)

Roles are inline interpreted text — Sphinx's mechanism for semantic markup:

### General Roles

| Role | Purpose | Example |
|------|---------|---------|
| `:ref:`label`` | Cross-reference to a label | `:ref:`getting_started`` |
| `:doc:`path`` | Link to another document | `:doc:`widgets/button`` |
| `:term:`glossary_term`` | Link to a glossary entry | `:term:`widget`` |
| `:abbr:`text (explanation)`` | Abbreviation with tooltip | `:abbr:`LVGL (Light and Versatile Graphics Library)`` |
| `:command:`cmd`` | OS command | `:command:`make`` |
| `:file:`path`` | File path | `:file:`src/main.c`` |

### C/C++ Domain Roles (critical for this project)

Sphinx has a "C domain" and "C++ domain" — specialized roles for referencing C/C++ symbols. The Breathe plugin populates these from Doxygen output.

| Role | What it references | Example |
|------|-------------------|---------|
| `:cpp:func:`name`` | Function | `:cpp:func:`lv_obj_create`` |
| `:cpp:enumerator:`name`` | Enum value | `:cpp:enumerator:`LV_OBJ_FLAG_HIDDEN`` |
| `:cpp:type:`name`` | Type (struct, typedef) | `:cpp:type:`lv_obj_t`` |
| `:cpp:member:`name`` | Struct member | `:cpp:member:`lv_obj_t::parent`` |
| `:cpp:macro:`name`` | Preprocessor macro | `:cpp:macro:`LV_COLOR_DEPTH`` |
| `:c:func:`name`` | C function (C domain) | `:c:func:`lv_obj_create`` |
| `:c:type:`name`` | C type (C domain) | `:c:type:`lv_obj_t`` |

**In our migration:** All of these roles are replaced by `<ApiLink name="SYMBOL_NAME" />` which resolves against `api-index.json` at render time.

---

## Breathe Plugin (Sphinx + Doxygen Bridge)

Breathe is a Sphinx extension that reads Doxygen XML output and generates RST on-the-fly during the Sphinx build. It provides directives like:

```rst
.. doxygenfile:: lv_obj.h
   :project: lvgl

.. doxygenfunction:: lv_obj_create

.. doxygenstruct:: lv_obj_t
   :members:

.. doxygenenum:: lv_obj_flag_t
```

**In our migration:** Breathe is eliminated entirely. Our `doxygen-to-mdx` tool reads the same Doxygen XML that Breathe reads, but outputs MDX files directly instead of going through Sphinx.

---

## Custom LVGL Directives

The LVGL docs define a custom Sphinx extension for embedding WASM examples:

```rst
.. lv_example:: widgets/button/lv_example_btn_1
   :language: c
```

This generates an `<iframe>` pointing to a compiled WebAssembly binary. In MDX, this becomes:

```mdx
<LvglExample name="lv_example_btn_1" />
```

---

## What Makes Migration Hard

1. **`:ref:` labels** — Sphinx resolves labels to URLs at build time. We must build a static label-to-URL map from RST sources and do regex replacement.

2. **`:cpp:*:` roles** — Sphinx + Breathe resolve C symbols to URLs at build time via Doxygen's index. We must build `api-index.json` (from our Doxygen XML parser) and use `<ApiLink>`.

3. **`.. include::`** — Sphinx inlines file content at build time. We must either inline during conversion or use Fumadocs equivalents.

4. **`.. toctree::`** — Drives sidebar navigation. Must be converted to Fumadocs `meta.json` files.

5. **Admonitions** — Straightforward regex conversion to callout syntax.

---

## Links for Further Research

- [Sphinx Official Documentation](https://www.sphinx-doc.org/en/master/)
- [reStructuredText Primer](https://www.sphinx-doc.org/en/master/usage/restructuredtext/basics.html)
- [Sphinx Directives Reference](https://www.sphinx-doc.org/en/master/usage/restructuredtext/directives.html)
- [Sphinx Roles Reference](https://www.sphinx-doc.org/en/master/usage/restructuredtext/roles.html)
- [Sphinx C Domain](https://www.sphinx-doc.org/en/master/usage/domains/c.html)
- [Sphinx C++ Domain](https://www.sphinx-doc.org/en/master/usage/domains/cpp.html)
- [Breathe Documentation](https://breathe.readthedocs.io/en/latest/)
- [rst-to-myst Converter](https://github.com/executablebooks/rst-to-myst)
