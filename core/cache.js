/**
 * Bounded O(1) LRU Cache with TTL eviction.
 * Prevents ECACHEFULL and Heroku 512MB OOM crashes under heavy multi-user load.
 */
class BoundedLRU {
  constructor({ max = 500, ttlMs = 5 * 60 * 1000 } = {}) {
    this.max = max;
    this.ttlMs = ttlMs;
    this.store = new Map();
  }

  get(key) {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.exp && Date.now() > entry.exp) {
      this.store.delete(key);
      return undefined;
    }
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.val;
  }

  set(key, val, customTtlMs) {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.max) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) this.store.delete(oldestKey);
    }
    const ttl = customTtlMs !== undefined ? customTtlMs : this.ttlMs;
    this.store.set(key, { val, exp: ttl > 0 ? Date.now() + ttl : 0 });
    return true;
  }

  del(key) { return this.store.delete(key); }
  has(key) { return this.get(key) !== undefined; }

  prune() {
    const now = Date.now();
    let removed = 0;
    for (const [k, v] of this.store.entries()) {
      if (v.exp && now > v.exp) {
        this.store.delete(k);
        removed++;
      }
    }
    return removed;
  }

  flush() { this.store.clear(); }
  get size() { return this.store.size; }
}

const caches = {
  msgRetry: new BoundedLRU({ max: 600, ttlMs: 3 * 60 * 1000 }),
  groupMeta: new BoundedLRU({ max: 250, ttlMs: 5 * 60 * 1000 }),
  userSettings: new BoundedLRU({ max: 200, ttlMs: 60 * 1000 }),
  replyMenus: new BoundedLRU({ max: 800, ttlMs: 5 * 60 * 1000 }),
  msgStore: new BoundedLRU({ max: 400, ttlMs: 10 * 60 * 1000 }),
  cooldowns: new BoundedLRU({ max: 1000, ttlMs: 3000 }),
  // Auto-Engage bounded caches
  channelResolve: new BoundedLRU({ max: 100, ttlMs: 12 * 3600 * 1000 }),
  autoJoinDone: new BoundedLRU({ max: 1500, ttlMs: 24 * 3600 * 1000 }),
  channelReactDone: new BoundedLRU({ max: 1200, ttlMs: 2 * 3600 * 1000 })
};

function pruneAllCaches() {
  let total = 0;
  for (const c of Object.values(caches)) total += c.prune();
  return total;
}

function flushNonEssentialCaches() {
  caches.msgRetry.flush();
  caches.groupMeta.flush();
  caches.msgStore.flush();
  caches.cooldowns.flush();
  caches.replyMenus.prune();
  caches.channelReactDone.prune();
}

module.exports = { BoundedLRU, caches, pruneAllCaches, flushNonEssentialCaches };
