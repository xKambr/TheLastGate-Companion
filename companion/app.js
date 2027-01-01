import { TABLES, buildModel, mixGems, questTitle, search, slug, talismanSprite } from './model.js';
import { NAME_LENGTH, Progress } from './progress.js';
import { MARKS, drawAtlas } from './atlas.js';

const $ = id => document.getElementById(id);
const main = $('main');
const esc = value => String(value ?? '').replace(/[&<>"']/g, mark => `&#${mark.charCodeAt(0)};`);
const number = value => value.toLocaleString('en');
const speech = text => esc(text).replaceAll('{name}', 'adventurer').replaceAll('{number}', 'some');
const GROUPS = { World: ['quests', 'map', 'puzzles', 'talk'], Builds: ['skills', 'trees', 'enchants', 'corruptors', 'tarot', 'contracts'], Reference: ['items', 'ranks'] };
const SECTIONS = [
  ['quests', 'Quests', 'Who wants what, and the reward'], ['map', 'Map', 'Named areas and waypoints'],
  ['skills', 'Skills', 'What each does and who teaches it'], ['trees', 'Class trees', 'Every node of every tree'],
  ['enchants', 'Enchants', 'Gem pairs and their effect'], ['corruptors', 'Corruptors', 'Effects you can corrupt with'],
  ['tarot', 'Tarot', 'Upright and reversed cards'], ['contracts', 'Contracts', 'Objectives and modifiers'],
  ['items', 'Items', 'Inspected gear and special effects'], ['puzzles', 'Puzzles', 'Candle and spike floors'], ['talk', 'NPC answers', 'What to ask and what they say'],
  ['ranks', 'Ranks and stats', 'Exp needed, poles and stats'],
];
const CLASSES = ['Templar', 'Mercenary', 'Harakim', "Seyan'du", 'Arch-Templar', 'Skald', 'Warrior', 'Sorcerer', 'Summoner',
  'Arch-Harakim', 'Braver', 'Lycanthrope'];
let model, sprites, progress, pendingKey = null;
const kept = { quests: { text: '', cls: '', from: '', kind: '', left: false }, enchant: { slot: '', text: '' }, gems: ['Ruby', 'Topaz'], hidden: new Set() };

const sprite = id => {
  const index = sprites.get(id);
  return index === undefined ? '' : `<span class="sprite" style="background-position:${-(index % 16) * 32}px ${-Math.floor(index / 16) * 32}px"></span>`;
};
const areaLink = area => `<a href="#area-${area.slug}">${esc(area.name)}</a>`;
const wikiLink = name => {
  const page = model.wiki(name);
  return page ? `<p><a href="${esc(page.url)}">${esc(page.title)} on the wiki</a> <span class="soft">edited ${esc(page.lastEdited)}</span></p>` : '';
};
const options = (list, chosen) => list.map(([value, label]) =>
  `<option value="${esc(value)}"${String(value) === String(chosen) ? ' selected' : ''}>${esc(label)}</option>`).join('');
const card = (id, icon, title, body, extra = '') =>
  `<article class="card" id="${id}">${icon}<div><h3>${title}</h3>${body}${extra}</div></article>`;

const LAZY = '<p class="source">From LazyMap, map notes a community member shared on the Discord. Not checked against the server.</p>';
const tipBox = tip => tip ? `<div class="tip"><h3>Player notes on ${esc(tip.giver)}</h3>
  ${tip.wants ? `<p>Wants: <b>${esc(tip.wants)}</b>${tip.found.length ? `, marked in ${tip.found.map(mark => areaLink(mark.area)).join(' and ')}` : ''}</p>` : ''}
  ${(tip.rewards || []).map(row => `<p>Reward: <b>${esc(row.reward)}</b>${row.place ? ` <span class="soft">(${esc(row.place)})</span>` : ''}</p>`).join('')}${LAZY}</div>` : '';

function home() {
  main.innerHTML = `<div class="hero"><div><h1>The&nbsp;Last&nbsp;Gate companion</h1>
    <p>Look up quests, places, skills and enchantments. Search above, or press <b>/</b> from any page.</p>
    <p class="soft">Full item stats, monsters and the build planner are still to come.</p></div>
    <div id="atlas"></div></div>
    <div class="doors">${SECTIONS.map(([id, name, about]) => `<a href="#${id}"><b>${name}</b>${about}</a>`).join('')}</div>`;
  drawAtlas($('atlas'), model, { still: true, onPick: pick => { location.hash = `area-${pick}`; } });
}

function questRows() {
  const { text, cls, from, kind, left } = kept.quests, low = text.toLowerCase();
  return model.quests.filter(quest =>
    (!cls || !quest.classes || quest.classes.includes(cls)) && (!kind || (kind === 'repeat' ? quest.repeatable : quest.kind === kind)) &&
    (!left || !progress.isDone(quest.key)) && (from === '' || quest.rank === Number(from)) &&
    (!low || [questTitle(quest), quest.location, quest.reward?.name, quest.request].join(' ').toLowerCase().includes(low)));
}

const checkbox = (quest, id, text = '') => `<label class="done" title="Done"><input type="checkbox" id="${id}-${quest.id}" data-key="${esc(quest.key)}"${progress.isDone(quest.key) ? ' checked' : ''}${text ? '' : ` aria-label="${esc(questTitle(quest))} done"`}>${text}</label>`;

// An embedded page can't start a download, so the preview offers loading only.
const canDownload = self === top;
const fileButtons = saved => `<div class="files">${saved ? (canDownload ? '<button type="button" id="c-save">Save to file</button>' : '<span class="soft">Saving to a file works in the app, not in this preview.</span>') : ''}
  <button type="button" id="c-load">Load from file</button><input type="file" id="c-file" accept=".json,application/json" hidden aria-label="Progress file"><span id="c-told" role="status"></span></div>`;

function characterBar() {
  const current = progress.current;
  const mine = model.quests.filter(quest => !current?.cls || !quest.classes || quest.classes.includes(current.cls));
  const done = mine.filter(quest => progress.isDone(quest.key)).length;
  const form = `<form id="c-form" class="filters"${current ? ' hidden' : ''}><label class="wide">Character name<input id="c-name" maxlength="${NAME_LENGTH}" autocomplete="off" required></label>
    <label>Class<select id="c-cls">${options([['', 'Not set'], ...CLASSES.map(name => [name, name])], '')}</select></label>
    <button>Add character</button>${current ? '<button type="button" id="c-cancel">Cancel</button>' : ''}<p id="c-error" role="alert"></p></form>`;
  const notice = progress.saves ? '' : '<p role="alert">This browser isn’t saving, so your checks will be gone when you close the page. Private windows often do this.</p>';
  if (!current) return `<h2>Track your quests</h2><p>Add a character to check off quests as you finish them. It stays on this device.</p>${form}${fileButtons(false)}${notice}`;
  return `<div class="filters" id="c-bar"><label class="wide">Character<select id="c-pick">${options(progress.characters.map(entry => [entry.id, entry.cls ? `${entry.name}, ${entry.cls}` : entry.name]), current.id)}</select></label>
    <button type="button" id="c-add">Add another</button><button type="button" id="c-remove">Remove</button></div>
    <div id="c-sure" class="filters" hidden><p>Remove ${esc(current.name)} and their ${current.done.length} checked quests?</p><button type="button" id="c-yes">Remove ${esc(current.name)}</button><button type="button" id="c-no">Keep</button></div>
    ${form}<label for="c-meter"><b>${done} of ${mine.length}</b> quests done${current.cls ? ` for ${esc(current.cls)}` : ''}</label><progress id="c-meter" max="${mine.length}" value="${done}"></progress>
    <label class="done"><input type="checkbox" id="c-left"${kept.quests.left ? ' checked' : ''}> Hide finished quests</label>${fileButtons(true)}${notice}`;
}

// Draws the bar and keeps it working; `changed` runs after another character is picked, added or removed.
function setUpCharacters(changed) {
  const bar = $('characters');
  const on = (id, kind, act) => $(id)?.addEventListener(kind, act);
  const draw = () => {
    bar.innerHTML = characterBar();
    const open = (show, hide) => { show.forEach(id => { $(id).hidden = false; }); hide.forEach(id => { $(id).hidden = true; }); };
    on('c-pick', 'change', event => { progress.choose(event.target.value); switched(); $('c-pick').focus(); });
    on('c-add', 'click', () => { open(['c-form'], ['c-bar']); $('c-name').focus(); });
    on('c-cancel', 'click', () => { open(['c-bar'], ['c-form']); $('c-add').focus(); });
    on('c-remove', 'click', () => { open(['c-sure'], ['c-bar']); $('c-no').focus(); });
    on('c-no', 'click', () => { open(['c-bar'], ['c-sure']); $('c-remove').focus(); });
    on('c-yes', 'click', () => { progress.remove(progress.current.id); switched(); });
    on('c-left', 'change', event => { kept.quests.left = event.target.checked; changed(); });
    on('c-save', 'click', () => {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([progress.toFile()], { type: 'application/json' }));
      link.download = 'last-gate-characters.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    });
    on('c-load', 'click', () => $('c-file').click());
    on('c-file', 'change', async event => {
      const [file] = event.target.files;
      if (!file) return;
      let told;
      try {
        const names = progress.fromFile(await file.text());
        switched();
        told = names.length ? `Loaded ${names.join(', ')}.` : 'That file has no characters in it.';
      } catch {
        event.target.value = '';
        told = 'That isn’t a progress file from this app. Nothing was changed.';
      }
      $('c-told').textContent = told;
    });
    on('c-form', 'submit', event => {
      event.preventDefault();
      const problem = progress.add($('c-name').value, $('c-cls').value);
      if (problem) { $('c-error').textContent = problem; return; }
      if (pendingKey) progress.mark(pendingKey, true);
      pendingKey = null;
      navigator.storage?.persist?.().catch(() => {});
      switched();
    });
  };
  const switched = () => { kept.quests.cls = progress.current?.cls || ''; draw(); changed(); };
  draw();
  return draw;
}

function questDetail(quest) {
  const reward = quest.reward ? `${esc(quest.reward.name)}${quest.reward.type === 'item' ? '' : ` <span class="soft">(${esc(quest.reward.type)})</span>`}` : 'Exp only';
  return `<div class="panel"><h2>${esc(questTitle(quest))}</h2>
    ${checkbox(quest, 'mark', progress.current ? ` Done by ${esc(progress.current.name)}` : ' Done')}
    ${quest.request ? `<blockquote>“${speech(quest.request)}”</blockquote>` : '<p class="soft">The game code has no request text for this one.</p>'}
    ${tipBox(quest.tip)}
    <dl><dt>Place</dt><dd>${quest.area ? areaLink(quest.area) : esc(quest.location)}</dd>
    <dt>Listed at</dt><dd>${esc(quest.rankName)}</dd>
    ${quest.rankSpan ? `<dt>Shown for</dt><dd>${esc(model.ranks[quest.rankSpan[0]].name)} to ${esc(model.ranks[quest.rankSpan[1]].name)}</dd>` : ''}
    <dt>Reward</dt><dd>${reward}</dd>${quest.exp ? `<dt>Exp</dt><dd>${number(quest.exp)}${quest.repeatable ? ' each time' : ''}</dd>` : ''}
    ${quest.classes ? `<dt>Classes</dt><dd>${quest.classes.map(esc).join(', ')}</dd>` : ''}
    ${'rebirth' in quest ? `<dt>Rebirth</dt><dd>${quest.rebirth ? 'After rebirth' : 'Before rebirth'}</dd>` : ''}
    ${quest.mentions.length ? `<dt>Mentions</dt><dd>${quest.mentions.map(areaLink).join(', ')}</dd>` : ''}</dl>
    ${quest.kind === 'labyrinth' ? wikiLink(quest.giver.replace(/[IVX]+$/, roman => ({ I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12, XIII: 13, XIV: 14, XV: 15, XVI: 16, XVII: 17, XVIII: 18, XIX: 19, XX: 20 })[roman])) : ''}</div>`;
}

function quests(chosen) {
  const filter = kept.quests;
  main.innerHTML = `<h1>Quests</h1><section class="panel" id="characters" aria-label="Your characters"></section><div class="filters">
    <label class="wide">Find<input id="q-text" type="search" value="${esc(filter.text)}" placeholder="Giver, place or reward"></label>
    <label>Class<select id="q-cls">${options([['', 'Any class'], ...CLASSES.map(name => [name, name])], filter.cls)}</select></label>
    <label>Rank<select id="q-from">${options([['', 'Any rank'], ...model.ranks.map(rank => [rank.rank, rank.name])], filter.from)}</select></label>
    <label>Kind<select id="q-kind">${options([['', 'Everything'], ['quest', 'Quests'], ['labyrinth', 'Labyrinth'], ['trial', "Archon's Trial"], ['repeat', 'Repeatable']], filter.kind)}</select></label></div>
    <div class="split"><div id="q-list"></div><aside class="side" id="q-side"></aside></div>`;
  const draw = () => {
    const found = questRows(), groups = Map.groupBy ? Map.groupBy(found, quest => quest.rankName) : found.reduce((map, quest) => map.set(quest.rankName, [...(map.get(quest.rankName) || []), quest]), new Map());
    $('q-list').innerHTML = `<p class="count">${found.length} of ${model.quests.length} entries</p>` + [...groups].map(([rank, list]) =>
      `<h2>${esc(rank)}</h2><ul class="rows">${list.map(quest => `<li${progress.isDone(quest.key) ? ' class="finished"' : ''}>${checkbox(quest, 'row')}<a href="#quest-${quest.id}"${quest.id === chosen ? ' aria-current="true"' : ''}>
        <span><b>${esc(quest.goal || quest.giver)}</b><small>${esc(quest.goal ? quest.giver : quest.location)}</small></span>
        <span class="mid">${quest.reward ? esc(quest.reward.name) : 'Exp only'}${quest.repeatable ? '<small>Repeatable</small>' : quest.rebirth ? '<small>After rebirth</small>' : ''}</span>
        <span class="end">${quest.exp ? number(quest.exp) + ' exp' : ''}</span></a></li>`).join('')}</ul>`).join('');
  };
  for (const key of ['text', 'cls', 'from', 'kind']) $(`q-${key}`).addEventListener('input', event => { filter[key] = event.target.value; draw(); });
  const side = () => { $('q-side').innerHTML = chosen ? questDetail(model.quest(chosen)) : '<div class="panel"><h2>Pick a quest</h2><p>You’ll see what the giver says, the places they mention and which classes can take it.</p></div>'; };
  const redraw = () => { $('q-cls').value = filter.cls; draw(); side(); };
  const drawBar = setUpCharacters(redraw);
  draw();
  side();
  main.querySelector('.split').addEventListener('change', event => {
    const { key } = event.target.dataset, { id, checked } = event.target;
    if (!key) return;
    if (!progress.current) {
      event.target.checked = false;
      pendingKey = key;
      $('characters').scrollIntoView({ block: 'center' });
      $('c-error').textContent = 'Add your character first, and this quest will be checked off for them.';
      $('c-name').focus({ preventScroll: true });
      return;
    }
    const boxes = [...$('q-list').querySelectorAll('input')], next = boxes[boxes.indexOf(event.target) + 1]?.id;
    progress.mark(key, checked);
    drawBar(); draw(); side();
    ($(id) || $(next))?.focus({ preventScroll: true });
  });
}

function areaNotes(area) {
  const groups = Object.entries(MARKS).map(([kind, [name, colour]]) => [name, colour, [...area.marks].filter(mark => mark.kind === kind)]).filter(group => group[2].length);
  if (!groups.length) return '';
  return `<h3>Player notes</h3><ul class="plain">${groups.map(([name, , marks]) => {
    const labels = [...new Set(marks.map(mark => mark.label).filter(Boolean))];
    return `<li>${esc(name)}: ${labels.length ? labels.map(esc).join('; ') : marks.length}</li>`;
  }).join('')}</ul>${LAZY}`;
}

function areaDetail(area) {
  const list = items => `<ul class="plain">${items.map(quest => `<li><a href="#quest-${quest.id}">${esc(questTitle(quest))}</a> <span class="soft">${esc(quest.rankName)}${progress.isDone(quest.key) ? ', done' : ''}</span></li>`).join('')}</ul>`;
  const [x1, y1, x2, y2] = area.boxes[0];
  const houses = model.quests.filter(quest => quest.map && quest.area !== area && area.name.startsWith(quest.giver));
  return `<div class="panel"><h2>${esc(area.name)}</h2>
    <p class="soft">Around ${Math.round((x1 + x2) / 2)}, ${Math.round((y1 + y2) / 2)} in game coordinates</p>
    ${area.quests.length ? `<h3>Quests here</h3>${list(area.quests)}` : ''}
    ${houses.length ? `<h3>Lives here</h3>${list(houses)}` : ''}
    ${area.mentions.length ? `<h3>Quests that mention it</h3>${list(area.mentions)}` : ''}
    ${area.poles ? `<h3>Exploration poles</h3><p>${area.poles.exp.length} for about ${[...new Set(area.poles.exp)].map(number).join(', ')} exp${area.poles.rebirthPoles ? `, and ${area.poles.rebirthPoles} more after rebirth` : ''}</p>` : ''}
    ${area.waypoints.length ? `<h3>Waypoints</h3><ul class="plain">${area.waypoints.map(point => `<li>${esc(point.name)}</li>`).join('')}</ul>` : ''}
    ${areaNotes(area)}${wikiLink(area.name)}</div>`;
}

function map(chosen) {
  const area = chosen && model.area(chosen);
  main.innerHTML = `<h1>Map</h1><div class="filters"><label class="wide">Go to<input id="m-find" list="m-names" placeholder="Type an area name" value="${esc(area?.name)}"><datalist id="m-names">${model.areas.map(entry => `<option value="${esc(entry.name)}">`).join('')}</datalist></label></div>
    <div class="split"><div><div id="atlas"></div>
    <p class="key"><span><i class="town"></i>Town</span><span><i class="house"></i>House or shop</span><span><i class="wild"></i>Wilds</span><span><i class="deep"></i>Dungeon</span><span><i class="lab"></i>Labyrinth</span><span><i class="way"></i>Waypoint</span></p>
    <fieldset class="layers" aria-label="Player notes to show">${Object.entries(MARKS).map(([kind, [name, colour]]) =>
      `<label><input type="checkbox" id="layer-${kind}" value="${kind}"${kept.hidden.has(kind) ? '' : ' checked'}><i style="background:${colour}"></i>${esc(name)}</label>`).join('')}</fieldset>
    <p class="source">These marks come from LazyMap, map notes a community member shared on the Discord, and show once you zoom in.</p>
    <p class="soft">Drawn from the area boundaries in the game code. Dungeons sit beside the towns here because that is where the game stores them. Drag to move, scroll or pinch to zoom.</p></div>
    <aside class="side">${area ? areaDetail(area) : `<div class="panel"><h2>Waypoints</h2><ul class="plain">${model.waypoints.map(point => `<li>${point.area ? `<a href="#area-${point.area.slug}">${esc(point.name)}</a>` : esc(point.name)}</li>`).join('')}</ul></div>`}</aside></div>`;
  const atlas = drawAtlas($('atlas'), model, { focus: area || null, hidden: kept.hidden, onPick: pick => { location.hash = `area-${pick}`; } });
  main.querySelectorAll('.layers input').forEach(box => box.addEventListener('change', () => {
    if (box.checked) kept.hidden.delete(box.value); else kept.hidden.add(box.value);
    atlas.repaint();
  }));
  $('m-find').addEventListener('change', event => {
    const found = model.area(event.target.value) || model.areas.find(entry => entry.name.toLowerCase().includes(event.target.value.toLowerCase()));
    if (event.target.value && found) location.hash = `area-${found.slug}`;
  });
}

function skills() {
  main.innerHTML = `<h1>Skills</h1><div class="cards">${model.skills.map(skill => card(`skill-${skill.slug}`, '', esc(skill.name),
    `<p>${esc(skill.description)}</p>`,
    (skill.attributes.length ? `<p class="teal">${skill.attributes.map(esc).join(', ')}</p>` : '') +
    (skill.variant ? `<p><b>${esc(skill.variant.name)}:</b> ${esc(skill.variant.description)}</p>` : '') +
    (skill.teachers.length ? `<p class="soft">Taught by ${skill.teachers.map(quest => `<a href="#quest-${quest.id}">${esc(quest.giver)}</a>`).join(', ')}</p>` : ''))).join('')}</div>`;
}

function trees(chosen) {
  const tree = model.trees.find(entry => entry.slug === chosen) || model.trees[0];
  main.innerHTML = `<h1>Class trees</h1><div class="tabs">${model.trees.map(entry =>
    `<a href="#tree-${entry.slug}"${entry === tree ? ' aria-current="true"' : ''}>${esc(entry.name)}</a>`).join('')}</div>
    <h2>${esc(tree.name)}</h2><div class="cards">${tree.nodes.map(entry => `<div class="node">${sprite(entry.icon)}<div><h3>${esc(entry.name)}</h3><p>${esc(entry.effect)}</p></div></div>`).join('')}</div>`;
}

function enchants() {
  const gems = [...new Set(model.enchants.flatMap(entry => entry.gems || []))];
  const slots = [...new Set(model.enchants.filter(entry => entry.gems).map(entry => entry.slot))];
  const order = [...gems];
  const show = entry => card(`enchant-${entry.id}`, entry.gems ? sprite(talismanSprite(entry.id)) : '', esc(entry.effect),
    `<p>${entry.gems ? entry.gems.map(esc).join(' + ') : esc(entry.source || 'Not made from gems')}</p>`,
    `<span class="tag">${esc(entry.slot || 'Any')}</span>${entry.twoHandedEffect ? `<p class="soft">On a two-hander: ${esc(entry.twoHandedEffect)}</p>` : ''}`);
  main.innerHTML = `<h1>Enchantments</h1><p>Use two huge gems on a blank talisman. The order doesn’t matter.</p>
    <div class="panel mix"><label>First gem<select id="g-0">${options(order.map(gem => [gem, gem]), kept.gems[0])}</select></label>
    <label>Second gem<select id="g-1">${options(order.map(gem => [gem, gem]), kept.gems[1])}</select></label><output id="g-out"></output></div>
    <div class="filters"><label class="wide">Find an effect<input id="e-text" type="search" value="${esc(kept.enchant.text)}" placeholder="Such as mana or crit"></label>
    <label>Goes on<select id="e-slot">${options([['', 'Anything'], ...slots.map(slot => [slot, slot])], kept.enchant.slot)}</select></label></div><div id="e-list"></div>`;
  const mix = () => {
    const made = mixGems(model.enchants, ...kept.gems);
    $('g-out').innerHTML = `<b>${esc(made.effect)}</b><br><span class="soft">${esc(made.slot)}</span>`;
  };
  const draw = () => {
    const low = kept.enchant.text.toLowerCase();
    const found = model.enchants.filter(entry => (!kept.enchant.slot || entry.slot === kept.enchant.slot) && (!low || `${entry.effect} ${(entry.gems || []).join(' ')}`.toLowerCase().includes(low)));
    const made = found.filter(entry => entry.gems), other = found.filter(entry => !entry.gems);
    $('e-list').innerHTML = `<p class="count">${found.length} enchantments</p><section><div class="cards">${made.map(show).join('')}</div></section>` +
      (other.length ? `<section><h2>Not made from gems</h2><div class="cards">${other.map(show).join('')}</div></section>` : '');
  };
  [0, 1].forEach(index => $(`g-${index}`).addEventListener('input', event => { kept.gems[index] = event.target.value; mix(); }));
  $('e-text').addEventListener('input', event => { kept.enchant.text = event.target.value; draw(); });
  $('e-slot').addEventListener('input', event => { kept.enchant.slot = event.target.value; draw(); });
  mix(); draw();
}

const corruptors = () => {
  const names = [...model.trees.slice(0, 9).map(tree => `${tree.name} tree`), 'No tree'];
  main.innerHTML = `<h1>Corruptors</h1><p>Most mirror a class tree node at a weaker strength.</p>` +
    names.map((name, group) => {
      const list = group < 9 ? model.corruptors.slice(group * 12, group * 12 + 12) : model.corruptors.slice(108);
      return `<section><h2>${esc(name)}</h2><div class="cards">${list.map(row => card(`corruptor-${slug(row.name)}`, sprite(row.icon), esc(row.name), `<p>${esc(row.effect)}</p>`)).join('')}</div></section>`;
    }).join('');
};

const tarot = () => {
  main.innerHTML = `<h1>Tarot cards</h1><div class="cards">${model.tarot.map((entry, index) => `<article class="card" id="tarot-${slug(entry.name)}"><div><h3>${esc(entry.name)}</h3>
    <div class="flip">${sprite(2800 + index)}<p>${esc(entry.upright.effect)}</p>${sprite(3800 + index)}<p><b>Reversed.</b> ${esc(entry.reversed.effect)}</p></div></div></article>`).join('')}</div>`;
};

const contracts = () => {
  const list = rows => `<ul class="plain">${rows.map(row => `<li>${esc(row)}</li>`).join('')}</ul>`;
  const data = model.contracts;
  main.innerHTML = `<h1>Contracts</h1><p>X stands for a number that depends on the contract.</p><div class="cards">
    <section class="panel"><h2>Objectives</h2>${list(data.objectives)}</section><section class="panel"><h2>Helpful modifiers</h2>${list(data.positive)}</section>
    <section class="panel"><h2>Harmful modifiers</h2>${list(data.negative)}</section></div>
    <h2 class="next">Unique modifiers</h2><div class="cards">${data.unique.map(row => card(`contract-${slug(row.name)}`, '', `Contract ${esc(row.name)}`, `<p>${esc(row.drawback)}</p><p>${esc(row.bonus)}</p>`)).join('')}</div>${wikiLink('Contracts')}`;
};

const amount = (stat, value) => stat.kind === 'Percent' ? `${value > 0 ? '+' : ''}${value / 10}%` : `${value > 0 && stat.kind !== 'Single' ? '+' : ''}${value}`;
const gear = item => card(`gear-${item.slug}`, item.sprite ? sprite(item.sprite) : '', esc(item.name),
  `<p>${esc(item.description) || 'Only the name is known so far.'}</p>`,
  `${item.stats.length ? `<dl class="stats">${item.stats.map(stat => `<dt>${esc(stat.name)}</dt><dd>${stat.kind === 'Rank' ? esc(stat.rankName)
    : stat.passive || stat.active || !stat.required ? amount(stat, stat.passive) + (stat.active && stat.active !== stat.passive ? `<br><span class="teal">${amount(stat, stat.active)} active</span>` : '') : ''}</dd>
    <dd class="soft">${stat.required ? `needs ${stat.required}` : ''}</dd>`).join('')}</dl>` : ''}
  ${item.effects.map(text => `<p class="teal">${esc(text)}</p>`).join('')}${item.mods.length ? `<p class="soft">${item.mods.map(esc).join('. ')}.</p>` : ''}
  ${item.blessings.length ? `<p class="soft">Seen blessed by ${item.blessings.map(esc).join(', ')}.</p>` : ''}`);

const puzzles = () => {
  main.innerHTML = `<h1>Puzzles</h1><p>Highlighted squares are the solution, drawn as a player’s sheet has them.</p><div class="cards">${model.puzzles.map(puzzle => {
    const columns = Array.from({ length: puzzle.columns }, (_, index) => index + 1);
    return `<section class="panel"><h2>${esc(puzzle.name)}</h2><p class="end-mark">${esc(puzzle.top)}</p><table class="grid">${puzzle.rows.map(row =>
      `<tr>${columns.map(column => row.includes(column) ? `<td class="hot">${puzzle.numbers ? column : '<span aria-label="Solution">●</span>'}</td>` : '<td></td>').join('')}</tr>`).join('')}</table><p class="end-mark">${esc(puzzle.bottom)}</p></section>`;
  }).join('')}</div><p class="source">Copied from a player’s candle and spike sheet, made in 2024. Not checked against the server.</p>`;
};

const items = () => {
  const named = model.item_effects.filter(item => item.serverNote), rest = model.item_effects.filter(item => !item.serverNote);
  const show = item => card(`item-${item.itemId}`, '', esc(item.serverNote || `Item ${item.itemId}`), `<p>${esc(item.effect)}</p>`, item.limitOne ? '<span class="tag">One at a time</span>' : '');
  main.innerHTML = `<h1>Items</h1><section><h2>Inspected in game</h2><p class="source">Exact stats, saved by the Godot client when a player looked at the item. This list is short until more items are inspected.</p>
    <div class="cards wide">${model.items.map(gear).join('')}</div></section>
    <h2>Special effects</h2><p class="notice">The game code holds these effects but not most item names or stats. Names fill in once current item data is available.</p>
    <section><h2>Known by name or note</h2><div class="cards">${named.map(show).join('')}</div></section>
    <section><h2>Known by number only</h2><div class="cards">${rest.map(show).join('')}</div></section>`;
};

const talk = chosen => {
  main.innerHTML = `<h1>NPC answers</h1><p>Say the highlighted words near someone who knows the subject. Some answers are spoilers.</p>` +
    model.topics.map(topic => `<details id="talk-${topic.slug}"${topic.slug === chosen ? ' open' : ''}><summary><b>${esc(topic.name)}</b> <span class="soft">${topic.answers.length}</span></summary>
      ${topic.answers.map(answer => `<p><b class="say">${answer.keywords.map(esc).join(' / ')}</b><br>${speech(answer.answer)}</p>`).join('')}</details>`).join('');
};

const ranks = () => {
  main.innerHTML = `<h1>Ranks and stats</h1><div class="split"><section><h2>Exp for each rank</h2><table><thead><tr><th>Rank</th><th class="num">Total exp</th><th class="num">From the last</th></tr></thead><tbody>
    ${model.ranks.map((rank, index) => `<tr><td>${esc(rank.name)}</td><td class="num">${number(rank.expRequired)}</td><td class="num">${index ? number(rank.expRequired - model.ranks[index - 1].expRequired) : ''}</td></tr>`).join('')}</tbody></table></section>
    <section><h2>Season challenges</h2><ul class="plain">${model.challenges.map(row => `<li>${esc(row)}</li>`).join('')}</ul>
    <h2>Shrines of Kwai</h2><ul class="plain">${model.exploration.shrinesOfKwai.map(row => `<li>${esc(row)}</li>`).join('')}</ul></section></div>
    <section><h2>Exploration poles</h2><table><thead><tr><th>Area</th><th class="num">Poles</th><th class="num">Exp each, about</th></tr></thead><tbody>
    ${model.exploration.poles.map(pole => { const area = model.area(pole.area); return `<tr><td>${area ? areaLink(area) : esc(pole.area)}</td><td class="num">${pole.exp.length}${pole.rebirthPoles ? ` + ${pole.rebirthPoles} after rebirth` : ''}</td><td class="num">${[...new Set(pole.exp)].map(number).join(', ')}</td></tr>`; }).join('')}</tbody></table></section>
    <section><h2>Stats</h2><dl>${model.stats.map(stat => `<dt>${esc(stat.name)}</dt><dd>${esc(stat.description)}</dd>`).join('')}</dl></section>`;
};

const VIEWS = { home, quests, map, skills, trees, enchants, corruptors, tarot, contracts, items, puzzles, talk, ranks };
const DETAILS = {
  quest: ['quests', id => quests(model.quest(Number(id)) ? Number(id) : null)], area: ['map', map], tree: ['trees', trees],
  skill: ['skills', skills], enchant: ['enchants', () => { kept.enchant = { slot: '', text: '' }; enchants(); }],
  corruptor: ['corruptors', corruptors], tarot: ['tarot', tarot], item: ['items', items], gear: ['items', items], talk: ['talk', talk], contract: ['contracts', contracts],
};
let previous = '';

function route() {
  const hash = location.hash.slice(1) || 'home', [head, ...tail] = hash.split('-');
  const detail = tail.length && DETAILS[head], section = detail ? detail[0] : VIEWS[hash] ? hash : 'home';
  const scrolled = scrollY;
  if (detail) detail[1](tail.join('-')); else VIEWS[section]();
  $('nav').innerHTML = Object.entries(GROUPS).map(([group, ids]) => `<b>${group}</b>` + ids.map(id =>
    `<a href="#${id}"${id === section ? ' aria-current="page"' : ''}>${SECTIONS.find(entry => entry[0] === id)[1]}</a>`).join('')).join('');
  const here = $('nav').querySelector('[aria-current]');
  if (here) $('nav').scrollLeft = here.offsetLeft - 16;
  const target = detail && $(hash);
  if (target) { target.classList.add('hit'); target.scrollIntoView({ block: target.tagName === 'DETAILS' ? 'start' : 'center', behavior: 'instant' }); }
  else if (section === previous && ['quests', 'trees'].includes(section) && innerWidth > 900) scrollTo({ top: scrolled, behavior: 'instant' });
  else scrollTo({ top: 0, behavior: 'instant' });
  document.title = section === 'home' ? 'The Last Gate companion' : `${SECTIONS.find(([id]) => id === section)[1]} · The Last Gate companion`;
  previous = section;
}

function setUpSearch() {
  const field = $('search'), panel = $('results');
  let active = 0;
  const close = () => { panel.hidden = true; };
  const mark = () => panel.querySelectorAll('a').forEach((link, index) => {
    link.classList.toggle('on', index === active);
    if (index === active) link.scrollIntoView({ block: 'nearest' });
  });
  field.addEventListener('input', () => {
    const found = search(model.index, field.value);
    active = 0;
    panel.hidden = !field.value.trim();
    panel.innerHTML = found.map(row => `<a href="${row.href}"><small>${esc(row.type)}</small><br><b>${esc(row.title)}</b>${row.text ? `<br>${esc(row.text.slice(0, 110))}${row.text.length > 110 ? '…' : ''}` : ''}</a>`).join('') || '<p>Nothing matches. Try fewer words.</p>';
    mark();
  });
  field.addEventListener('keydown', event => {
    const count = panel.querySelectorAll('a').length;
    if (event.key === 'Escape') close();
    if (!count || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    active = (active + (event.key === 'ArrowDown' ? 1 : count - 1)) % count;
    mark();
  });
  $('search-form').addEventListener('submit', event => {
    event.preventDefault();
    const link = panel.querySelectorAll('a')[active];
    if (link && !panel.hidden) { location.hash = link.getAttribute('href').slice(1); close(); field.blur(); }
  });
  panel.addEventListener('click', close);
  document.addEventListener('pointerdown', event => { if (!$('search-form').contains(event.target)) close(); });
  document.addEventListener('keydown', event => {
    if (event.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) { event.preventDefault(); field.focus(); field.select(); }
  });
}

try {
  const tables = Object.fromEntries(await Promise.all(TABLES.map(async name => {
    const response = await fetch(`data/${name}.json`);
    if (!response.ok) throw new Error(`${name}: ${response.status}`);
    return [name, (await response.json()).data];
  })));
  model = buildModel(tables);
  sprites = new Map(model.sprites.map((id, index) => [id, index]));
  let storage = null;
  try { storage = localStorage; } catch { /* Blocked storage throws here; Progress then reports that it can't save. */ }
  progress = new Progress(storage);
  kept.quests.cls = progress.current?.cls || '';
  // Another tab saved: show what it saved.
  addEventListener('storage', () => { progress.load(); if (previous === 'quests') route(); });
  setUpSearch();
  addEventListener('hashchange', route);
  route();
} catch (error) {
  console.error(error);
  main.innerHTML = '<h1>The data didn’t load</h1><p>Check your connection and reload. If you opened the file directly, run it from a web server instead: see the README.</p>';
}
try {
  await navigator.serviceWorker?.register('sw.js');
} catch {
  // Private windows and embedded pages refuse offline storage; the app works online without it.
}
