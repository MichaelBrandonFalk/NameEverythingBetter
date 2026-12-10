import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, mkdtemp, writeFile, rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {releaseVersion, syncVersion, validVersion, normalizedText} from '../desktop/sync-version.mjs';
import {assetKind, tagVersion, compareVersions, validateManifest, mergeManifests} from '../desktop/sweet-suite-release.mjs';

const record = (version = '2.6.0', overrides = {}) => ({version, os: 'windows', arch: 'x64', format: 'exe',
  url: `https://github.com/MichaelBrandonFalk/NameEverythingBetter/releases/download/desktop-v${version}/Name.Everything.Better.V2_5_${version}_x64-setup.exe`, sha256: 'a'.repeat(64), ...overrides});
const manifest = downloads => ({schemaVersion: 1, appId: 'nameeverythingbetter', name: 'Name Everything Better', downloads});

test('version and manifest CLI checks execute on Windows and tolerate checkout CRLF', async () => {
  assert.equal(normalizedText('{\r\n  "version": "2.6.0"\r\n}\r\n'), '{\n  "version": "2.6.0"\n}\n');
  const version = spawnSync(process.execPath, [fileURLToPath(new URL('../desktop/sync-version.mjs', import.meta.url)), '--check'], {encoding: 'utf8'});
  assert.equal(version.status, 0, version.stderr);
  assert(version.stdout.includes('package versions verified'));
  const dir = await mkdtemp(join(tmpdir(), 'neb-suite-cli-'));
  try {
    const path = join(dir, 'invalid-manifest.json'); await writeFile(path, '{}');
    const invalid = spawnSync(process.execPath, [fileURLToPath(new URL('../desktop/sweet-suite-release.mjs', import.meta.url)), 'validate', path], {encoding: 'utf8'});
    assert.notEqual(invalid.status, 0, 'A no-op CLI guard must not silently accept an invalid manifest.');
  } finally {await rm(dir, {recursive: true, force: true});}
});

test('canonical version derives all package versions without changing installed identities', async () => {
  const release = await syncVersion({check: true});
  assert(validVersion(release.version));
  assert.equal(release.productName, 'Name Everything Better V2_5');
  assert.equal(release.identifier, 'com.nameeverythingbetter.desktop');
  assert.equal(release.debPackage, 'name-everything-better-v2-5');
  assert.deepEqual(release, await releaseVersion());
  const config = JSON.parse(await readFile(new URL('../desktop/src-tauri/tauri.conf.json', import.meta.url)));
  assert.equal(config.bundle.macOS.signingIdentity, '-');
  assert.equal(config.bundle.macOS.files['Resources/app-version.json'], '../app-version.json');
  assert.equal(config.bundle.macOS.files['MacOS/app-version.json'], undefined);
  assert.equal(config.bundle.linux.appimage.files['usr/bin/app-version.json'], '../app-version.json');
});
test('numeric desktop versions reject labels, prereleases, leading zeroes and placeholders', () => {
  for (const version of ['0.0.0', 'V2_5', '2.6', '2.6.0-beta', '02.6.0']) assert.equal(validVersion(version), false);
  assert.equal(tagVersion('desktop-v2.6.0'), '2.6.0');
  assert.throws(() => tagVersion('browser-v2.6.0'));
  assert.throws(() => tagVersion('desktop-v0.0.0'));
  assert.equal(compareVersions('2.10.0', '2.9.9'), 1);
});
test('manifest requires real direct HTTPS installers and unique platform/format tuples', () => {
  validateManifest(manifest([record()]));
  for (const changes of [{url: 'http://example.com/app.exe'}, {url: 'https://github.com/MichaelBrandonFalk/NameEverythingBetter/releases/latest'},
    {url: 'https://github.com/MichaelBrandonFalk/NameEverythingBetter/releases/download/desktop-v2.6.0/app.exe?token=secret'},
    {sha256: '<placeholder>'}, {version: '0.0.0'}, {os: 'mac'}, {arch: 'amd64'}, {format: '.exe'}, {format: 'zip'}]) {
    assert.throws(() => validateManifest(manifest([record('2.6.0', changes)])));
  }
  assert.throws(() => validateManifest(manifest([record(), record()])));
  assert.throws(() => validateManifest({...manifest([record()]), appId: 'neb'}));
});
test('platforms release independently and previously published bytes cannot be replaced', () => {
  const linux = record('2.5.0', {os: 'linux', format: 'deb', url: 'https://github.com/MichaelBrandonFalk/NameEverythingBetter/releases/download/desktop-v2.5.0/app_amd64.deb'});
  const old = manifest([record('2.5.0'), linux]);
  const updated = mergeManifests(old, [record()]);
  assert.equal(updated.downloads.find(item => item.os === 'windows').version, '2.6.0');
  assert.equal(updated.downloads.find(item => item.os === 'linux').version, '2.5.0');
  assert.equal(mergeManifests(updated, [record('2.5.0')]).downloads.find(item => item.os === 'windows').version, '2.6.0');
  assert.throws(() => mergeManifests(updated, [record('2.6.0', {sha256: 'b'.repeat(64)})]));
  assert.deepEqual(assetKind('Name.Everything.Better.V2_5_aarch64.app.tar.gz'), {os: 'macos', format: 'tar.gz'});
  assert.deepEqual(assetKind('Name.Everything.Better_amd64.AppImage'), {os: 'linux', format: 'appimage'});
  assert.equal(assetKind('Name.Everything.Better.exe.sig'), null);
});
