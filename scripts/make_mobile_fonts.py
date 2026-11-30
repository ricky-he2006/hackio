"""Builds the mobile app's static fonts from the web app's variable woff2 files.

iOS can't use woff2, and picks synthesized weights for variable fonts, so each weight becomes its own family
(e.g. Hanken-700). Bricolage Grotesque also has an optical-size axis that browsers set to the font's pixel size;
it is instanced at fixed opsz buckets (Bricolage-800-30), and theme.font() picks the nearest bucket.

Usage: python3 -I scripts/make_mobile_fonts.py public/fonts apps/mobile/assets/fonts  (needs fonttools + brotli)
"""
import sys
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
src, out = sys.argv[1], sys.argv[2]
jobs = {'bricolage-grotesque': ('Bricolage', [600,700,800]),
        'hanken-grotesk': ('Hanken', [400,500,600,700,800]),
        'caveat': ('Caveat', [600,700])}
OPSZ = [14, 18, 22, 26, 30, 34, 44, 56]
for f,(fam,ws) in jobs.items():
  for w in ws:
    axes = {a.axisTag for a in TTFont(f'{src}/{f}.woff2')['fvar'].axes}
    for o in (OPSZ if 'opsz' in axes else [None]):
        vf = TTFont(f'{src}/{f}.woff2')
        loc = {'wght': w}
        if o is not None: loc['opsz'] = o
        st = instancer.instantiateVariableFont(vf, loc)
        st.flavor = None
        name = f'{fam}-{w}' + (f'-{o}' if o is not None else '')
        for rec in list(st['name'].names):
            if rec.nameID in (1,4,6,16,17,3,2):
                st['name'].removeNames(nameID=rec.nameID)
        for nid,val in ((1,name),(2,'Regular'),(3,name),(4,name),(6,name)):
            st['name'].setName(val,nid,3,1,0x409); st['name'].setName(val,nid,1,0,0)
        st['OS/2'].usWeightClass = 400
        st.save(f'{out}/{name}.ttf'); print(name)
