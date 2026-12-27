import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {captureBeacon, checkNavigation} from './beacons.mjs';

// Use the same bytes for the digest, VM and browser. Local historical controls can omit both pins.
export async function readTracker(trackerPath, {sha256, version} = {}) {
  const bytes = await readFile(trackerPath);
  const digest = createHash('sha256').update(bytes).digest('hex');
  if (sha256 !== undefined || version !== undefined) {
    assert.match(version, /^[0-9]+\.[0-9]+\.[0-9]+$/);
    assert.match(sha256, /^[0-9a-f]{64}$/);
    assert.equal(digest, sha256, 'tracker bytes differ from the verified release');
  }
  return {bytes, digest};
}

// CI runs the real tracker with the script URL emitted by each host and synthetic DOM events.
export async function checkTracker(src, trackerPath, expected) {
  const {bytes} = await readTracker(trackerPath, expected);
  const version = expected?.version;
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
  runInNewContext(bytes.toString('utf8'), context);
  document.visibilityState = 'hidden';
  document.dispatchEvent(new Event('visibilitychange'));
  document.visibilityState = 'visible';
  document.dispatchEvent(new Event('visibilitychange'));
  // Astro records scroll state without changing the URL before moving to the next route.
  now += 2000;
  window.history.replaceState({}, '');
  window.history.pushState({}, '', '/de/second');
  await new Promise(resolve => setImmediate(resolve));
  checkNavigation(window.fixtureSends, {version});
  now += 2000;
  window.history.replaceState({}, '');
  location.pathname = '/';
  window.dispatchEvent(new Event('popstate'));
  await new Promise(resolve => setImmediate(resolve));
  checkNavigation(window.fixtureSends, {version, back: true});
}
