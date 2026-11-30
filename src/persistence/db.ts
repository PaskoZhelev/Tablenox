import Dexie, { type EntityTable, type Table } from 'dexie';
import type { Game, StoredAsset } from '../domain/types';

export interface SettingRecord {
  key: string;
  value: unknown;
}

export class TablenoxDB extends Dexie {
  games!: EntityTable<Game, 'id'>;
  assets!: EntityTable<StoredAsset, 'id'>;
  settings!: EntityTable<SettingRecord, 'key'>;

  constructor(name = 'tablenox') {
    super(name);
    this.version(1).stores({
      games: 'id, updatedAt, title',
      assets: 'id, createdAt',
      settings: 'key',
    });
    // Assets stored before v2 have no hashes and are simply never matched for de-duplication.
    this.version(2).stores({ assets: 'id, createdAt, *hashes' });
  }
}

export const db = new TablenoxDB();

type GameFields = Pick<Game, 'id' | 'title' | 'updatedAt' | 'lastPlayedAt'>;

/**
 * Sets a stored game's top-level fields without rewriting the whole record. Goes through a narrower table type:
 * Dexie's `update` typing expands every key path and can't handle the recursive automation steps.
 */
export function updateGameFields(games: EntityTable<Game, 'id'>, id: string, patch: Partial<Omit<GameFields, 'id'>>): Promise<number> {
  return (games as unknown as Table<GameFields, string>).update(id, patch);
}
