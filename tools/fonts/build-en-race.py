"""Rebuild ygo-en-race. Install fonttools[woff]==4.69.1 and brotli==1.2.1."""
import argparse
import hashlib
import subprocess
from io import BytesIO
from pathlib import Path
from unicodedata import normalize

from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.misc.roundTools import otRound
from fontTools.ttLib import TTFont


ROOT = Path(__file__).resolve().parents[2]
FONT = ROOT / 'src/assets/yugioh-card/yugioh/font/ygo-en-race.woff2'
ORIGINAL = '1bc81d6322bbf9adbd1286a1dbe8558790687ef1'
SOURCE_SHA256 = 'c41e4562198e54ac765a98f8c19e90fccc51743c5add3923ede1ed49226fdce1'

# 1000 UPM. Each pair is (extra advance after scaling, outline shift to the right).
# Unmeasured letters use the common tracking. Accents share their base letter's adjustment.
SPACING = {
    'A': (1, -1), 'B': (34, 11), 'C': (38, 60), 'D': (20, 5), 'E': (33, 12),
    'F': (30, 5), 'I': (-2, -3), 'L': (37, 12), 'M': (32, 6), 'P': (46, 8),
    'R': (25, 2), 'S': (22, 19), 'T': (39, 30), 'W': (1, 7), 'X': (-9, 13),
    'a': (28, 9), 'b': (0, 1), 'c': (-1, 4), 'd': (45, 0), 'e': (22, 5),
    'f': (36, 1), 'g': (-12, -14), 'h': (29, 15), 'i': (20, 11), 'k': (47, 20),
    'l': (27, 5), 'm': (44, 24), 'n': (30, 20), 'o': (0, 2), 'p': (26, 10),
    'q': (-6, 4), 'r': (35, 7), 's': (8, 16), 't': (36, 24), 'u': (-3, -10),
    'y': (37, 14), 'z': (6, -6),
    '[': (157, 64), ']': (148, 74), '/': (145, 68), '-': (-94, -53),
}
RISE = {'[': 16, ']': 16, '/': 48, '-': -28}
KERN = {'Ca': 43, 'Fa': -47, 'Fu': 26, 'Re': 32, 'Tu': 52, 'Wa': -38, 'ry': -35, 'yc': -50}


def build(source):
    if hashlib.sha256(source).hexdigest() != SOURCE_SHA256:
        raise SystemExit('Expected the original ygo-en-race.woff2 from ' + ORIGINAL)

    font = TTFont(BytesIO(source), recalcTimestamp=False)
    glyf, metrics = font['glyf'], font['hmtx']
    # The original has simple, unhinted outlines. U+00D0 and U+0110 share one glyph.
    chars = {name: chr(code) for code, name in font.getBestCmap().items()}
    for name, char in chars.items():
        if not char.isalpha() and char not in RISE:
            continue
        sy = 0.93 if char.isupper() or char in RISE else 1
        sx = 0.84 if char == '-' else sy
        extra, dx = SPACING.get(normalize('NFD', char)[0], (23, 11))
        glyph = glyf[name]
        glyph.coordinates.scale((sx, sy))
        glyph.coordinates.translate((dx, RISE.get(char, 0)))
        glyph.coordinates.toInt()
        glyph.recalcBounds(glyf)
        metrics[name] = otRound(metrics[name][0] * sx) + extra, glyph.xMin
    metrics['space'] = 232, 0

    pairs = ' '.join(f'pos {a} {b} {value};' for (a, b), value in KERN.items())
    addOpenTypeFeaturesFromString(font, 'languagesystem DFLT dflt; languagesystem latn dflt; '
                                  f'feature kern {{ {pairs} }} kern;', tables=['GPOS'])
    del font['GSUB']  # Empty in the source.
    font['OS/2'].sCapHeight = glyf['H'].yMax
    font['OS/2'].recalcAvgCharWidth(font)
    font['head'].fontRevision = 1.001
    # Only the original Mac and Windows English records contain the actual family name.
    names = font['name']
    names.names = [n for n in names.names if (n.platformID, n.langID) in {(1, 0), (3, 0x409)}]
    for n in names.names:
        if n.nameID in (3, 5):
            text = 'ygo-en-race Bold:Version 1.001' if n.nameID == 3 else 'Version 1.001'
            n.string = text.encode(n.getEncoding())
    output = BytesIO()
    font.save(output)
    return output.getvalue()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, nargs='?', help='original WOFF2 for shallow checkouts')
    parser.add_argument('--check', action='store_true', help='compare with the shipped font without writing')
    args = parser.parse_args()
    if args.source:
        data = args.source.read_bytes()
    else:
        ref = f'{ORIGINAL}:{FONT.relative_to(ROOT).as_posix()}'
        data = subprocess.check_output(['git', 'cat-file', 'blob', ref], cwd=ROOT)
    result = build(data)
    if args.check:
        if result != FONT.read_bytes():
            raise SystemExit('Rebuilt font differs from ' + str(FONT))
    else:
        FONT.write_bytes(result)
    print(hashlib.sha256(result).hexdigest(), FONT.name)
