"""Builds ios/fastlane/{Appfile,metadata,screenshots} from AppStore/metadata.md, review.md and the captured
screenshots (alpha removed: App Store Connect refuses PNGs with an alpha channel). Run: python3 ios/AppStore/make-fastlane.py"""
import os, re, shutil, subprocess, sys
IOS = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = os.path.join(IOS, "AppStore"); F = os.path.join(IOS, "fastlane")
md = open(os.path.join(A, "metadata.md"), encoding="utf-8").read()
rv = open(os.path.join(A, "review.md"), encoding="utf-8").read()

def section(text, title):
    m = re.search(r"^## " + re.escape(title) + r"\n(.*?)(?=^## |\Z)", text, re.S | re.M)
    return m.group(1).strip()

def unwrap(block):
    """Join hard-wrapped lines; keep blank lines, headings in capitals and bullets as line starts."""
    out = []
    for line in block.splitlines():
        s = line.strip()
        starts = not s or s.startswith(("•", "・", "-")) or re.match(r"^\d+\.", s) or (s.isupper() and len(s) > 3) \
            or not out or not out[-1]
        if starts: out.append(s)
        else: out[-1] += " " + s
    return "\n".join(out).strip() + "\n"

def item(block, lang):
    return re.search(r"^- " + lang + r": `?(.*?)`?$", block, re.M).group(1).strip()

kw, promo, new = section(md, "Keywords (≤100 bytes each)"), section(md, "Promotional text (≤170)"), section(md, "What's new (1.0)")
desc = {"en-US": unwrap(section(md, "Description — English")), "ja": section(md, "説明 — 日本語") + "\n"}
meta = {
    "en-US": dict(name="CSCS: Institutional Research", subtitle="Institutional Research Lab", keywords=item(kw, "en"),
                  promotional_text=item(promo, "en"), release_notes=item(new, "en")),
    "ja": dict(name="CSCS: Institutional Research", subtitle="制度研究ラボ", keywords=item(kw, "ja"),
               promotional_text=item(promo, "ja"), release_notes=item(new, "ja")),
}
shutil.rmtree(F, ignore_errors=True)
for loc, d in meta.items():
    p = os.path.join(F, "metadata", loc); os.makedirs(p)
    d.update(description=desc[loc], support_url="https://cscs.painstitute.io/app/support/" + ("#ja" if loc == "ja" else ""),
             privacy_url="https://cscs.painstitute.io/app/privacy/" + ("#ja" if loc == "ja" else ""),
             marketing_url="https://cscs.painstitute.io/")
    for k, v in d.items(): open(os.path.join(p, k + ".txt"), "w", encoding="utf-8").write(v.strip() + "\n")
open(os.path.join(F, "metadata", "copyright.txt"), "w").write("2026 Naoto Fujie\n")
notes = section(rv, "Notes for App Review (paste into App Store Connect › App Review Information › Notes)")
notes = re.sub(r"\n\nContact for review:.*", "", notes, flags=re.S)
ri = os.path.join(F, "metadata", "review_information"); os.makedirs(ri)
open(os.path.join(ri, "notes.txt"), "w", encoding="utf-8").write(unwrap(notes))
for k, v in dict(first_name="Naoto", last_name="Fujie", email_address="llcterraio@gmail.com", demo_required="false").items():
    open(os.path.join(ri, k + ".txt"), "w").write(v + "\n")
open(os.path.join(F, "Appfile"), "w").write('app_identifier("io.platodesign.cscs")\nteam_id("4YPXSK4SM2")\n')
for loc, lang in (("en-US", "en"), ("ja", "ja")):
    out = os.path.join(F, "screenshots", loc); os.makedirs(out)
    for dev in ("iphone-6.9", "iphone-6.3", "ipad-13"):
        src = os.path.join(A, "screenshots", dev, lang)
        for n in sorted(os.listdir(src)):
            if n.endswith(".png"):
                dst = os.path.join(out, f"{dev}-{n[:-4]}.jpg")
                subprocess.run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "95", os.path.join(src, n), "--out", dst],
                               check=True, capture_output=True)
for loc, d in meta.items():
    for k in ("name", "subtitle"): assert len(d[k]) <= 30, (loc, k)
    assert len(d["keywords"].encode()) <= 100, (loc, "keywords")
    assert len(d["promotional_text"]) <= 170 and len(desc[loc]) <= 4000, loc
print("fastlane folder ready:", F)
