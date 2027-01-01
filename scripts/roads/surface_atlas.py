"""Metric UV conventions shared by Blender and the offline material generator.

One image sampler, one material. The long axis repeats, the transverse axis
has a padded gutter to avoid neighbouring materials bleeding into the mips.
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / '.vercel' / 'roads'
HEIGHT = 1280
PAD = 10
# Strip width in pixels (including gutters), metres per vertical repeat.
STRIPS = {
    'asphalt': (1184, 18),
    'TILES': (224, 9.6),
    'SLABS': (224, 9.6),
    'PAVERS': (224, 9.6),
    'PATTERNED_TILES': (224, 9.6),
    'UnikomMedallion': (224, 8.85),
    'CampusGrooves': (96, 4.8),
    'kerb': (64, 10.8),
    'Tactile': (80, 4.8),
    'white': (96, 5.6),
    'Grates': (80, 5.76),
    'cycle': (208, 10.35),
    'grass': (72, 7.5),
    'yellow': (72, 5.6),
}
WIDTH = sum(w for w, _ in STRIPS.values())
BANDS = {}
offset = 0
for name, (width, length) in STRIPS.items():
    BANDS[name] = ((offset + PAD) / WIDTH, (width - 2 * PAD) / WIDTH, 1 / length)
    offset += width

# Source names retained in the plan for the campus's distinctive finishes.
FINISH = {'CampusSlabs': 'SLABS', 'MiraclePavers': 'PAVERS', 'DagoTerrazzo': 'PATTERNED_TILES'}
