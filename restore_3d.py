import subprocess
from pathlib import Path

s = subprocess.check_output(['git', 'show', '82cf512:duel3d.js']).decode('utf-8')
old = "    g.userData = { weapon, cape, role };"
assert old in s
s = s.replace(old, "    g.scale.setScalar(1.6);\n" + old)
Path('duel3d.js').write_text(s, encoding='utf-8')
print('restored pure geometry 3D models, scale 1.6')
