const memoryFallback = new Map<string, unknown>();

export const platform = {
  async loadJson<T>(key: string, fallback: T): Promise<T> {
    const storage = window.pillowfort?.storage;
    if (storage) {
      try {
        const result = await Promise.race([
          storage.get<T>(key, fallback),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 600)),
        ]);
        if (result !== null && result !== undefined) {
          return result;
        }
      } catch {
        // Ignore bridge errors and fall back safely
      }
    }
    try {
      const raw = window.localStorage.getItem(`sc_${key}`);
      if (raw) {
        return JSON.parse(raw) as T;
      }
    } catch {
      // Sandboxed iframe localStorage may throw SecurityError
    }
    if (memoryFallback.has(key)) {
      return memoryFallback.get(key) as T;
    }
    return fallback;
  },

  async saveJson<T>(key: string, value: T): Promise<void> {
    memoryFallback.set(key, value);
    const storage = window.pillowfort?.storage;
    if (storage) {
      try {
        await storage.set(key, value);
        return;
      } catch {
        // Fallback below
      }
    }
    try {
      window.localStorage.setItem(`sc_${key}`, JSON.stringify(value));
    } catch {
      // Ignore SecurityError
    }
  },

  async deleteJson(key: string): Promise<void> {
    memoryFallback.delete(key);
    const storage = window.pillowfort?.storage;
    if (storage) {
      try {
        await storage.delete(key);
      } catch {
        // Ignore
      }
    }
    try {
      window.localStorage.removeItem(`sc_${key}`);
    } catch {
      // Ignore
    }
  },

  registerAutoSave(getter: () => Record<string, unknown>): () => void {
    const storage = window.pillowfort?.storage;
    if (storage?.onAutoSave) {
      try {
        return storage.onAutoSave(() => getter(), { intervalMs: 10000 });
      } catch {
        // Ignore
      }
    }
    return () => {};
  },

  setTouchControls(controls: Record<string, unknown> | null): void {
    try {
      window.pillowfort?.gamepad?.setControls(controls);
    } catch {
      // Ignore outside touch runtime
    }
  },
};
