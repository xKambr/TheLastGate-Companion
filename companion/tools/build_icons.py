#!/usr/bin/env python3
"""Pack the 32x32 game sprites the app shows into icons.png, and draw the app icons. Needs Pillow."""
import json
from pathlib import Path

from PIL import Image, ImageDraw

COMPANION = Path(__file__).resolve().parents[1]
SPRITES = COMPANION.parent / "Resources" / "Gfx Compiler" / "gfx"
SIZE, COLUMNS = 32, 16
FIRST_UPRIGHT, FIRST_REVERSED, CARDS = 2800, 3800, 22


def talisman_sprite(number):
    """The server's use_talisman picks the finished talisman's sprite this way."""
    return 5872 if number == 91 else 5872 + number - 78 if number > 78 else 5655 + number


def load(name):
    return json.loads((COMPANION / "data" / f"{name}.json").read_text(encoding="utf-8"))["data"]


def app_icon(size):
    """A gate: a pale arch with its door ajar. Drawn large, then shrunk, for smooth edges."""
    image = Image.new("RGB", (1024, 1024), "#ff7a59")
    draw = ImageDraw.Draw(image)
    for left, top, right, colour in ((232, 180, 792, "#24100a"), (322, 270, 702, "#ffe9e2")):
        radius = (right - left) // 2
        draw.ellipse((left, top, right, top + 2 * radius), fill=colour)
        draw.rectangle((left, top + radius, right, 844), fill=colour)
    draw.polygon(((322, 400), (530, 480), (530, 844), (322, 844)), fill="#24100a")
    image.resize((size, size), Image.LANCZOS).save(COMPANION / "icons" / f"app-{size}.png", optimize=True)


def main():
    wanted = {node["icon"] for tree in load("skill_trees") for node in tree["nodes"]}
    wanted |= {corruptor["icon"] for corruptor in load("corruptors")}
    wanted |= {talisman_sprite(enchant["id"]) for enchant in load("enchants") if "gems" in enchant}
    wanted |= {first + card for first in (FIRST_UPRIGHT, FIRST_REVERSED) for card in range(CARDS)}
    numbers = sorted(wanted)
    sheet = Image.new("RGBA", (COLUMNS * SIZE, -(-len(numbers) // COLUMNS) * SIZE))
    for index, number in enumerate(numbers):
        sprite = Image.open(SPRITES / f"{number:05}.png").convert("RGBA")
        if sprite.size != (SIZE, SIZE):
            raise ValueError(f"sprite {number} is {sprite.size}")
        sheet.paste(sprite, (index % COLUMNS * SIZE, index // COLUMNS * SIZE))
    (COMPANION / "icons").mkdir(exist_ok=True)
    sheet.save(COMPANION / "icons" / "sprites.png", optimize=True)
    (COMPANION / "data" / "sprites.json").write_text(
        json.dumps({"source": "Resources/Gfx Compiler/gfx", "data": numbers}) + "\n", encoding="utf-8")
    for size in (192, 512):
        app_icon(size)
    print(f"{len(numbers)} sprites")


if __name__ == "__main__":
    main()
