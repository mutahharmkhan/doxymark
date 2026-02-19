# Doxygen — Base Knowledge

## What It Is

Doxygen is the de facto standard tool for generating documentation from annotated C/C++ (and other language) source code. It parses special `/** */` comment blocks in header files and produces structured output in multiple formats: HTML, LaTeX, Man pages, RTF, **XML**, and DocBook.

In this project, we only care about Doxygen's **XML output** — it becomes the input to our `doxygen-to-mdx` converter tool.

## Context7 Library ID

For deeper queries: `/doxygen/doxygen` (657 code snippets, High reputation)

---

## Comment Syntax

Doxygen recognizes several comment styles in C/C++:

```c
/**
 * Brief description.
 *
 * Detailed description of this function.
 *
 * @param parent  pointer to a parent object
 * @return        pointer to the new object
 * @note          This is a note.
 * @warning       This is a warning.
 * @since         v9.0
 * @deprecated    Use lv_obj_create_v2() instead.
 */
lv_obj_t *lv_obj_create(lv_obj_t *parent);
```

```c
/// Brief description (C++ style single-line)
//! Another brief description style
```

### Key Documentation Commands (Tags)

| Command | Purpose |
|---------|---------|
| `@param name` | Document a function parameter |
| `@return` | Document the return value |
| `@brief` | Explicit brief description |
| `@note` | Add a note block |
| `@warning` | Add a warning block |
| `@since` | Version when this was introduced |
| `@deprecated` | Mark as deprecated with reason |
| `@see` | Cross-reference to another symbol |
| `@defgroup` / `@ingroup` | Group related symbols |
| `@file` | Document a file |
| `@struct` / `@enum` / `@typedef` | Document types |

---

## XML Output Format

When `GENERATE_XML=YES` is set in the Doxyfile, Doxygen produces:

```
xml/
  index.xml           # Master index of all compounds
  index.xsd           # Schema for the index
  compound.xsd        # Schema for compound files
  combine.xslt        # XSLT to merge all into one file
  <refid>.xml         # One file per compound (class, file, namespace)
```

### Key XML Elements

#### `index.xml`
Lists every compound with its `refid` (filename) and `kind`:
```xml
<doxygenindex>
  <compound refid="lv__obj_8h" kind="file">
    <name>lv_obj.h</name>
    <member refid="lv__obj_8h_1a..." kind="function">
      <name>lv_obj_create</name>
    </member>
  </compound>
</doxygenindex>
```

#### Compound Files (`<compounddef>`)
One per header file (for C projects). Contains all members defined in that file:
```xml
<compounddef id="lv__obj_8h" kind="file">
  <compoundname>lv_obj.h</compoundname>
  <innerclass refid="structlv__obj__t">lv_obj_t</innerclass>

  <sectiondef kind="func">
    <memberdef kind="function" id="..." static="no">
      <type><ref refid="structlv__obj__t">lv_obj_t</ref> *</type>
      <name>lv_obj_create</name>
      <param>
        <type><ref refid="structlv__obj__t">lv_obj_t</ref> *</type>
        <declname>parent</declname>
      </param>
      <briefdescription><para>Create a base object</para></briefdescription>
      <detaileddescription>
        <para>
          <parameterlist kind="param">
            <parameteritem>
              <parametername>parent</parametername>
              <parameterdescription><para>pointer to a parent object</para></parameterdescription>
            </parameteritem>
          </parameterlist>
          <simplesect kind="return"><para>pointer to the new object</para></simplesect>
        </para>
      </detaileddescription>
    </memberdef>
  </sectiondef>
</compounddef>
```

#### Member Kinds
| `kind` attribute | What it represents |
|------------------|--------------------|
| `function` | C function |
| `enum` | Enumeration (has `<enumvalue>` children) |
| `typedef` | Type alias |
| `define` | Preprocessor macro |
| `variable` | Global variable |

#### Description Elements (`<detaileddescription>`)
A recursive mini-DOM with ~20 element types:

| Element | Markdown equivalent |
|---------|-------------------|
| `<para>` | Paragraph |
| `<ref refid="...">` | Cross-reference link to another symbol |
| `<emphasis>` | `*italic*` |
| `<bold>` | `**bold**` |
| `<computeroutput>` | `` `inline code` `` |
| `<programlisting>` | Fenced code block |
| `<orderedlist>` | Numbered list |
| `<itemizedlist>` | Bullet list |
| `<simplesect kind="return">` | Return value section |
| `<simplesect kind="note">` | Note admonition |
| `<simplesect kind="warning">` | Warning admonition |
| `<simplesect kind="since">` | Version info |
| `<simplesect kind="see">` | See-also references |
| `<simplesect kind="deprecated">` | Deprecation notice |
| `<parameterlist>` | Parameter descriptions |
| `<ulink url="...">` | External hyperlink |
| `<table>` | Table (with `<row>` and `<entry>`) |

### Tricky Parts to Handle

1. **Parameter descriptions** live in `<parameterlist>` inside `<detaileddescription>`, NOT on the `<param>` elements of the function signature. Must cross-reference by parameter name.

2. **Types are mixed content**: `const <ref>lv_obj_t</ref> *` must be linearized to `` const [`lv_obj_t`](/api/core/lv_obj_h#lv_obj_t) * ``

3. **Structs are separate compounds**: `<innerclass>` refs in file compounds point to struct compound files. Must follow these and inline struct members into the parent header page.

4. **`<ref>` elements** contain a `refid` that maps to a compound/member ID. Must resolve these to URL paths for cross-linking.

---

## Configuration (Doxyfile)

Key settings for XML generation:

```ini
GENERATE_XML       = YES        # Enable XML output
XML_OUTPUT         = xml        # Output directory
XML_PROGRAMLISTING = YES        # Include source code in XML
GENERATE_HTML      = NO         # Disable HTML (we only want XML)
GENERATE_LATEX     = NO
EXTRACT_ALL        = YES        # Document everything, even without comments
RECURSIVE          = YES        # Scan subdirectories
INPUT              = src/       # Source directories to scan
FILE_PATTERNS      = *.h        # Only scan header files
```

---

## Links for Further Research

- [Doxygen Official Manual](https://www.doxygen.nl/manual/)
- [Doxygen GitHub Repository](https://github.com/doxygen/doxygen)
- [compound.xsd Schema](https://github.com/doxygen/doxygen/blob/master/templates/xml/compound.xsd) — the formal schema for XML compound files
- [index.xsd Schema](https://github.com/doxygen/doxygen/blob/master/templates/xml/index.xsd)
- [Doxygen Special Commands Reference](https://www.doxygen.nl/manual/commands.html)
- [Doxygen XML Commands](https://www.doxygen.nl/manual/xmlcmds.html)
- Context7: `/doxygen/doxygen` for up-to-date code examples and docs
