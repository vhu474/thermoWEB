// Runs saves one at a time, in the order they were asked for. The admin page
// saves a whole device file on every edit, so two quick edits in a row (the
// device name, then a field) must not race: each save has to start from what
// the previous one left. A failed save doesn't stop the ones after it.

export type SaveQueue = {
  /** Runs `task` once every earlier task has finished, and resolves (or
   *  rejects) with its result. */
  run: <T>(task: () => Promise<T>) => Promise<T>;
};

export const createSaveQueue = (): SaveQueue => {
  let last: Promise<unknown> = Promise.resolve();
  return {
    run: (task) => {
      const next = last.then(task);
      last = next.catch(() => undefined);
      return next;
    },
  };
};
