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
    image = Image.new("RGB", (32, 32), "#0c1638")
    draw = ImageDraw.Draw(image)
    draw.rectangle((5, 12, 26, 27), fill="#b9923c")
    draw.ellipse((5, 3, 26, 22), fill="#b9923c")
    draw.rectangle((8, 13, 23, 27), fill="#5c0f12")
    draw.ellipse((8, 6, 23, 21), fill="#5c0f12")
    for x in (11, 15, 16, 20):
        draw.line((x, 7 if x in (15, 16) else 9, x, 27), fill="#f0d98a")
    draw.rectangle((8, 17, 23, 18), fill="#f0d98a")
    draw.rectangle((3, 28, 28, 29), fill="#e9e2cf")
    image.resize((size, size), Image.NEAREST).save(COMPANION / "icons" / f"app-{size}.png", optimize=True)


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
