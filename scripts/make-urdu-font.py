# Rebuilds lib/urduFont.ts from the @fontsource/vazirmatn npm package (npm i --no-save @fontsource/vazirmatn).
import base64
d = "node_modules/@fontsource/vazirmatn/files/vazirmatn-"
out = ["// Generated from @fontsource/vazirmatn (SIL Open Font License). Urdu-capable font used by the Urdu receipt image.\n// Regenerate: see scripts/make-urdu-font.py\n"]
for name, f in [("AR_400", "arabic-400"), ("AR_700", "arabic-700"), ("LAT_400", "latin-400"), ("LAT_700", "latin-700")]:
    out.append(f'export const {name} = "{base64.b64encode(open(d + f + "-normal.woff", "rb").read()).decode()}";\n')
open("lib/urduFont.ts", "w").write("".join(out))
