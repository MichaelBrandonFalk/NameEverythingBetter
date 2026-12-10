import test from 'node:test';
import assert from 'node:assert/strict';
import {renderDownloadLinks} from '../desktop/render-download-links.mjs';

const record = (os, format, arch) => ({os, format, arch, version: '2.6.1', sha256: 'a'.repeat(64),
  url: `https://github.com/MichaelBrandonFalk/NameEverythingBetter/releases/download/desktop-v2.6.1/app_${arch}${format === 'exe' ? '-setup' : ''}.${format}`});
const mac = record('macos', 'dmg', 'arm64');
const manifest = {schemaVersion: 1, appId: 'nameeverythingbetter', name: 'Name Everything Better', downloads: [
  mac, record('windows', 'exe', 'x64'), record('linux', 'deb', 'x64'), record('linux', 'appimage', 'x64'),
]};
test('website buttons link directly to installer files, not a release page', () => {
  const reports = [{reports: [{evidence: [{record: mac, observed: {codeSignature: {verified: true, gatekeeperAccepted: false}}}]}]}];
  const html = renderDownloadLinks(manifest, reports);
  for (const record of manifest.downloads) assert(html.includes(`href="${record.url}" download`));
  for (const label of ['Mac Apple Silicon (.dmg)', 'Windows (.exe)', 'Linux Mint (.deb)', 'Linux portable (.AppImage)']) assert(html.includes(label));
  assert(html.includes('not notarized by Apple'));
  assert(html.includes('class="link-btn secondary"'));
  assert(!html.includes('releases/latest'));
  assert(!html.includes('target="_blank"'));
});
test('a Mac installer without matching signature-verification evidence is not advertised', () => {
  const html = renderDownloadLinks(manifest, []);
  assert(!html.includes(mac.url));
  assert(html.includes('repair is being verified'));
  assert(html.includes('Windows (.exe)'));
  const stale = [{reports: [{evidence: [{record: {...mac, sha256: 'b'.repeat(64)}, observed: {codeSignature: {verified: true}}}]}]}];
  assert(!renderDownloadLinks(manifest, stale).includes(mac.url));
});
