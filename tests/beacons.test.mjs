import assert from 'node:assert/strict';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';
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
