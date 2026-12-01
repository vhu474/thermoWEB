import { createSaveQueue } from './saveQueue';

/** A task that finishes only when its `finish` is called. */
const deferred = (log: string[], name: string) => {
  let finish = () => undefined as void;
  const task = () =>
    new Promise<string>((resolve) => {
      log.push(`start ${name}`);
      finish = () => {
        log.push(`end ${name}`);
        resolve(name);
      };
    });
  return { task, finish: () => finish() };
};

const flush = () => new Promise((resolve) => setTimeout(resolve));

it('runs tasks one at a time, in order', async () => {
  const queue = createSaveQueue();
  const log: string[] = [];
  const a = deferred(log, 'a');
  const b = deferred(log, 'b');

  const first = queue.run(a.task);
  const second = queue.run(b.task);
  await flush();
  expect(log).toEqual(['start a']);

  a.finish();
  await expect(first).resolves.toBe('a');
  await flush();
  expect(log).toEqual(['start a', 'end a', 'start b']);

  b.finish();
  await expect(second).resolves.toBe('b');
});

it('passes a failure to its caller but carries on with the next task', async () => {
  const queue = createSaveQueue();
  const failed = queue.run(() => Promise.reject(new Error('offline')));
  const next = queue.run(() => Promise.resolve('saved'));

  await expect(failed).rejects.toThrow('offline');
  await expect(next).resolves.toBe('saved');
});
