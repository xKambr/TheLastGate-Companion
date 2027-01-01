// Characters and the quests each has finished, kept in this browser only. No DOM here, so tests can run it in Node.
const KEY = 'last-gate:characters';
const FORMAT = 'last-gate-characters';
export const NAME_LENGTH = 40;

const isCharacter = entry => entry && typeof entry.id === 'string' && typeof entry.name === 'string' && Array.isArray(entry.done);

export class Progress {
  #storage;
  #state = { current: null, characters: [] };
  saves = true;

  constructor(storage) {
    this.#storage = storage;
    this.load();
  }

  load() {
    try {
      const saved = JSON.parse(this.#storage.getItem(KEY));
      const characters = Array.isArray(saved?.characters) ? saved.characters.filter(isCharacter) : [];
      this.#state = { current: saved?.current ?? null, characters };
    } catch {
      this.#state = { current: null, characters: [] };
    }
  }

  #save() {
    try {
      this.#storage.setItem(KEY, JSON.stringify(this.#state));
      this.saves = true;
    } catch {
      this.saves = false;
    }
  }

  get characters() { return this.#state.characters; }

  get current() { return this.characters.find(entry => entry.id === this.#state.current) || null; }

  choose(id) {
    this.#state.current = id;
    this.#save();
  }

  // Returns what is wrong with the name, or nothing once the character is added and chosen.
  add(name, cls = '') {
    const trimmed = name.trim().slice(0, NAME_LENGTH);
    if (!trimmed) return 'Type a name first.';
    if (this.characters.some(entry => entry.name.toLowerCase() === trimmed.toLowerCase())) return `${trimmed} is already on your list.`;
    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    this.characters.push({ id, name: trimmed, cls, done: [] });
    this.choose(id);
    return '';
  }

  remove(id) {
    this.#state.characters = this.characters.filter(entry => entry.id !== id);
    if (this.#state.current === id) this.#state.current = this.characters[0]?.id ?? null;
    this.#save();
  }

  toFile() {
    const characters = this.characters.map(({ name, cls, done }) => ({ name, cls, done }));
    return JSON.stringify({ format: FORMAT, version: 1, characters }, null, 2);
  }

  // Adds the file's characters. One with a name already here gains the file's checks and loses none of its own.
  // Returns the names loaded, or throws if the text isn't a progress file.
  fromFile(text) {
    const file = JSON.parse(text);
    const loaded = file?.format === FORMAT && file.version === 1 && Array.isArray(file.characters) ? file.characters : null;
    if (!loaded || !loaded.every(entry => typeof entry?.name === 'string' && entry.name.trim() && Array.isArray(entry.done))) {
      throw new Error('not a progress file');
    }
    const names = loaded.map(({ name, cls, done }) => {
      const trimmed = name.trim().slice(0, NAME_LENGTH), wanted = trimmed.toLowerCase();
      if (!this.characters.some(entry => entry.name.toLowerCase() === wanted)) this.add(trimmed, typeof cls === 'string' ? cls : '');
      const character = this.characters.find(entry => entry.name.toLowerCase() === wanted);
      character.done = [...new Set([...character.done, ...done.filter(key => typeof key === 'string')])];
      return character.name;
    });
    this.#save();
    return names;
  }

  isDone(key) { return !!this.current?.done.includes(key); }

  mark(key, done) {
    const character = this.current;
    if (!character) return;
    character.done = character.done.filter(other => other !== key);
    if (done) character.done.push(key);
    this.#save();
  }
}
