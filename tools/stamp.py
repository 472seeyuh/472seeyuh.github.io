#!/usr/bin/env python3
"""Give every script and stylesheet a new address whenever one of them changes.

Browsers keep saved copies of files for a while, so after an update a visitor
could get the new page with an old script. Run this before committing:

    python3 tools/stamp.py

It hashes style.css and js/*.js into one short version and writes it into each
page, as ?v=... on the files the page loads and in an import map that covers
the files those scripts import.
"""
import hashlib, json, pathlib, re

root = pathlib.Path(__file__).resolve().parent.parent
scripts = sorted((root / 'js').glob('*.js'))
digest = hashlib.sha256()
for f in [root / 'style.css', *scripts]:
    digest.update(f.name.encode() + b'\0' + f.read_bytes())
v = digest.hexdigest()[:8]

imports = {f'./js/{f.name}': f'./js/{f.name}?v={v}' for f in scripts}
tag = f'<script type="importmap" data-stamp>{json.dumps({"imports": imports}, separators=(",", ":"))}</script>'

# if a script doesn't arrive (a phone losing signal, say) nothing on the page
# would run, so the page loads itself again, once
retry = "var t=+sessionStorage.retried||0;if(Date.now()-t>2e4){sessionStorage.retried=Date.now();location.reload()}"

for page in sorted(root.glob('*.html')):
    html = page.read_text()
    html = re.sub(r'href="style\.css(\?v=\w+)?"', f'href="style.css?v={v}"', html)
    html = re.sub(r'\n  <script type="importmap" data-stamp>.*?</script>', '', html)
    html, n = re.subn(r'\n  <script type="module" src="(js/[\w.]+?\.js)(\?v=\w+)?".*?></script>',
                      lambda m: f'\n  {tag}\n  <script type="module" src="{m[1]}?v={v}" onerror="{retry}"></script>', html)
    assert n == 1, f'{page.name}: expected one module script, found {n}'
    page.write_text(html)
print('version', v)
