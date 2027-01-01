#!/usr/bin/env python3
"""Turn a Godot client's note and seen-item files into data/community.json, and add the items' sprites to the sheet.

Usage: python3 -I build_community.py <TLGNotes file> <TLGSeenItems file> <gfx folder>
Run build_icons.py first, so the sheet starts from the app's own sprites.
"""
import json
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
KINDS = {"Keys": "key", "Lab Items": "key", "Items": "item", "Repeatable Quests": "repeat", "Doors": "door",
         "Fake Walls": "wall", "Poles": "pole", "Drugs": "potion", "Rebirth Poles": "rebirth",
         "Seyan doors": "seyan", "Traps": "trap", "Tower/Abyss": "guide", "Guides": "guide"}
GIVERS = {"Flander's": "Flanders", "Solaris": "Solaire", "???": "Trafalgar", "Superintendent": "Superintendant",
          "Tactician": "Tacticia", "Nevarre": "Navarre", "Ancient Aegis": "Brye"}
MODS = {"CanWhetstone": "Can be whetstoned", "CannotSoulstone": "Can't be soulstoned", "CanSoulstone": "Can be soulstoned",
        "CanEnchant": "Can be enchanted", "CannotEnchant": "Can't be enchanted"}
PUZZLES = [
    {"name": "Tower candles", "columns": 6, "top": "Finish", "bottom": "Start",
     "rows": [[5], [4], [4], [3], [2], [3]], "numbers": True},
    {"name": "Abyss candles", "columns": 8, "top": "Start", "bottom": "Finish",
     "rows": [[2, 4], [2, 5], [4, 6], [6, 8], [4, 5], [1, 3], [3, 7], [4, 6]], "numbers": True},
    {"name": "Braver spikes", "columns": 9, "top": "Finish", "bottom": "Start",
     "rows": [[5], [4], [3], [2], [3, 5, 6], [4, 7], [6], [5]], "numbers": False},
]


def read(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))["data"]


def split(label):
    name, _, rest = label.partition(",")
    return name.strip(), rest.strip()


def notes(categories):
    markers, paths, wants, rewards = [], [], [], []
    for category in categories:
        for note in category["notes"]:
            label, x, y = note["label"].strip(), note["tileX"], note["tileY"]
            if note["kind"] == 3:
                paths.append({"label": label, "kind": "pole" if category["name"] == "Poles" else "route",
                              "lines": [[s["startX"], s["startY"], s["endX"], s["endY"]] for s in note["segments"]]})
            elif category["name"] == "Npc/Request":
                name, want = split(label)
                if name == "Ancient Aegis":
                    want = name
                wants.append({"giver": GIVERS.get(name, name), "wants": want, "x": x, "y": y})
            elif category["name"] == "Rewards/Location":
                reward, place = split(label)
                rewards.append({"reward": reward, "place": place, "x": x, "y": y})
            else:
                markers.append({"kind": KINDS[category["name"]], "label": label, "x": x, "y": y})
    # A reward note stands beside its giver's note, so the nearest one within a few tiles is the same person.
    for reward in rewards:
        near = min(wants, key=lambda want: max(abs(want["x"] - reward["x"]), abs(want["y"] - reward["y"])))
        if near["wants"] and max(abs(near["x"] - reward["x"]), abs(near["y"] - reward["y"])) <= 4:
            near.setdefault("rewards", []).append({"reward": reward["reward"], "place": reward["place"]})
        else:
            markers.append({"kind": "reward", "label": f"{reward['reward']} ({reward['place']})", "x": reward["x"], "y": reward["y"]})
    return {"markers": markers, "paths": paths, "givers": wants}


def item(entry):
    return {"name": entry["name"], "sprite": entry.get("sprite"), "description": entry["description"],
            "stats": [{key: stat[key] for key in ("name", "kind", "passive", "active", "required", "rankName")}
                      for stat in entry["stats"]],
            "effects": entry["effects"], "mods": [MODS[mod] for mod in entry["canBe"]],
            "blessings": entry["blessings"]}


def add_sprites(numbers, folder):
    listing, sheet_path = ROOT / "data" / "sprites.json", ROOT / "icons" / "sprites.png"
    have = json.loads(listing.read_text(encoding="utf-8"))
    everything = have["data"] + [number for number in sorted(numbers) if number not in have["data"]]
    sheet = Image.open(sheet_path).convert("RGBA")
    grown = Image.new("RGBA", (sheet.width, -(-len(everything) // 16) * 32))
    grown.paste(sheet, (0, 0))
    for index, number in enumerate(everything[len(have["data"]):], len(have["data"])):
        grown.paste(Image.open(Path(folder) / f"{number:05}.png").convert("RGBA"), (index % 16 * 32, index // 16 * 32))
    grown.save(sheet_path, optimize=True)
    have["data"] = everything
    listing.write_text(json.dumps(have) + "\n", encoding="utf-8")


def main(notes_file, items_file, sprites):
    seen = [item(entry) for entry in read(items_file)["items"]]
    data = {**notes(read(notes_file)["categories"]), "items": sorted(seen, key=lambda entry: entry["name"]), "puzzles": PUZZLES}
    (ROOT / "data" / "community.json").write_text(json.dumps(
        {"source": "LazyMap player notes and inspected items from a Godot client, and a player's candle sheet", "data": data},
        ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    add_sprites({entry["sprite"] for entry in seen if entry["sprite"]}, sprites)
    print({key: len(value) for key, value in data.items()}, "givers with rewards:", sum("rewards" in g for g in data["givers"]),
          "loose rewards:", [m["label"] for m in data["markers"] if m["kind"] == "reward"])


main(*sys.argv[1:])
