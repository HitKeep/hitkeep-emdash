import assert from 'node:assert/strict';

// This function runs inside the fixture page. Keep only the fields needed for the assertions.
export function captureBeacon(url, body) {
  const send = { endpoint: new URL(url).pathname };
  window.fixtureSends.push(send);
  Promise.resolve(typeof body === 'string' ? body : body.text()).then(text => {
    const { path, page_id, pid, ms } = JSON.parse(text);
    send.payload = { path, page_id, pid, ms };
  });
  return true;
}

export function checkNavigation(sends) {
  const views = sends.filter(row => row.endpoint === '/prefix/ingest').map(row => row.payload);
  assert.deepEqual(views.map(view => view.path), ['/', '/de/second']);
  const ids = new Set(views.map(view => view.page_id));
  assert.equal(ids.size, 2);
  assert.ok(views.every(view => view.page_id));
  const samples = sends.filter(row => row.endpoint === '/prefix/ingest/visible-time');
  assert.ok(samples.some(row => row.payload.pid === views[0].page_id));
  for (const {payload} of samples) {
    assert.ok(ids.has(payload.pid));
    assert.ok(Number.isInteger(payload.ms) && payload.ms >= 0);
  }
  return { totalPageviews: views.length, visibleTimeSamples: samples.length };
}
