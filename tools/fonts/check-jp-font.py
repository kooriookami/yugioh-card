"""Validate the shipped CFF font. No runtime metadata is generated.

Development only: python -m pip install 'fonttools[woff]==4.60.1'
Run from the repository root.
"""
import hashlib
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont


ROOT = Path(__file__).resolve().parents[2]
FONT = ROOT / 'src/assets/yugioh-card/yugioh/font/ygo-jp.woff2'


def check_old_forms(font, cmap):
    table = font['GSUB'].table

    def substitutions(tag):
        record = next(r for r in table.FeatureList.FeatureRecord if r.FeatureTag == tag)
        return {src: dst for index in record.Feature.LookupListIndex
                for subtable in table.LookupList.Lookup[index].SubTable
                for src, dst in subtable.mapping.items()}

    old = substitutions('OLDS')
    vertical = substitutions('vert')
    greek = 'ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩαβγδεζηθικλμνξοπρστυφχψωϜϝ'
    upper = 'ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ'
    fullwidth = 'ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴＵＶＷＸＹＺａｂｃｄｅｆｇｈｉｊｋｌｍｎｏｐｑｒｓｔｕｖｗｘｙｚ'
    chars = greek + upper + upper.lower() + fullwidth
    assert {code for code, name in cmap.items() if name in old} == set(map(ord, chars))
    for char in chars:
        name = cmap[ord(char)]
        alternate = old[name]
        assert alternate != name and font['hmtx'][alternate][0] == 1000, char
        assert (font['hmtx'][name][0] < 1000) == (char in greek + upper), char
        if name in vertical:
            assert old[vertical[name]] == vertical[alternate], char


def check():
    font = TTFont(FONT)
    assert font['head'].unitsPerEm == 1000
    glyphs = font.getGlyphSet()
    for name in font.getGlyphOrder():
        glyphs[name].draw(BoundsPen(glyphs))
        assert font['CFF '].cff.topDictIndex[0].CharStrings[name].width == font['hmtx'][name][0], name
    cmap = font.getBestCmap()
    for char in '日あ０１２３４５６７８９①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳。、「」『』【】（）・：！？＝':
        assert font['hmtx'][cmap[ord(char)]][0] == 1000, char
    for char in 'AVLP-,.<>=':
        assert 0 < font['hmtx'][cmap[ord(char)]][0] < 1000, char
    check_old_forms(font, cmap)
    fingerprint = hashlib.sha256(FONT.read_bytes()).hexdigest()
    print(f'Checked {len(glyphs)} glyph widths, {len(cmap)} characters; SHA-256 {fingerprint}')


if __name__ == '__main__':
    check()
