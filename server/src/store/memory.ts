/** In-memory store for tests and offline development. Same contract as PgStore, nothing persisted. */
import { catalogMap } from '../engine/catalog.ts';
import { loadSeed } from '../engine/seed.ts';
import type { State, Store, StoredImage } from '../engine/types.ts';

export class MemoryStore implements Store {
  data: State;
  listeners = new Set<(revision: number) => void>();
  private avatars = new Map<string, StoredImage>();
  private photos = new Map<string, StoredImage>();
  constructor(data: State = loadSeed()) { this.data = data; this.data.items ||= catalogMap(); }
  save() { this.data.revision++; for (const listener of this.listeners) listener(this.data.revision); }
  setAvatar(userId: string, type: string, data: Buffer) { this.avatars.set(userId, { type, data }); }
  avatar(userId: string) { return this.avatars.get(userId) || null; }
  removeAvatar(userId: string) { this.avatars.delete(userId); }
  setReviewPhoto(reviewId: string, type: string, data: Buffer) { this.photos.set(reviewId, { type, data }); }
  reviewPhoto(reviewId: string) { return this.photos.get(reviewId) || null; }
  removeReviewPhoto(reviewId: string) { this.photos.delete(reviewId); }
  close() {}
}
