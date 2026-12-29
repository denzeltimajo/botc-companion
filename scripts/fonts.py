#!/usr/bin/env python3
"""
Makes the serif of this app out of Merriweather, by Eben Sorkin. The results are in the repository, so this only has to run
again to change them:

    pip install fonttools brotli
    python3 scripts/fonts.py

The original can take on any weight, width and size, and needs more than 9 MB for that. Phones at the table should not have to
wait for it. The app only uses the narrowest width, in two cuts: a heavy one for headlines, with the fine details meant for large
sizes, and a lighter one for headings. Letters that most names do without are kept apart and only loaded when somebody needs them.

"Merriweather" is a reserved font name. Changed versions like these have to go by another one, see src/fonts/OFL.txt.
"""

import hashlib
import io
import urllib.parse
import urllib.request
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from fontTools.subset import Options, Subsetter, parse_unicodes
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

SOURCE = 'https://raw.githubusercontent.com/google/fonts/main/ofl/merriweather/'
ORIGINALS = {
    'roman': ('Merriweather[opsz,wdth,wght].ttf', 'd0ed0e359e396af7ad05e73dffd11a3a4c326ea0d0283c56bd9361cb2cc86a96'),
    'italic': ('Merriweather-Italic[opsz,wdth,wght].ttf', 'f68a8f4989258679e4fbaf50aa42400132b5373c2d9d2514ba82ef6e85947a0b'),
}
# Where on the original's axes each cut is, how large it is drawn, and how far below the middle of a line its letters stand. Headings
# are mostly in capitals, and those of Merriweather are wide even here. At 94 %, a heading takes up as much room as its size suggests.
# Standing where they do, capitals are in the middle of the app's buttons. CSS has settings for both, but not on every iPhone.
CUTS = {
    'serif-headline': ('roman', {'wdth': 87, 'opsz': 144, 'wght': 900}, 1, 0.388),
    'serif-heading': ('roman', {'wdth': 87, 'opsz': 96, 'wght': (400, 700)}, 0.94, 0.38),
    'serif-heading-italic': ('italic', {'wdth': 87, 'opsz': 96, 'wght': (400, 700)}, 0.94, 0.38),
}
# What every text in the app needs, and what some names need. The same ranges are in src/styles/base.css. Letters from two files
# are never kerned with each other, so the second one does without, which makes it a lot smaller.
LETTERS = {
    '': (
        'U+0020-007E, U+00A0, U+00B7, U+00D7, U+2010-2015, U+2018-201D, U+2022, U+2026, U+2032-2033, U+2212',
        ['calt', 'ccmp', 'kern', 'liga', 'lnum', 'tnum'],
    ),
    '-more': (
        'U+00A1-00B6, U+00B8-00D6, U+00D8-024F, U+0259, U+02B0-036F, U+1E00-1EFF, U+201E-2021, U+2030, U+2039-203A, U+20A0-20C0, U+2122',
        ['ccmp', 'locl', 'mark', 'mkmk'],
    ),
}
NAME = 'Sentry Serif'
ABOUT = 'A narrow cut of Merriweather by Eben Sorkin, reduced to what the Sentry Bell app needs.'

here = Path(__file__).resolve().parent.parent / 'src' / 'fonts'


def original(style: str) -> bytes:
    name, digest = ORIGINALS[style]
    data = urllib.request.urlopen(SOURCE + urllib.parse.quote(name, safe=',')).read()
    if hashlib.sha256(data).hexdigest() != digest:
        raise SystemExit(f'{name} is not the version this was made for. Check the results, and note down its new checksum.')
    return data


def rename(font: TTFont, style: str, cut: str) -> None:
    names = font['name']
    for record in list(names.names):
        # Who made it, whose it is and under which license stays. The names are ours.
        if record.nameID not in (0, 7, 8, 9, 11, 12, 13, 14):
            names.removeNames(nameID=record.nameID)
    look = 'Italic' if style == 'italic' else 'Regular'
    for number, text in ((1, NAME), (2, look), (3, f'{NAME} {cut}'), (4, f'{NAME} {look}'), (5, 'Version 1.000'), (6, f'SentrySerif-{look}'), (10, ABOUT)):
        names.setName(text, number, 3, 1, 0x409)


def only(data: bytes, ranges: str, features: list[str]) -> TTFont:
    # Without the time in it, the same originals make the same files.
    font = TTFont(io.BytesIO(data), recalcTimestamp=False)
    options = Options()
    options.layout_features = features
    options.name_IDs = ['*']
    options.notdef_outline = True
    subsetter = Subsetter(options)
    subsetter.populate(unicodes=parse_unicodes(ranges.replace(' ', '')))
    subsetter.subset(font)
    return font


def make(cut: str, data: bytes) -> list[str]:
    style, place, scale, baseline = CUTS[cut]
    # Dropping characters is quick, and changing the shape of those that are left takes a while. So that comes second.
    everything = ','.join(ranges for ranges, _ in LETTERS.values())
    font = instantiateVariableFont(only(data, everything, ['*']), place)
    # The same letters on a larger grid are smaller letters.
    grid = font['head'].unitsPerEm = round(font['head'].unitsPerEm / scale)
    half, below = (font['hhea'].ascent - font['hhea'].descent) // 2, round(baseline * grid)
    font['hhea'].ascent, font['hhea'].descent = half + below, below - half
    font['OS/2'].sTypoAscender, font['OS/2'].sTypoDescender = half + below, below - half
    # The app sets letters close together, which would leave too little between words.
    for space in {font.getBestCmap()[0x20], font.getBestCmap()[0xA0]}:
        width, side = font['hmtx'][space]
        font['hmtx'][space] = (width + round(0.05 * grid), side)
    rename(font, style, cut)
    whole = io.BytesIO()
    font.save(whole)
    report = []
    for suffix, (ranges, features) in LETTERS.items():
        part = only(whole.getvalue(), ranges, features)
        part.flavor = 'woff2'
        target = here / f'{cut}{suffix}.woff2'
        part.save(target)
        report.append(f'{target.name}: {len(part.getBestCmap())} characters, {target.stat().st_size / 1024:.0f} KB')
    return report


def build() -> None:
    here.mkdir(exist_ok=True)
    sources = {style: original(style) for style in ORIGINALS}
    with ProcessPoolExecutor() as pool:
        for report in pool.map(make, CUTS, [sources[style] for style, *_ in CUTS.values()]):
            print(*report, sep='\n')


if __name__ == '__main__':
    build()
