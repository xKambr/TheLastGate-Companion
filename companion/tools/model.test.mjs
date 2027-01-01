// Run: node --test companion/tools/
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { TABLES, buildModel, mixGems, search } from '../model.js';

const model = buildModel(Object.fromEntries(TABLES.map(name =>
  [name, JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url))).data])));

test('a quest links to the place its giver mentions, by the most exact name', () => {
  const aster = model.quests.find(quest => quest.giver === 'Aster');
  assert.deepEqual(aster.mentions.map(area => area.name), ['Ice Gargoyle Nest']);
  assert.ok(model.area('Ice Gargoyle Nest').mentions.includes(aster));
});
test('labyrinth quests sit on their own area', () => {
  for (const quest of model.quests.filter(entry => entry.kind === 'labyrinth')) assert.ok(quest.area, quest.giver);
});
test('skills list their teachers', () => {
  assert.deepEqual(model.skills.find(skill => skill.name === 'Heal').teachers.map(quest => quest.giver), ['Gunther']);
});
test('gems mix in either order', () => {
  assert.equal(mixGems(model.enchants, 'Ruby', 'Topaz').id, 15);
  assert.equal(mixGems(model.enchants, 'Topaz', 'Ruby').id, 15);
});
test('search puts an exact title first and needs every word', () => {
  assert.equal(search(model.index, 'gargoyle nest')[0].title, 'Gargoyle Nest');
  assert.ok(search(model.index, 'spider fang webbed').some(row => row.title === 'Cherri'));
  assert.equal(search(model.index, 'zzzz').length, 0);
});
test('every NPC topic has a readable name', () => {
  for (const topic of model.topics) assert.doesNotMatch(topic.name, /^[A-Z0-9_]+$/);
});
test('slugs are unique where pages use them', () => {
  for (const list of [model.areas, model.skills, model.trees, model.topics]) assert.equal(new Set(list.map(row => row.slug)).size, list.length);
});
test('every file the offline copy lists exists, and covers all the data', () => {
  const source = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  for (const name of TABLES) assert.ok(source.includes(`'${name}'`), name);
  for (const [, file] of source.matchAll(/'([\w/-]+\.\w+)'/g)) readFileSync(new URL(`../${file}`, import.meta.url));
});
test('LazyMap notes join the quest, the place its item lies in and the area', () => {
  const cherri = model.quests.find(quest => quest.giver === 'Cherri');
  assert.equal(cherri.tip.wants, "Spider's Fang");
  assert.deepEqual(cherri.tip.found.map(mark => mark.area.name), ['Webbed Bush']);
  assert.ok([...model.marks, ...model.givers, ...model.paths].every(mark => mark.area));
});
test('every puzzle square is on its board', () => {
  for (const puzzle of model.puzzles) assert.ok(puzzle.rows.flat().every(column => column >= 1 && column <= puzzle.columns), puzzle.name);
});
test('quest keys are unique and do not depend on the order number', () => {
  const keys = model.quests.map(quest => quest.key);
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(model.quests.find(quest => quest.giver === 'Jamil').key, 'jamil-economize');
});
