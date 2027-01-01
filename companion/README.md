# The Last Gate companion

A searchable reference and build planner for The Last Gate. This folder holds the game data; the app comes next.

## Data

`data/*.json` is generated from the server source in this repository. Don't edit it by hand. Each file has a `source` that names where its `data` came from.

| File | Holds |
|---|---|
| `quests.json` | Every quest and labyrinth in the in-game quest list: giver, place, rank, exp, reward, who can do it, and what the giver asks for |
| `exploration.json` | Exploration poles with their exp, and the shrines of Kwai |
| `dialogue.json` | What NPCs answer, with the keywords that trigger each answer |
| `skills.json`, `skill_trees.json`, `corruptors.json` | Skills, the nine class trees plus the contract tree, and corruptors |
| `enchants.json`, `tarot.json`, `item_effects.json` | Talisman enchantments with their gem pairs, tarot cards, and the special effects of unique items |
| `contracts.json`, `challenges.json`, `ranks.json`, `stats.json` | Contract objectives and modifiers, season challenges, ranks with their exp, and stat descriptions |
| `areas.json`, `waypoints.json`, `enemy_groups.json` | Named areas with map coordinates, waypoints, and enemy group names |
| `formulas.json` | The raise costs the planner needs, and the Godot client files (`src/TheLastGate.Rules/`) that hold the rest |
| `wiki_index.json` | Titles, links and edit dates of the community wiki's pages. Its text isn't copied, because its licence isn't confirmed. |

## What is missing

- **Items, monsters and the map.** `Source/Server/.dat` holds an old version of these files that the current code can't read. Item names, stats, drops and monster stats need the live `titem.dat`, `tchar.dat` and `map.dat`. Until then `item_effects.json` has item numbers without names.
- **Class starting values and limits**, which the planner needs. They are in `tchar.dat` too.
- Repeatable quests from Garna, Gene and Rose, and the Ratling quest, have no request text in the code.

## Rebuild

Needs Python 3 and gcc.

```sh
python3 companion/tools/build_data.py
python3 companion/tools/build_data.py --wiki <export.xml>   # also refreshes the wiki index
python3 -m unittest discover -s companion/tools -p 'test_*.py'
```
