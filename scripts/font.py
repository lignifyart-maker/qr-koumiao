"""Optional: rebuild the UI-only Traditional Chinese subset. See CONTRIBUTING.md."""
from hashlib import sha1
from pathlib import Path
import sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from tempfile import TemporaryDirectory

root = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1])
data = source.read_bytes()
if sha1(f"blob {len(data)}\0".encode() + data).hexdigest() != "19c23f315935741f8e2079a6dc430162dd6f5826":
    raise SystemExit("Expected the original Chiron GoRound TC variable TTF specified in CONTRIBUTING.md")
chars = set()
for path in (root / "src").iterdir():
    if path.suffix in (".ts", ".html"):
        chars.update(c for c in path.read_text(encoding="utf-8") if 0x2E80 <= ord(c) <= 0x9FFF or 0xF900 <= ord(c) <= 0xFFEF)

def freeze(font_path, axis, name, filename):
    font = TTFont(font_path, recalcTimestamp=False)
    instantiateVariableFont(font, {"wght": axis}, inplace=True)
    font["head"].modified = 3859228800
    font["name"].setName(name, 6, 3, 1, 0x409)
    font.flavor = "woff2"
    dest = root / "assets" / filename
    font.save(dest)
    print(filename, dest.stat().st_size)


with TemporaryDirectory() as directory:
    target = Path(directory) / "subset.ttf"
    subset.main([str(source), "--text=" + "".join(sorted(chars)),
                 "--layout-features=*", "--output-file=" + str(target)])
    freeze(target, 615, "RoundTC-Semibold", "round-tc.woff2")
    freeze(target, 900, "RoundTC-Black", "round-tc-black.woff2")

fredoka = root / "node_modules/@fontsource-variable/fredoka/files/fredoka-latin-wght-normal.woff2"
for weight in (500, 600, 675):
    freeze(fredoka, weight, "Fredoka-" + str(weight), f"fredoka-{weight}.woff2")
