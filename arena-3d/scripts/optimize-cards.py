#!/usr/bin/env python3
"""Compress card art from ../output_cards into public/cards as web JPEGs."""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'output_cards'
OUT = Path(__file__).resolve().parents[1] / 'public' / 'cards'
BACK = ROOT / 'yugioh_card_back_by_tcafitra1_dhh7m81-pre.jpg'

MAX_W = 512
QUALITY = 82


def save_jpeg(img: Image.Image, out: Path) -> None:
    img = img.convert('RGB')
    w, h = img.size
    if w > MAX_W:
        nh = int(h * (MAX_W / w))
        img = img.resize((MAX_W, nh), Image.Resampling.LANCZOS)
    img.save(out, 'JPEG', quality=QUALITY, optimize=True, progressive=True)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob('*.png'):
        old.unlink()

    count = 0
    for src in sorted(SRC.glob('*.png')):
        save_jpeg(Image.open(src), OUT / f'{src.stem}.jpg')
        count += 1

    if BACK.exists():
        save_jpeg(Image.open(BACK), OUT / 'card-back.jpg')
        count += 1

    total = sum(p.stat().st_size for p in OUT.glob('*.jpg'))
    print(f'Optimized {count} images → {OUT} ({total / 1024 / 1024:.2f} MB)')


if __name__ == '__main__':
    main()
