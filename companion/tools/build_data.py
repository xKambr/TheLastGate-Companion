#!/usr/bin/env python3
"""Build companion/data/*.json from the server source in this repository.

Needs gcc. Run from anywhere: python3 companion/tools/build_data.py
Pass --wiki <export.xml> to refresh data/wiki_index.json from a wiki page export.
"""
import argparse
import json
import re
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ElementTree
from pathlib import Path

COMPANION = Path(__file__).resolve().parents[1]
SERVER = COMPANION.parent / "Source" / "Server"
DATA = COMPANION / "data"

ATTRIBUTES = ["Braveness", "Willpower", "Intuition", "Agility", "Strength"]
GEMS = {
    "SA": "Sapphire", "RU": "Ruby", "AM": "Amethyst", "TO": "Topaz", "EM": "Emerald", "DI": "Diamond",
    "SP": "Spinel", "CI": "Citrine", "OP": "Opal", "AQ": "Aquamarine", "BE": "Beryl", "ZI": "Zircon",
    "PH": "Sphalerite",
}
SLOTS = {
    "WEAPN": "Weapon", "ARMOR": "Armor pieces", "HELMS": "Helmet", "CHEST": "Body armor", "CLOAK": "Cloak",
    "GLOVE": "Gloves", "BOOTS": "Boots", "ACCES": "Accessory",
}
TAROT = [
    ("FOOL", "The Fool"), ("MAGI", "The Magician"), ("PREIST", "The High Priestess"), ("EMPRESS", "The Empress"),
    ("EMPEROR", "The Emperor"), ("HEIROPH", "The Hierophant"), ("LOVERS", "The Lovers"),
    ("CHARIOT", "The Chariot"), ("STRENGTH", "Strength"), ("HERMIT", "The Hermit"),
    ("WHEEL", "Wheel of Fortune"), ("JUSTICE", "Justice"), ("HANGED", "The Hanged Man"), ("DEATH", "Death"),
    ("TEMPER", "Temperance"), ("DEVIL", "The Devil"), ("TOWER", "The Tower"), ("STAR", "The Star"),
    ("MOON", "The Moon"), ("SUN", "The Sun"), ("JUDGE", "Judgement"), ("WORLD", "The World"),
]

# The quest list is laid out in fixed columns, so the server source itself holds shortened names.
# These are the ones an area name or a skill name can't complete.
GIVERS = {
    "Jefferso": "Jefferson", "Guard Ca": "Guard Captain", "Superint": "Superintendant",
    "WesternW": "Western Watch", "EasternW": "Eastern Watch",
}
PLACES = {
    "West Barrack": "West Barracks", "East Barrack": "East Barracks",
    "Aston Farms": "Astonian Farms", "The Archon": "The Archon's Trial", "Gatekeeper's": "Gatekeeper's Gorge",
    "Beryl Jungle": "The Beryl Jungle", "Ravaged Prai": "The Ravaged Prairie", "Burning Plai": "The Burning Plains",
}
SPEECH_TAGS = {"Richie": "quest100", "Guard Captain": "guardcaptain"}
ABILITIES = {
    "Lockpic": "Lockpicking", "Sense M": "Sense Magic", "Apprais": "Value Appraisal", "Identif": "Identify",
    "Spellkn": "Spell Knowledge", "Rage": "Pact", "Econimi": "Economize",
}
CLASS_GROUPS = {
    "IS_ANY_TEMP": ["Templar", "Arch-Templar", "Skald"], "IS_ANY_MERC": ["Mercenary", "Warrior", "Sorcerer"],
    "IS_ANY_HARA": ["Harakim", "Summoner", "Arch-Harakim"], "IS_BRAVER": ["Braver"],
    "IS_LYCANTH": ["Lycanthrope"], "IS_ARCHTEMPLAR": ["Arch-Templar"], "IS_SKALD": ["Skald"],
    "IS_WARRIOR": ["Warrior"], "IS_SORCERER": ["Sorcerer"], "IS_SUMMONER": ["Summoner"],
    "IS_ARCHHARAKIM": ["Arch-Harakim"], "IS_SEYAN_DU": ["Seyan'du"],
}
ALL_CLASSES = ["Templar", "Mercenary", "Harakim", "Seyan'du", "Arch-Templar", "Skald", "Warrior", "Sorcerer",
               "Summoner", "Arch-Harakim", "Braver", "Lycanthrope"]


def read(name):
    return (SERVER / name).read_text(encoding="latin-1")


def dump(source, table, folder):
    binary = Path(folder) / table
    subprocess.run(
        ["gcc", "-w", "-fcommon", "-no-pie", f"-I{SERVER}", f'-DTABLE_SOURCE="{source}"', f"-DDUMP_{table}",
         str(COMPANION / "tools" / "dump_tables.c"), "-Wl,--unresolved-symbols=ignore-all", "-lm", "-o", str(binary)],
        check=True)
    return json.loads(subprocess.run([str(binary)], check=True, capture_output=True, text=True).stdout)


def c_string(text):
    """Join the string literals of a macro body the way the compiler does."""
    joined = "".join(re.findall(r'"((?:[^"\\]|\\.)*)"', text))
    return joined.replace("%%", "%").replace("\\n", "").replace('\\"', '"').strip()


def enchant_effects(defines, folder):
    """Format every DESC_EN_ macro for a one-handed item and a two-handed one."""
    numbers = sorted(int(number) for number in re.findall(r"^#define DESC_EN_(\d+)\(in\)", defines, re.M))
    source, binary = Path(folder) / "enchants.c", Path(folder) / "enchants"
    rows = "\n".join(f'printf("{number}\\t"); printf(DESC_EN_{number}(in));' for number in numbers)
    source.write_text('#include <stdio.h>\n#include "server.h"\n#undef IS_TWOHAND\n#define IS_TWOHAND(in) (in)\n'
                      "int main(int argc, char **argv) { int in = argc > 1; " + rows + " return 0; }\n")
    subprocess.run(["gcc", "-w", f"-I{SERVER}", str(source), "-o", str(binary)], check=True)
    results = []
    for arguments in ([], ["two-handed"]):
        output = subprocess.run([str(binary), *arguments], check=True, capture_output=True, text=True).stdout
        results.append({int(line.split("\t")[0]): re.sub(r" +", " ", line.split("\t")[1]).strip()
                        for line in output.splitlines() if "\t" in line})
    return results


def macros(text, prefix):
    found = {}
    for name, body in re.findall(rf"^#define\s+({prefix}\w*)(?:\([a-z]+\))?[ \t]+(.+)$", text, re.M):
        found[name] = body
    return found


def function_body(text, signature):
    start = text.index(signature)
    return text[start:text.index("\n}", start)]


def one_match(prefix, names):
    found = sorted({name for name in names if name.startswith(prefix)})
    return found[0] if len(found) == 1 else None


def excluded_classes(text):
    """Lynbore's teachers count as done for classes that can't learn from them: that is the exclusion list."""
    rules = {}
    for line in text.splitlines():
        match = re.match(r"\s*if \((.*)\)\s*(quest\d)\[\s*(\d+)\] = 1;", line)
        if not match or "&&" in match[1]:
            continue
        allowed, excluded = set(), set()
        for negated, name in re.findall(r"(!?)(IS_\w+)\(cn\)", match[1]):
            (allowed if negated else excluded).update(CLASS_GROUPS[name])
        if allowed:
            rules[match[2], int(match[3])] = [name for name in ALL_CLASSES if name in allowed]
        elif excluded:
            rules[match[2], int(match[3])] = [name for name in ALL_CLASSES if name not in excluded]
    return rules


def read_speech(driver):
    """Each quest giver's lines, keyed by the tag that selects them, with the comment that names the giver."""
    blocks = {}
    parts = re.split(r'strcmp\(ch\[cn\]\.text\[2\], "#(\w+)"\)==0\)([^\n]*)', driver)
    for tag, comment, block in zip(parts[1::3], parts[2::3], parts[3::3]):
        lines = [line.replace("%s", "{name}") for line in re.findall(r'do_sayx\(cn, "((?:[^"\\]|\\.)*)"', block.split("//\t\t")[0])]
        blocks.setdefault(tag, (comment, lines))
    return blocks


def find_request(speech, quest, slot):
    """The line where the giver says what they want: the longest one in the giver's block."""
    tag = None
    if slot and slot[1] in ("quest2", "quest3"):
        tag = f"quest{int(slot[2]) + (101 if slot[1] == 'quest2' else 133)}"
        tag = "damor" if tag == "quest155" else tag
    elif quest["rank"] == 14 and quest["reward"]["type"] == "skill" and "classes" in quest:
        skill = quest["reward"]["name"].upper()
        tag = next((name for name, (_, lines) in speech.items()
                    if re.match(r"skill2\d", name) and any(f"teach you {skill}" in line for line in lines)), None)
    elif quest["giver"] in SPEECH_TAGS:
        tag = SPEECH_TAGS[quest["giver"]]
    else:
        tag = next((name for name, (comment, _) in speech.items()
                    if not (quest["repeatable"] and name.startswith("quest")) and re.search(rf"\b{quest['giver']}\b", comment)), None)
    if tag not in speech:
        return None
    lines = speech[tag][1]
    if quest["reward"]["type"] == "skill":
        taught = [line for line in lines if quest["reward"]["name"].upper() in line]
        lines = taught or lines
    return max(lines, key=len, default=None)


def build_quests(text, driver, skills, areas, ranks):
    speech = read_speech(driver)
    body = function_body(text, "void do_questlist(")
    class_rules = excluded_classes(body)
    area_names = {area["name"] for area in areas}
    skill_names = [skill["name"] for skill in skills if skill["id"] < 50]
    row = re.compile(r'display_quest\(cn, flag, page, m,\s*([^,]+),\s*([^,]+),\s*(\d+),\s*"([^"]*)",\s*"([^"]*)",'
                     r'\s*"([^"]*)",\s*(\d+)\)')
    spans = {
        "spi": (0, 6), "sp2": (0, 6), "sco": (7, 10), "sc2": (11, 13), "sc3": (14, 16), "gre": (12, 16),
        "hou": (16, 24), "bla": (17, 24), "coc": (18, 24), "flo": (19, 24),
    }
    quests, group_classes = [], None
    for line in body.splitlines():
        if line.lstrip().startswith("//"):
            continue
        if re.match(r"\s*ars = ", line):
            group_classes = [*CLASS_GROUPS[re.search(r"\((IS_\w+)\(cn\)", line)[1]], "Seyan'du"]
            continue
        match = row.search(line)
        if not match:
            continue
        condition, flag, rank, giver, place, reward, exp = (part.strip() for part in match.groups())
        if giver == "???":
            continue
        quest = {"giver": GIVERS.get(giver, giver), "location": PLACES.get(place) or one_match(place, area_names) or place}
        kind = "labyrinth" if giver.startswith("Lab ") else "trial" if giver == "Pandium" else "quest"
        if kind == "labyrinth":
            matches = sorted(name for name in area_names if name.startswith(f"{giver}, {place}"))
            full = next((name for name in matches if name.endswith("Gorge")), None)
            quest["location"] = full.split(", ")[1] if full else quest["location"]
        quest.update(kind=kind, rank=int(rank), rankName=ranks[int(rank)]["name"], exp=int(exp),
                     repeatable=condition in spans)
        if condition in spans:
            quest["rankSpan"] = list(spans[condition])
        if reward[0] == "*":
            short = reward[1:]
            quest["reward"] = {"type": "skill", "name": ABILITIES.get(short) or one_match(short, skill_names) or short}
        elif reward == "-":
            quest["reward"] = None
        elif reward == "+1 SP":
            quest["reward"] = {"type": "skill point", "name": "1 skill point"}
        elif reward == "+Arch":
            quest["reward"] = {"type": "class", "name": "Promotion to an arch class"}
        elif kind == "trial":
            quest["reward"] = None
            quest["goal"] = "Reach depth " + reward.split()[-1]
        else:
            quest["reward"] = {"type": "item", "name": reward.lstrip("@")}
        slot = re.match(r"(quest\d)\[\s*(\d+)\]", flag)
        rule = class_rules.get((slot[1], int(slot[2]))) if slot else None
        classes = group_classes if condition == "ars" else rule
        if giver == "Regal":
            haste = ["Mercenary", "Warrior", "Sorcerer", "Seyan'du"]
            classes = haste if reward[0] == "*" else [name for name in ALL_CLASSES if name not in haste]
        if classes:
            quest["classes"] = classes
        if condition in ("nlb", "nrb"):
            quest["rebirth"] = condition == "nrb"
        quest["request"] = find_request(speech, quest, slot) if kind == "quest" else None
        house = next((area for area in areas if re.match(rf"{re.escape(quest['giver'])}'s? House$", area["name"])), None)
        if house:
            quest["map"] = {"x": (house["x1"] + house["x2"]) // 2, "y": (house["y1"] + house["y2"]) // 2}
        quests.append(quest)
    for number, quest in enumerate(quests, 1):
        quest["id"] = number
    return quests


def build_exploration(text, areas):
    names = {area["name"] for area in areas}
    body = function_body(text, "void do_showpoles(")
    poles, rebirth = {}, {}
    for line in body.splitlines():
        if line.lstrip().startswith("//"):
            continue
        match = re.search(r'display_pole\(.*?pole(\w)\[\s*(\d+)\],\s*"([^"]+)",\s*(\d+)\)', line)
        if match:
            name = match[3] if len(match[3]) < 23 else one_match(match[3], names) or match[3]
            poles.setdefault(name, []).append(int(match[4]))
        match = re.search(r'disp_rb_pole\(.*?"([^"]+)"\)', line)
        if match:
            name = match[1] if len(match[1]) < 23 else one_match(match[1], names) or match[1]
            rebirth[name] = rebirth.get(name, 0) + 1
    shrines = re.findall(r'do_char_log\(cn, 1, "([^"%]+?)\\n"\); \}', function_body(text, "void do_showkwai("))
    return {
        "poles": [{"area": name, "exp": values, "rebirthPoles": rebirth.get(name, 0)}
                  for name, values in poles.items()],
        "shrinesOfKwai": shrines,
    }


def build_enchants(defines, helper, effects, two_handed):
    slots = {}
    for key, label in SLOTS.items():
        body = re.search(rf"#define EN_{key}\(n\)\s+\((.*)\)", defines)[1]
        slots.update({int(number): label for number in re.findall(r"n==\s*(\d+)", body)})
    table = function_body(helper, "int use_talisman(")
    gems = {int(number): GEMS[code] for code, number in re.findall(r"case IT_H_(\w\w): r =\s*(\d+);", table)}
    pairs = {}
    for block in re.finditer(r"case\s+(\d+): switch \(r\)\s*\{(.*?)\}", table, re.S):
        for second, number in re.findall(r"case\s+(\d+): r =\s*(\d+);", block[2]):
            pairs.setdefault(int(number), set()).add(tuple(sorted((int(block[1]), int(second)))))
    gods = {92: "Skua", 96: "Kwai", 100: "Gorn", 104: "The Purple One", 108: "Offhand"}
    enchants = []
    for number, effect in sorted(effects.items()):
        enchant = {"id": number, "effect": effect, "slot": slots.get(number, "Any gear")}
        if two_handed[number] != effect:
            enchant["twoHandedEffect"] = two_handed[number]
        if number in pairs:
            (pair,) = pairs[number]
            enchant["gems"] = [gems[gem] for gem in pair]
        else:
            first = max((start for start in gods if start <= number < start + 4), default=None)
            enchant["slot"] = "Offhand" if first == 108 else None
            enchant["source"] = "Offhand enchantment" if first == 108 else f"God enchantment ({gods[first]})" if first else None
        enchants.append(enchant)
    return enchants


def build_item_effects(defines, look, numbers):
    texts = {name: c_string(body) for name, body in macros(defines, "DESC_").items()}
    ids = {name: int(value) for name, value in re.findall(r"^#define\s+(IT_\w+)\s+(\d+)", numbers, re.M)}
    effects, waiting = [], []
    for line in look.splitlines():
        if line.lstrip().startswith("//"):
            continue
        waiting += re.findall(r"case (IT_\w+):", line)
        found = [name for name in re.findall(r"\bDESC_\w+", line) if name != "DESC_O" and not name.startswith("DESC_EN_")]
        comment = re.search(r"//\s*(.+)$", line)
        if waiting and found and not any(name.startswith("IT_CH_") for name in waiting) and "LAME" not in found[0]:
            for constant in waiting:
                effects.append({"itemId": ids[constant], "constant": constant, "effect": texts[found[0]],
                                "serverNote": comment[1].strip() if comment else None,
                                "limitOne": "DESC_O" in line})
        if "break;" in line or found:
            waiting = []
    return sorted(effects, key=lambda effect: effect["itemId"])


def build_tarot(defines, look, numbers):
    texts = {name: c_string(body) for name, body in macros(defines, "DESC_").items()}
    ids = {name: int(value) for name, value in re.findall(r"^#define\s+(IT_CH_\w+)\s+(\d+)", numbers, re.M)}
    uses = dict(re.findall(r"case (IT_CH_\w+):[^;]*?(DESC_\w+)\);", look))
    cards = {}
    for constant, description in uses.items():
        key = constant[6:]
        cards[key] = {"itemId": ids[constant], "effect": texts[description]}
    result = []
    for key, name in TAROT:
        reverse = next(card for card in cards if card.endswith("_R") and key.startswith(card[:-2]))
        result.append({"name": name, "upright": cards[key], "reversed": cards[reverse]})
    return result


def build_contracts(defines):
    missions = {name: c_string(body) for name, body in macros(defines, "MSN_").items()}
    flags = {name: c_string(body).replace("%d", "X").replace("%s", "some") for name, body in macros(defines, "CFL_").items()}
    unique = {}
    for name, body in flags.items():
        if name.startswith("CFL_U_"):
            unique.setdefault(name[6:10], {})[name[11:]] = body
    return {
        "objectives": list(dict.fromkeys(text for name, text in missions.items() if name != "MSN_CN")),
        "positive": [text for name, text in flags.items() if name.startswith("CFL_P_")],
        "negative": [text for name, text in flags.items() if name.startswith("CFL_N_")],
        "unique": [{"name": entry["N"], "drawback": entry["1"], "bonus": entry["2"]} for entry in unique.values()],
    }


def build_dialogue(rows, talk):
    names = {}
    for name, number in re.findall(r"#define (AR_\w+)\s+(\d+)", talk):
        names[int(number)] = name[3:]
    answers = {}
    for row in rows:
        if not row["answer"]:
            continue
        entry = answers.setdefault((row["area"], row["npc"], row["answer"]), {
            "area": names.get(row["area"], str(row["area"])), "npcTemplate": row["npc"] or None, "keywords": [],
            "answer": row["answer"].replace("%s", "{name}").replace("%d", "{number}")})
        words = " ".join(word[1:] for word in row["words"] if len(word) > 1)
        if words not in entry["keywords"]:
            entry["keywords"].append(words)
    return list(answers.values())


def build_formulas(do):
    """Costs the planner needs, checked against the server text so a changed formula stops the build."""
    expected = {
        "attrib_needed": "v * v * v * diff / 20", "hp_needed": "v * diff", "mana_needed": "v * diff",
        "skill_needed": "max(v, v * v * v * diff / 40)",
    }
    for name, formula in expected.items():
        if f"return({formula});" not in function_body(do, f"int {name}("):
            raise ValueError(f"{name} changed in svr_do.c: update build_formulas")
    if "/ (5+hardmode);" not in do:
        raise ValueError("The attribute share of a skill changed in svr_do.c: update build_formulas")
    return {
        "raiseCost": {
            "note": "Exp to raise a value from v to v + 1, with integer division. diff is the character's own difficulty "
                    "for that value, which comes from the class template in tchar.dat.",
            "attribute": expected["attrib_needed"], "hitpoints": expected["hp_needed"],
            "mana": expected["mana_needed"], "skill": expected["skill_needed"],
        },
        "skillFromAttributes": {
            "note": "A skill gains the sum of its three attributes divided by this number.", "normal": 5, "hardmode": 6,
        },
        "notPortedYet": {
            "buffs": "BuffModel.cs", "combat": "CombatModel.cs", "item effects": "ItemEffects.cs",
            "skill groups": "SkillGroups.cs", "tarot cards": "TarotMath.cs", "skill trees": "TreeEffects.cs",
        },
        "missing": ["Starting values, limits and difficulties per class: they are in tchar.dat, not in the code."],
    }


def build_wiki_index(path):
    root = ElementTree.parse(path).getroot()
    space = root.tag.split("}")[0] + "}"
    pages = []
    for page in root.iter(space + "page"):
        revision = page.findall(space + "revision")[-1]
        text = revision.findtext(space + "text") or ""
        title = page.findtext(space + "title")
        prose = re.sub(r"\[\[(?:Category|File|Image):.*?\]\]|<[^>]+>", "", text).strip()
        pages.append({
            "title": title,
            "url": "https://thelastgate.miraheze.org/wiki/" + title.replace(" ", "_"),
            "lastEdited": revision.findtext(space + "timestamp")[:10],
            "categories": re.findall(r"\[\[Category:([^\]|]+)", text),
            "images": len(re.findall(r"\[\[(?:File|Image):", text)),
            "textLength": len(prose),
        })
    return pages


def write(name, source, value):
    path = DATA / f"{name}.json"
    path.write_text(json.dumps({"source": source, "data": value}, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{name}: {len(value)}")


def main():
    options = argparse.ArgumentParser(description=__doc__)
    options.add_argument("--wiki")
    wiki = options.parse_args().wiki
    DATA.mkdir(exist_ok=True)
    defines, helper, do, look = (read(name) for name in ("gendefs.h", "helper.c", "svr_do.c", "look_driver.c"))
    numbers, talk = read("numbers.h"), read("talk.c")

    with tempfile.TemporaryDirectory() as folder:
        tables = {table: dump(source, table, folder) for source, table in [
            ("skill.c", "SKILLS"), ("skill.c", "TREES"), ("skill.c", "CORRUPTORS"), ("skill.c", "STATS"),
            ("area.c", "AREAS"), ("area.c", "WAYPOINTS"), ("talk.c", "DIALOGUE"), ("helper.c", "RANKS"),
            ("helper.c", "CLASSES"), ("helper.c", "ENEMIES"), ("helper.c", "CHALLENGES")]}
        enchant_texts = enchant_effects(defines, folder)

    for area in tables["AREAS"]:
        area["name"] = area["name"].strip()
    skills = [{
        "id": skill["id"], "name": skill["name"], "description": skill["description"],
        "attributes": [ATTRIBUTES[index] for index in skill["attributes"]] if skill["id"] < 50 else [],
        **({"variant": {"name": skill["altName"], "description": skill["altDescription"]}} if skill["altName"] else {}),
    } for skill in tables["SKILLS"]]
    joined = lambda row: (row["line1"] + row["line2"]).strip()
    trees = [{
        "name": (tables["CLASSES"] + ["Contracts"])[tree],
        "nodes": [{"name": row["name"], "effect": joined(row), "icon": row["icon"]}
                  for row in tables["TREES"] if row["tree"] == tree],
    } for tree in range(10)]
    areas = {}
    for area in tables["AREAS"]:
        areas.setdefault(area["name"], []).append([area["x1"], area["y1"], area["x2"], area["y2"]])

    write("quests", "svr_do.c do_questlist", build_quests(do, read("driver.c"), skills, tables["AREAS"], tables["RANKS"]))
    write("exploration", "svr_do.c do_showpoles, do_showkwai", build_exploration(do, tables["AREAS"]))
    write("dialogue", "talk.c know[]", build_dialogue(tables["DIALOGUE"], talk))
    write("skills", "skill.c skilltab[]", skills)
    write("skill_trees", "skill.c sk_tree[]", trees)
    write("corruptors", "skill.c sk_corrupt[]",
          [{"name": row["name"], "effect": joined(row), "icon": row["icon"]} for row in tables["CORRUPTORS"]])
    write("stats", "skill.c metaStats[]", [
        {"name": row["name"].strip(), "unit": row["unit"].strip(), "description": row["description"]}
        for row in tables["STATS"] if row["description"]])
    write("ranks", "helper.c rank_name[], rank2points", tables["RANKS"])
    write("areas", "area.c area[]", [{"name": name, "boxes": boxes} for name, boxes in areas.items()])
    write("waypoints", "area.c waypoint[]", tables["WAYPOINTS"])
    write("enemy_groups", "helper.c npc_class[]", [row for row in tables["ENEMIES"] if row["name"]])
    write("challenges", "helper.c season_challenge[]", tables["CHALLENGES"])
    write("enchants", "gendefs.h DESC_EN_*, EN_*; helper.c use_talisman", build_enchants(defines, helper, *enchant_texts))
    write("item_effects", "look_driver.c; gendefs.h DESC_*; numbers.h IT_*", build_item_effects(defines, look, numbers))
    write("tarot", "look_driver.c; gendefs.h DESC_*", build_tarot(defines, look, numbers))
    write("formulas", "svr_do.c attrib_needed, hp_needed, mana_needed, skill_needed", build_formulas(do))
    write("contracts", "gendefs.h MSN_*, CFL_*", build_contracts(defines))
    if wiki:
        write("wiki_index", "thelastgate.miraheze.org page export", build_wiki_index(wiki))


if __name__ == "__main__":
    sys.exit(main())
