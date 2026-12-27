import assert from 'node:assert/strict';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {readTracker} from './tracker.mjs';
import {captureBeacon, checkNavigation} from './beacons.mjs';

test('a string visibility sample between two Blob pageviews is not a third pageview', async () => {
  const window = {fixtureSends: []};
  const send = runInNewContext(`(${captureBeacon})`, {window, URL});
  const endpoint = 'https://analytics.invalid/prefix/ingest';
  send(endpoint, new Blob(['{"path":"/","page_id":"first"}']));
  send(endpoint + '/visible-time', '{"pid":"first","ms":400}');
  send(endpoint, new Blob(['{"path":"/de/second","page_id":"second"}']));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(checkNavigation(window.fixtureSends), {totalPageviews: 2, visibleTimeSamples: 1});
  assert.throws(() => checkNavigation([...window.fixtureSends, window.fixtureSends[0]]));
  assert.throws(() => checkNavigation(window.fixtureSends.slice(1)));
});

test('both release pins must match the bytes used by the fixture', async () => {
  const file = new URL('./beacons.mjs', import.meta.url);
  const sha256 = createHash('sha256').update(await readFile(file)).digest('hex');
  const version = '1.2.3';
  assert.equal((await readTracker(file, {version, sha256})).digest, sha256);
  await assert.rejects(readTracker(file, {version, sha256: '0'.repeat(64)}));
  await assert.rejects(readTracker(file, {version}));
  await assert.rejects(readTracker(file, {sha256}));
});

test('a client-side return needs a fresh page ID and the released plain tracker on each route', async () => {
  const window = {fixtureSends: []};
  const send = runInNewContext(`(${captureBeacon})`, {window, URL});
  const endpoint = 'https://analytics.invalid/prefix/ingest';
  const version = '1.2.3';
  for (const [path, page_id] of [['/', 'a'], ['/de/second', 'b'], ['/', 'c']]) {
    send(endpoint, new Blob([JSON.stringify({path, page_id, tsrc: 'hk.js', tv: version})]));
  }
  send(endpoint + '/visible-time', '{"pid":"a","ms":400}');
  await new Promise(resolve => setImmediate(resolve));
  const verify = () => checkNavigation(window.fixtureSends, {version, back: true});
  assert.equal(verify().totalPageviews, 3);
  const returned = window.fixtureSends[2].payload;
  for (const [key, value] of [['tv', '1.2.2'], ['tsrc', 'npm'], ['page_id', 'a'], ['path', '/de/second']]) {
    const original = returned[key];
    returned[key] = value;
    assert.throws(verify);
    returned[key] = original;
  }
});
