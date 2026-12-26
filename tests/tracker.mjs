import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {captureBeacon, checkNavigation} from './beacons.mjs';

// CI runs the real tracker with the script URL emitted by each host and synthetic DOM events.
export async function checkTracker(src, trackerPath) {
  const code = await readFile(trackerPath, 'utf8');
  class HTMLScriptElement {
    src = src;
    getAttribute() { return null; }
  }
  const document = Object.assign(new EventTarget(), {
    currentScript: new HTMLScriptElement(), documentElement: {dataset: {}}, referrer: '', visibilityState: 'visible',
  });
  const location = new URL('https://fixture.invalid/');
  const window = Object.assign(new EventTarget(), {
    document, location, screen: {}, crypto, performance, fixtureSends: [],
    history: {replaceState() {}, pushState(_state, _title, url) { location.pathname = url; }},
    navigator: {userAgent: 'Fixture', doNotTrack: '0'},
  });
  let now = Date.now();
  const context = {
    window, HTMLScriptElement, Blob, URL, URLSearchParams,
    Date: class extends Date { static now() { return now; } },
    console: {debug(_name, error) {throw error;}},
  };
  window.navigator.sendBeacon = runInNewContext(`(${captureBeacon})`, context);
  runInNewContext(code, context);
  document.visibilityState = 'hidden';
  document.dispatchEvent(new Event('visibilitychange'));
  // Astro records scroll state without changing the URL before moving to the next route.
  now += 2000;
  window.history.replaceState({}, '');
  window.history.pushState({}, '', '/de/second');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(checkNavigation(window.fixtureSends).totalPageviews, 2);
}
