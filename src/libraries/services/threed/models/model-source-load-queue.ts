/** Limit concurrent Model source loads, including their geometry decoding. */
export function createModelSourceLoadQueue(limit: number) {
  let active = 0;
  const waiting = new Set<() => void>();

  return (signal: AbortSignal): Promise<() => void> => new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    const cancel = () => {
      waiting.delete(start);
      reject(signal.reason);
    };
    const start = () => {
      waiting.delete(start);
      signal.removeEventListener('abort', cancel);
      active += 1;
      let released = false;
      resolve(() => {
        if (released) return;
        released = true;
        active -= 1;
        waiting.values().next().value?.();
      });
    };
    if (active < limit) start();
    else {
      waiting.add(start);
      signal.addEventListener('abort', cancel, { once: true });
    }
  });
}

export const acquireModelSourceSlot = createModelSourceLoadQueue(2);
