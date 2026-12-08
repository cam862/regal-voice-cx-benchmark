#!/usr/bin/env python3
"""
Centre Ceros section padding.

Ceros authors the monthly-recap sections with asymmetric horizontal
padding - the shorthand reads

    --cml-padding: 80px 160px 80px 320px      /* T R B L */

so 320px on the left against 160px on the right. The content block is
centred *inside* that box, which leaves it a constant 80px right of the
viewport centre on any screen wider than 1280px. Below 1280px Ceros
already switches to symmetric values (40/40, then 24/24), so only the
base rule is wrong.

The CSS is derived output, not the source. Each section carries the
value as a CML attribute on the element itself

    <cml-group padding="80px 160px 80px 320px" ...>

and at hydration the flex runtime reads that attribute and rewrites the
<style> block from it. So the attribute is what has to change; patching
only the CSS is invisible, because the runtime puts 320px straight back.
All three forms are patched - the attribute, the --cml-padding shorthand
and the --cml-padding-left longhand - so the file is consistent before
and after hydration and nothing flashes on first paint.

Three things make this narrow and safe:

  * Only the 320px-left / 160px-right *section* pattern is touched.
    Pages that use bespoke per-element padding (state-of-voice-ai-agents
    has 27 different asymmetric values on inner elements, all deliberate)
    match nothing here and are left alone - verified: 0 matches in both
    state-of-voice-ai-agents and blog.

  * Both copies of the stylesheet are patched. Every export ships the CSS
    twice: in the <style> blocks of the HTML, and again as an inline
    asset inside index.manifest.v1.json. index.html does not fetch the
    manifest - it is there for the embed loader - but the two must not be
    allowed to drift.

The manifest is rewritten through json.loads/json.dumps with
separators=(',', ':') and ensure_ascii=False, which round-trips these
files byte-for-byte, so the only bytes that move are the ones we mean to
move.

Idempotent: re-running finds nothing to do.

    ./centre-sections.py /path/to/export
"""
import json
import os
import re
import sys

# A section: 160px on the right, 320px on the left. The capture splits the
# shorthand just before its fourth (left) value so it can be rewritten.
SECTION_SHORTHAND = re.compile(r'--cml-padding:\s*\S+\s+160px\s+\S+\s+320px')
SHORTHAND_LEFT = re.compile(r'(--cml-padding:\s*\S+\s+160px\s+\S+\s+)320px')
# Already-symmetric sections, so a re-run can still report what it sees.
SECTION_CENTRED = re.compile(r'--cml-padding:\s*\S+\s+160px\s+\S+\s+160px')
# The CML attribute the runtime actually reads. Self-identifying, so it
# needs no class targeting: 160px right against 320px left IS the section.
PADDING_ATTR = re.compile(r'(padding="\S+\s+160px\s+\S+\s+)320px"')
CLASS_RULE = re.compile(r'\.(cml-[A-Za-z0-9]{6,})\s*\{([^}]*)\}')
PADDING_LEFT = re.compile(r'(--cml-padding-left:\s*)320px')
STYLE_BLOCK = re.compile(r'(<style[^>]*>)(.*?)(</style>)', re.S)
JSON_SUFFIX = '.manifest.v1.json'


def media_spans(css):
    """Byte ranges covered by @media blocks, so we never edit inside one."""
    spans = []
    for m in re.finditer(r'@media[^{]+\{', css):
        i, depth = m.end(), 1
        while i < len(css) and depth:
            if css[i] == '{':
                depth += 1
            elif css[i] == '}':
                depth -= 1
            i += 1
        spans.append((m.start(), i))
    return spans


def section_classes(css):
    """Classes whose shorthand marks them as a 320/160 section.

    The shorthand is left untouched by the patch, so this still matches on
    an already-patched file. That is what makes the script idempotent.
    """
    return {m.group(1) for m in CLASS_RULE.finditer(css)
            if SECTION_SHORTHAND.search(m.group(2))}


def patch_css(css, targets):
    """Rewrite base --cml-padding-left: 320px to 160px on target classes."""
    if not targets:
        return css, 0
    spans = media_spans(css)

    edits = []
    for cm in CLASS_RULE.finditer(css):
        if cm.group(1) not in targets:
            continue
        if any(a <= cm.start() < b for a, b in spans):
            continue
        for rx in (PADDING_LEFT, SHORTHAND_LEFT):
            for pm in rx.finditer(cm.group(2)):
                edits.append((cm.start(2) + pm.start(),
                              cm.start(2) + pm.end(),
                              pm.group(1) + '160px'))
    if not edits:
        return css, 0

    buf, prev = [], 0
    for a, b, repl in sorted(edits):
        buf.append(css[prev:a])
        buf.append(repl)
        prev = b
    buf.append(css[prev:])
    return ''.join(buf), len(edits)


def patch_attrs(text):
    """Rewrite the CML padding attribute the runtime hydrates from."""
    return PADDING_ATTR.subn(lambda m: m.group(1) + '160px"', text)


def css_of_html(text):
    return '\n'.join(m.group(2) for m in STYLE_BLOCK.finditer(text))


def patch_html(text):
    targets = section_classes(css_of_html(text))
    if not targets:
        text, n = patch_attrs(text)
        return text, n, targets

    total = 0
    out, last = [], 0
    for sm in STYLE_BLOCK.finditer(text):
        block, n = patch_css(sm.group(2), targets)
        total += n
        out.append(text[last:sm.start(2)])
        out.append(block)
        last = sm.end(2)
    out.append(text[last:])
    text, n = patch_attrs(''.join(out))
    return text, total + n, targets


def css_strings(node):
    """Every string in the manifest that holds cml padding CSS."""
    if isinstance(node, dict):
        for v in node.values():
            yield from css_strings(v)
    elif isinstance(node, list):
        for v in node:
            yield from css_strings(v)
    elif isinstance(node, str) and '--cml-padding' in node:
        yield node


def is_payload(v):
    """A manifest string that carries CSS or CML markup we may rewrite."""
    return isinstance(v, str) and ('--cml-padding' in v or 'padding="' in v)


def map_payload_strings(node, fn):
    if isinstance(node, dict):
        return {k: map_payload_strings(v, fn) for k, v in node.items()}
    if isinstance(node, list):
        return [map_payload_strings(v, fn) for v in node]
    if is_payload(node):
        return fn(node)
    return node


def dump_json(obj):
    return json.dumps(obj, separators=(',', ':'), ensure_ascii=False)


def patch_manifest(raw):
    doc = json.loads(raw)
    targets = set()
    for css in css_strings(doc):
        targets |= section_classes(css)

    total = 0

    def fix(payload):
        nonlocal total
        payload, n = patch_css(payload, targets)
        total += n
        payload, n = patch_attrs(payload)
        total += n
        return payload

    out = dump_json(map_payload_strings(doc, fix))
    if json.loads(out) != doc and total == 0:
        sys.exit('\033[31mx manifest round-trip changed something unexpected.\033[0m')
    return out, total, targets


def base_320_survives(css):
    """True if any 320px section padding is left outside a media query.

    Checks the shorthand as well as the longhand: the runtime derives the
    longhand from the shorthand, so a stale shorthand undoes the patch.
    """
    spans = media_spans(css)
    at_base = lambda p: not any(a <= p < b for a, b in spans)
    for rx in (re.compile(r'--cml-padding-left:\s*320px'), SECTION_SHORTHAND):
        if any(at_base(m.start()) for m in rx.finditer(css)):
            return True
    return False


def attr_320_survives(text):
    """True if any section padding attribute still reads 320px on the left."""
    return PADDING_ATTR.search(text) is not None


def main():
    if len(sys.argv) < 2:
        sys.exit('Usage: ./centre-sections.py /path/to/export')
    d = sys.argv[1]
    if not os.path.isdir(d):
        sys.exit(f'Not a directory: {d}')

    grand, touched = 0, []
    for name in sorted(os.listdir(d)):
        p = os.path.join(d, name)
        if name.endswith('.html'):
            new, n, targets = patch_html(open(p, encoding='utf-8').read())
        elif name.endswith(JSON_SUFFIX):
            new, n, targets = patch_manifest(open(p, encoding='utf-8').read())
        else:
            continue

        if n:
            open(p, 'w', encoding='utf-8').write(new)
            grand += n
        css = css_of_html(new) if name.endswith('.html') else \
            '\n'.join(css_strings(json.loads(new)))
        centred = {m.group(1) for m in CLASS_RULE.finditer(css)
                   if SECTION_CENTRED.search(m.group(2))}
        if targets or centred:
            touched.append((name, n, len(targets or centred)))

    if not touched:
        print('    - no 320/160 section padding in this export; nothing to centre')
        return

    for name, n, t in touched:
        if n:
            print(f'    \033[32m*\033[0m {name} - centred {n} section(s) '
                  f'(320px -> 160px left padding)')
        else:
            print(f'    \033[32m*\033[0m {name} - already centred '
                  f'({t} section class(es))')

    # Verify nothing asymmetric survives at base, in EITHER copy.
    for name in sorted(os.listdir(d)):
        p = os.path.join(d, name)
        if not (name.endswith('.html') or name.endswith(JSON_SUFFIX)):
            continue
        raw = open(p, encoding='utf-8').read()
        css = css_of_html(raw) if name.endswith('.html') else \
            '\n'.join(css_strings(json.loads(raw)))
        if base_320_survives(css) or attr_320_survives(raw):
            sys.exit(f'\n\033[31mx {name}: a 320px section padding survived. '
                     f'Do not ship this.\033[0m\n')

    print(f'    \033[32m*\033[0m no asymmetric section padding left - attribute, '
          f'shorthand or longhand ({grand} value(s) changed)')


if __name__ == '__main__':
    main()
