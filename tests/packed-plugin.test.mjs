import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {test} from 'node:test';
import * as checks from './host-assertions.mjs';
import {hitkeepPlugin} from '../dist/index.js';
import manifest from '../package.json' with {type: 'json'};

test('the native descriptor uses the package version and exported plugin entry point', () => {
  const descriptor = hitkeepPlugin();
  assert.equal(descriptor.version, manifest.version);
  assert.equal(descriptor.entrypoint, manifest.name + '/plugin');
  assert.equal(import.meta.resolve(descriptor.entrypoint), new URL('../dist/plugin.js', import.meta.url).href);
});

test('a cached tarball cannot qualify a repacked plugin with the same version', () => {
  const name = 'hitkeep-emdash-0.1.0.tgz';
  const bytes = Buffer.from('new build');
  const entry = {
    resolved: 'file:../../' + name,
    integrity: 'sha512-' + createHash('sha512').update(bytes).digest('base64'),
  };
  const lock = {packages: {'node_modules/@hitkeep/emdash': entry}};
  checks.checkPackedPlugin(lock, name, bytes);
  assert.throws(() => checks.checkPackedPlugin(lock, name, Buffer.from('other build')), /integrity/);
  entry.resolved = 'file:../../another.tgz';
  assert.throws(() => checks.checkPackedPlugin(lock, name, bytes), /tarball/);
});
