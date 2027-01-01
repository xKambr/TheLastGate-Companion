// Characters and the quests each has finished, kept in this browser only. No DOM here, so tests can run it in Node.
const KEY = 'last-gate:characters';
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

  isDone(key) { return !!this.current?.done.includes(key); }

  mark(key, done) {
    const character = this.current;
    if (!character) return;
    character.done = character.done.filter(other => other !== key);
    if (done) character.done.push(key);
    this.#save();
  }
}
