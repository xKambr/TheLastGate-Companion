// Run: node --test companion/tools/progress.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { Progress } from '../progress.js';

const memory = (data = {}) => ({ getItem: key => data[key] ?? null, setItem: (key, value) => { data[key] = value; } });

test('each character keeps its own quests, across reloads', () => {
  const storage = memory(), first = new Progress(storage);
  first.add('Asha', 'Skald');
  first.mark('jamil-economize', true);
  first.add('Bram');
  assert.equal(first.isDone('jamil-economize'), false);
  const again = new Progress(storage);
  assert.equal(again.current.name, 'Bram');
  again.choose(again.characters[0].id);
  assert.equal(again.isDone('jamil-economize'), true);
  again.mark('jamil-economize', false);
  assert.equal(new Progress(storage).isDone('jamil-economize'), false);
});
test('blank and repeated names are refused', () => {
  const progress = new Progress(memory());
  assert.ok(progress.add('  '));
  assert.equal(progress.add('Asha'), '');
  assert.ok(progress.add('asha'));
  assert.equal(progress.characters.length, 1);
});
test('removing the current character moves to another', () => {
  const progress = new Progress(memory());
  progress.add('Asha');
  progress.add('Bram');
  progress.remove(progress.current.id);
  assert.equal(progress.current.name, 'Asha');
  progress.remove(progress.current.id);
  assert.equal(progress.current, null);
});
test('broken or blocked storage leaves it working, and says it is not saving', () => {
  assert.equal(new Progress(memory({ 'last-gate:characters': '{oops' })).characters.length, 0);
  const blocked = new Progress(null);
  blocked.add('Asha');
  blocked.mark('x', true);
  assert.equal(blocked.isDone('x'), true);
  assert.equal(blocked.saves, false);
});
test('a file carries every character over, and joins one that is already here', () => {
  const from = new Progress(memory()), to = new Progress(memory());
  from.add('Asha', 'Skald');
  from.mark('a', true);
  from.add('Bram');
  to.add('asha');
  to.mark('b', true);
  assert.deepEqual(to.fromFile(from.toFile()), ['asha', 'Bram']);
  assert.deepEqual(to.characters.map(entry => entry.done), [['b', 'a'], []]);
});
test('a wrong file changes nothing', () => {
  const progress = new Progress(memory());
  progress.add('Asha');
  for (const text of ['', '{}', 'null', '{"format":"last-gate-characters","version":1,"characters":[{"name":"Bram","done":[]},{"name":5}]}']) {
    assert.throws(() => progress.fromFile(text));
  }
  assert.deepEqual(progress.characters.map(entry => entry.name), ['Asha']);
});
