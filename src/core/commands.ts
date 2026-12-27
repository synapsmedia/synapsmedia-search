import type { CommandHandler } from './types';

const NAME = /^[a-z0-9-]+$/;

/** What the visitor typed, when it isn't something to search for. Without `handler`: a name that isn't complete yet. */
export interface TypedCommand {
  handler?: CommandHandler;
  args: string[];
}

/** The commands of one dialog: `/name arg arg` in the search field. */
export class Commands {
  #handlers = new Map<string, CommandHandler>();

  /** Returns a function that takes the command away again. */
  register(name: string, handler: CommandHandler): () => void {
    const key = name.toLowerCase();
    if (!NAME.test(key)) throw new Error(`sm-search: "${name}" can't be a command: use letters, digits and "-", without the "/"`);
    this.#handlers.set(key, handler);
    return () => {
      if (this.#handlers.get(key) === handler) this.#handlers.delete(key);
    };
  }

  /** The command in `text`, or null when it's a search: also for `/words` that aren't a command here. */
  find(text: string): TypedCommand | null {
    const [, typed, rest] = /^\s*\/(\S*)(.*)$/.exec(text) ?? [];
    if (typed === undefined) return null;
    const name = typed.toLowerCase(); // phones start with a capital
    const handler = this.#handlers.get(name);
    if (handler) return { handler, args: rest.split(/\s+/).filter(Boolean) };
    const incomplete = !rest && [...this.#handlers.keys()].some((key) => key.startsWith(name));
    return incomplete ? { args: [] } : null;
  }
}
