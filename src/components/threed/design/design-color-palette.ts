import { type DesignDocument, planObjectColor } from '@/libraries/services/threed/design/document';

export function usedDesignColors(doc: DesignDocument): string[] {
  const explicit = new Set<string>();
  const defaults = new Set<string>();
  const collections = [
    doc.walls,
    doc.floors,
    doc.roofs,
    doc.openings,
    doc.roofOpenings,
    doc.stairs ?? [],
  ];
  for (const collection of collections) {
    for (const object of collection) {
      for (const face of [object.appearance?.front, object.appearance?.back]) {
        if (face?.color) explicit.add(face.color.toLowerCase());
      }
      const colors = object.appearance?.color ? explicit : defaults;
      colors.add(planObjectColor(object).toLowerCase());
    }
  }
  return [...new Set([...explicit, ...defaults])];
}

type SavedPalette = {
  colors: string[];
  persistent: boolean;
};
const sessionPalettes = new Map<string | undefined, SavedPalette>();
const storageKey = (userId: string) => `threed:design-colors:v1:${userId}`;

function normalizedColor(value: unknown): string | undefined {
  if (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) return value.toLowerCase();
}

export function readSavedPalette(userId: string | undefined): SavedPalette {
  const empty = {
    colors: [],
    persistent: false,
  };
  if (typeof window === 'undefined') return empty;
  const cached = sessionPalettes.get(userId);
  // A failed write can leave an older palette in storage. Keep the latest edits for this session.
  if (!userId || cached?.persistent === false) return cached ?? empty;
  try {
    const stored = window.localStorage.getItem(storageKey(userId));
    const items: unknown = stored === null ? [] : JSON.parse(stored);
    const colors = new Set<string>();
    if (Array.isArray(items)) {
      for (const item of items) {
        const color = normalizedColor(item);
        if (color) colors.add(color);
      }
    }
    const palette = {
      colors: [...colors],
      persistent: true,
    };
    sessionPalettes.set(userId, palette);
    return palette;
  } catch {
    return {
      colors: cached?.colors ?? [],
      persistent: false,
    };
  }
}

export function setColorSaved(userId: string | undefined, color: string, save: boolean): SavedPalette {
  const current = readSavedPalette(userId);
  const normalized = normalizedColor(color);
  if (!normalized || typeof window === 'undefined' || current.colors.includes(normalized) === save) return current;
  const colors = save ? [normalized, ...current.colors] : current.colors.filter(item => item !== normalized);
  let persistent = false;
  if (userId) {
    try {
      window.localStorage.setItem(storageKey(userId), JSON.stringify(colors));
      persistent = true;
    } catch {
      // The current browser session still supports saving and removing swatches.
    }
  }
  const palette = {
    colors,
    persistent,
  };
  sessionPalettes.set(userId, palette);
  return palette;
}
