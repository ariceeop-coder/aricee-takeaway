"""Adds ?v=<hash of menu-extras.js> to every page that loads it, so browsers never keep an old copy. Run after changing menu-extras.js."""
import hashlib, pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent
v = hashlib.sha1((root / 'menu-extras.js').read_bytes()).hexdigest()[:8]
for f in ['owner.html', 'policies.html', 'ecity/index.html', 'ecity/staff.html', 'harlur/index.html', 'harlur/staff.html']:
    p = root / f; s = p.read_text()
    n = re.sub(r'menu-extras\.js(\?v=[0-9a-f]+)?"', 'menu-extras.js?v=' + v + '"', s)
    if n != s: p.write_text(n)
print('stamped', v)
