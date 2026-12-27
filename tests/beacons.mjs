import assert from 'node:assert/strict';

// This function runs inside the fixture page. Keep only the fields needed for the assertions.
export function captureBeacon(url, body) {
  const send = { endpoint: new URL(url).pathname };
  window.fixtureSends.push(send);
  Promise.resolve(typeof body === 'string' ? body : body.text()).then(text => {
    const { path, page_id, pid, ms, tsrc, tv } = JSON.parse(text);
    send.payload = { path, page_id, pid, ms, tsrc, tv };
  });
  return true;
}

export function checkNavigation(sends, {version, back = false} = {}) {
  const views = sends.filter(row => row.endpoint === '/prefix/ingest').map(row => row.payload);
  const paths = back ? ['/', '/de/second', '/'] : ['/', '/de/second'];
  assert.deepEqual(views.map(view => view.path), paths);
  if (version !== undefined) {
    for (const view of views) {
      assert.equal(view.tsrc, 'hk.js');
      assert.equal(view.tv, version);
    }
  }
  const ids = new Set(views.map(view => view.page_id));
  assert.equal(ids.size, paths.length);
  assert.ok(views.every(view => view.page_id));
  const samples = sends.filter(row => row.endpoint === '/prefix/ingest/visible-time');
  assert.ok(samples.some(row => row.payload.pid === views[0].page_id));
  for (const {payload} of samples) {
    assert.ok(ids.has(payload.pid));
    assert.ok(Number.isInteger(payload.ms) && payload.ms >= 0);
  }
  return { totalPageviews: views.length, visibleTimeSamples: samples.length };
}
