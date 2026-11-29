// Node 22+ has its own `localStorage` global, which is undefined unless Node
// is started with --localstorage-file. It hides jsdom's working one, so put
// jsdom's back for the tests.
declare const jsdom: { window: Window };

if (typeof localStorage === 'undefined') {
  for (const target of [globalThis, window]) {
    Object.defineProperty(target, 'localStorage', {
      value: jsdom.window.localStorage,
      configurable: true,
    });
  }
}
