// Turns the data files into linked records. No DOM here, so tests can run it in Node.

export const TABLES = ['areas', 'challenges', 'community', 'contracts', 'corruptors', 'dialogue', 'enchants', 'enemy_groups',
  'exploration', 'item_effects', 'quests', 'ranks', 'skill_trees', 'skills', 'sprites', 'stats', 'tarot', 'waypoints',
  'wiki_index'];

const TOPICS = {
  GENERAL: 'General knowledge', LYNBOR: 'Lynbore', THIEF1: 'Thieves House', THIEF2: 'Thieves House, back rooms',
  PARK: 'Lynbore Park', TOMB: 'Cursed Tomb', LIBRY: 'Lynbore Library', JOE: "Joe's House", OUTLAW: 'Templar Outlaws',
  SKLORD: 'Skeleton Lord', CASTLE: 'Haunted Castle', DOORS: 'Dungeon of Doors', MINE1: 'Lynbore Mines',
  STONE: 'Sword in the stone', LIPOT: 'Potion of Life', HEDGE: 'Hedge Maze', MMAZE: 'Magic Maze',
  WOODS: 'Weeping Woods', ARGHA: 'Argha and the bandits', ASTON: 'Aston', PURPLE: 'Temple of The Purple One',
  ARACH: 'Aston Park and the tulip', MANSION: "Butler's Mansion", BELL: 'Abandoned Bell House', WEBBED: 'Webbed Bush',
  MINE2: 'Aston Mines, level 2', PENITN: 'Astonia Penitentiary', GROLMLB: 'Grolm Laboratory',
  HERMIT: "The Mad Hermit's House", LAKEBED: 'Lavender Lakebed', SEWER1: 'Underground, level 1',
  SEWER2: 'Underground, level 2', SEWER3: 'Underground, level 3', GARG: 'Gargoyle Nest', FOREST: 'Strange Forest',
  STHOLD: 'Black Stronghold', CANYON: 'Forgotten Canyon', PASS: 'Jagged Pass', ARCHIVE: 'Abandoned Archives',
  MINE3: 'Aston Mines, level 3', SWAMP: 'Southern Swamp', MOUNT: 'Northern Mountains', DIAMOND: 'Huge diamond ring',
  HERBS: 'Underground herbs', TARGE: 'Royal Targe', CASINO: 'Casino', OSIRIS: 'Temple of Osiris',
  LABYRINTH: 'The Labyrinth', LAB_LIZARD: 'Lab II, Lizard Gorge', LAB_KNIGHT: 'Lab V, Knight Gorge',
  LAB_RIDDLE1: 'Lab IX riddles', LAB_RIDDLE2: 'Lab IX riddles', LAB_RIDDLE3: 'Lab IX riddles',
  LAB_RIDDLE4: 'Lab IX riddles', LAB_RIDDLE5: 'Lab IX riddles',
};

export const slug = text => text.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const bare = text => text.toLowerCase().replace(/^the /, '').trim();
export const talismanSprite = id => id === 91 ? 5872 : id > 78 ? 5872 + id - 78 : 5655 + id;

export function areaKind(name) {
  if (/^Lab /.test(name)) return 'lab';
  if (/House$|'s House|Shop|Bank|Tavern|Guardhouse|Library|Abode|Blacksmith|Realty|Hovel|Hut$/.test(name)) return 'house';
  if (/^(Aston|Lynbore|Neiseer|Settlement|Hidden Village)$|Street|Avenue|Lane|Road|Way$|South End|Temple of|Crescent|Alley|Court$|Crossing$|^Pier$/.test(name)) return 'town';
  if (/Forest|Woods|Meadow|Farms|Park|Jungle|Valley|Swamp|Desert|Shore|Bog|Prairie|Rivers?$|Lake$|Tundra|Mountains|Canyon|Weald|Plains|Thicket|Outset|Bend|Bush|Oasis|Island|Ridge|Peak|Edge of/.test(name)) return 'wild';
  return 'deep';
}

export function buildModel(tables) {
  const model = { ...tables };
  const areaSize = area => area.boxes.reduce((sum, [x1, y1, x2, y2]) => sum + (x2 - x1 + 1) * (y2 - y1 + 1), 0);
  model.areas = tables.areas.map(area => ({
    ...area, slug: slug(area.name), kind: areaKind(area.name), size: areaSize(area), quests: [], mentions: [], waypoints: [], marks: [], poles: null,
  })).sort((a, b) => a.name.localeCompare(b.name));
  const byBare = new Map(model.areas.map(area => [bare(area.name), area]));
  const areaBySlug = new Map(model.areas.map(area => [area.slug, area]));
  model.area = name => byBare.get(bare(name)) || areaBySlug.get(name);

  // Word-bounded and longest first, so "Ice Gargoyle Nest" wins over "Gargoyle Nest".
  // One-word street and park names match ordinary speech too often to count as a mention.
  const names = model.areas.filter(area => bare(area.name).includes(' ') || area.size > 3000)
    .sort((a, b) => bare(b.name).length - bare(a.name).length);
  const mentioned = text => {
    let rest = ` ${text.toLowerCase().replace(/[^a-z']+/g, ' ')} `;
    const found = [];
    for (const area of names) {
      const words = ` ${bare(area.name).replace(/[^a-z']+/g, ' ').trim()} `;
      if (rest.includes(words)) { found.push(area); rest = rest.replaceAll(words, ' | '); }
    }
    return found;
  };

  // Quest ids count the quests in order, so a new quest shifts them. Saved progress needs a key that stays put.
  const keysUsed = new Map();
  const questKey = quest => {
    const base = slug([quest.giver, quest.goal, quest.reward?.name].filter(Boolean).join(' '));
    const count = (keysUsed.get(base) || 0) + 1;
    keysUsed.set(base, count);
    return count > 1 ? `${base}-${count}` : base;
  };
  model.quests = tables.quests.map(quest => {
    const place = quest.kind === 'labyrinth' ? model.area(`${quest.giver}, ${quest.location}`) : model.area(quest.location);
    const mentions = quest.request ? mentioned(quest.request).filter(area => area !== place) : [];
    const entry = { ...quest, key: questKey(quest), area: place || null, mentions };
    place?.quests.push(entry);
    mentions.forEach(area => area.mentions.push(entry));
    return entry;
  });
  model.quest = id => model.quests.find(quest => quest.id === id);

  for (const pole of tables.exploration.poles) {
    const area = model.area(pole.area);
    if (area) area.poles = pole;
  }
  model.waypoints = tables.waypoints.map(point => {
    const inside = model.areas.filter(area => area.boxes.some(([x1, y1, x2, y2]) =>
      point.x >= x1 && point.x <= x2 && point.y >= y1 && point.y <= y2)).sort((a, b) => a.size - b.size);
    const entry = { ...point, area: inside[0] || null };
    inside.forEach(area => area.waypoints.push(entry));
    return entry;
  });

  const smallest = (x, y) => model.areas.filter(area => area.boxes.some(([x1, y1, x2, y2]) =>
    x >= x1 && x <= x2 && y >= y1 && y <= y2)).sort((a, b) => a.size - b.size)[0];
  const place = (mark, x = mark.x, y = mark.y) => {
    mark.area = smallest(x, y) || null;
    mark.area?.marks.push(mark);
    return mark;
  };
  const notes = tables.community;
  model.marks = notes.markers.map(mark => place({ ...mark }));
  model.givers = notes.givers.map(giver => {
    const label = giver.wants ? `${giver.giver} wants: ${giver.wants}` : giver.giver;
    const entry = place({ ...giver, kind: 'giver', label });
    model.quests.filter(quest => quest.giver === giver.giver).forEach(quest => { quest.tip = entry; });
    return entry;
  });
  model.paths = notes.paths.map(path => place({ ...path, kind: 'route' }, path.lines[0][0], path.lines[0][1]));
  const words = text => text.toLowerCase().replace(/^the /, '').replace(/['’]s?\b/g, '').replace(/[^a-z]+/g, ' ').trim();
  for (const giver of model.givers) {
    giver.found = giver.wants ? model.marks.filter(mark => mark.kind === 'item' && words(mark.label) === words(giver.wants)) : [];
  }
  model.items = notes.items.map(item => ({ ...item, slug: slug(item.name) }));
  model.puzzles = notes.puzzles;

  const wiki = new Map(tables.wiki_index.filter(page => page.textLength > 20 || page.images).map(page => [bare(page.title), page]));
  model.wiki = name => wiki.get(bare(name)) || wiki.get(bare(name.split(',')[0]));
  model.skills = tables.skills.map(skill => ({
    ...skill, slug: slug(skill.name),
    teachers: model.quests.filter(quest => quest.reward?.type === 'skill' && quest.reward.name === skill.name),
  }));
  model.trees = tables.skill_trees.map(tree => ({ ...tree, slug: slug(tree.name) }));
  const topics = new Map();
  for (const answer of tables.dialogue) {
    const name = TOPICS[answer.area] || answer.area;
    if (!topics.has(name)) topics.set(name, []);
    topics.get(name).push(answer);
  }
  model.topics = [...topics].map(([name, answers]) => ({ name, slug: slug(name), answers }));
  model.index = buildIndex(model);
  return model;
}

export function questTitle(quest) {
  if (quest.kind === 'labyrinth') return `${quest.giver}, ${quest.location}`;
  return quest.goal ? `${quest.giver}: ${quest.goal.toLowerCase()}` : quest.giver;
}

function buildIndex(model) {
  const rows = [];
  const add = (type, title, text, href) => rows.push({ type, title, text: text || '', href, low: title.toLowerCase(), body: (text || '').toLowerCase() });
  for (const quest of model.quests) {
    add(quest.kind === 'labyrinth' ? 'Labyrinth' : 'Quest', questTitle(quest),
      [quest.location, quest.reward?.name, quest.request?.replaceAll('{name}', 'adventurer')].filter(Boolean).join('. '), `#quest-${quest.id}`);
  }
  for (const area of model.areas) add('Area', area.name, '', `#area-${area.slug}`);
  for (const skill of model.skills) add('Skill', skill.name, skill.description, `#skill-${skill.slug}`);
  for (const tree of model.trees) for (const node of tree.nodes) add(`${tree.name} tree`, node.name, node.effect, `#tree-${tree.slug}`);
  for (const enchant of model.enchants) add('Enchantment', enchant.effect, (enchant.gems || []).join(' + '), `#enchant-${enchant.id}`);
  for (const row of model.corruptors) add('Corruptor', row.name, row.effect, `#corruptor-${slug(row.name)}`);
  for (const card of model.tarot) add('Tarot card', card.name, `${card.upright.effect} ${card.reversed.effect}`, `#tarot-${slug(card.name)}`);
  for (const item of model.item_effects) if (item.serverNote) add('Item effect', item.serverNote, item.effect, `#item-${item.itemId}`);
  for (const topic of model.topics) for (const answer of topic.answers) add('NPC answer', answer.keywords[0], answer.answer, `#talk-${topic.slug}`);
  for (const item of model.items) add('Item', item.name, [item.description, ...item.stats.map(stat => stat.name)].join(' '), `#gear-${item.slug}`);
  for (const mark of model.marks) if (mark.area && /[a-z]{3}/i.test(mark.label)) add('Map note', mark.label, mark.area.name, `#area-${mark.area.slug}`);
  for (const giver of model.givers) if (giver.area && giver.wants) add('Map note', giver.label, giver.area.name, `#area-${giver.area.slug}`);
  for (const puzzle of model.puzzles) add('Puzzle', puzzle.name, 'solution Tower Abyss', '#puzzles');
  for (const stat of model.stats) add('Stat', stat.name, stat.description, '#ranks');
  for (const mod of model.contracts.unique) add('Contract', `Contract ${mod.name}`, `${mod.drawback} ${mod.bonus}`, '#contracts');
  return rows;
}

export function search(index, query, limit = 30) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const phrase = words.join(' ');
  const scored = [];
  for (const row of index) {
    if (!words.every(word => row.low.includes(word) || row.body.includes(word))) continue;
    const inTitle = words.filter(word => row.low.includes(word)).length / words.length;
    const score = (row.low === phrase ? 100 : 0) + (row.low.startsWith(phrase) ? 40 : 0) + inTitle * 30 - row.low.length / 50;
    scored.push({ row, score });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map(entry => entry.row);
}

export function mixGems(enchants, first, second) {
  const wanted = [first, second].sort().join();
  return enchants.find(enchant => enchant.gems && [...enchant.gems].sort().join() === wanted);
}
