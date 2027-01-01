# The Last Gate companion

A searchable reference for The Last Gate: quests, map, skills, class trees, enchantments, corruptors, tarot, contracts, item effects and NPC answers. The build planner comes next.

## Run the app

It is a plain web app with no build step. Serve this folder and open it:

```sh
python3 -m http.server 8000 --directory companion
```

Then go to http://localhost:8000. Opening `index.html` straight from disk doesn't work, because browsers block its data files there.

After the first visit it works offline. To install it as an app, use the install button in the address bar of Chrome, Chromium, Edge or Brave, on Windows or any Linux distribution. Installing needs `localhost` or an HTTPS address, such as GitHub Pages. In Firefox on Linux it runs as a normal page.

| File | Holds |
|---|---|
| `model.js` | Links the data together (quests to places, skills to teachers) and searches it. No page code, so Node can test it |
| `app.js`, `atlas.js` | The pages, and the map |
| `progress.js` | Characters and the quests each has finished, saved in the browser (`localStorage`). They can be saved to a file and loaded on another device. Quests are saved by a key made from their giver and reward, so adding quests doesn't move the checks |
| `sw.js` | The offline copy. A new file the app loads has to be added to its list |
| `icons/`, `data/sprites.json` | Sprites packed from `Resources/Gfx Compiler/gfx` by `tools/build_icons.py` (needs Pillow) |
| `fonts/` | Pixelify Sans and Alegreya Sans, under the SIL Open Font License |

## Data

`data/*.json` is generated, all but `community.json` and `wiki_index.json` from the server source in this repository. Don't edit it by hand. Each file has a `source` that names where its `data` came from.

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
| `community.json` | LazyMap, map notes a community member shared on the game's Discord (quest givers, quest items, keys, doors, poles, routes), a player's candle and spike solutions, and items inspected in the Godot client with their exact stats. Player notes aren't checked against the server, and the app says so |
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
python3 companion/tools/build_icons.py                      # after enchants, trees, corruptors or tarot change
python3 companion/tools/build_community.py <TLGNotes file> <TLGSeenItems file> 'Resources/Gfx Compiler/gfx'   # after build_icons.py
python3 -m unittest discover -s companion/tools -p 'test_*.py'
node --test companion/tools/*.test.mjs
```
