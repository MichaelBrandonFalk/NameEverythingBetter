import {readFile, writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

const root = new URL('./', import.meta.url);
export const normalizedText = (text) => text.replace(/\r\n/g, '\n');
export function isEntryPoint(url, path = process.argv[1]) {
  if (!path) return false;
  const entry = pathToFileURL(resolve(path)).href;
  return process.platform === 'win32' ? url.toLowerCase() === entry.toLowerCase() : url === entry;
}
export const validVersion = (value) => typeof value === 'string' && /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(value) && value !== '0.0.0';
export async function releaseVersion() {
  const release = JSON.parse(await readFile(new URL('release.json', root), 'utf8'));
  if (!validVersion(release.version) || release.appId !== 'nameeverythingbetter'
    || release.identifier !== 'com.nameeverythingbetter.desktop'
    || release.productName !== 'Name Everything Better V2_5'
    || release.debPackage !== 'name-everything-better-v2-5') throw new Error('Invalid release version or changed installed package identity.');
  return release;
}

export async function syncVersion({check = false} = {}) {
  const release = await releaseVersion();
  const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
  for (const path of ['package.json', 'package-lock.json', 'src-tauri/tauri.conf.json']) {
    const url = new URL(path, root), before = await readFile(url, 'utf8'), value = JSON.parse(before);
    value.version = release.version;
    if (path === 'package-lock.json') value.packages[''].version = release.version;
    if (path.endsWith('tauri.conf.json') && (value.identifier !== release.identifier || value.productName !== release.productName)) throw new Error('Do not change the existing installer identity.');
    if (json(value) !== normalizedText(before)) {
      if (check) throw new Error(`Run node desktop/sync-version.mjs: ${path} is out of sync.`);
      await writeFile(url, json(value));
    }
  }
  for (const path of ['src-tauri/Cargo.toml', 'src-tauri/Cargo.lock']) {
    const url = new URL(path, root), before = await readFile(url, 'utf8');
    const pattern = /(name = "name-everything-better"\r?\nversion = ")[^"]+("[\r\n])/;
    if (!pattern.test(before)) throw new Error(`Missing desktop package in ${path}.`);
    const after = before.replace(pattern, `$1${release.version}$2`);
    if (after !== before) {
      if (check) throw new Error(`Run node desktop/sync-version.mjs: ${path} is out of sync.`);
      await writeFile(url, after);
    }
  }
  const url = new URL('app-version.json', root);
  const contents = json({appId: release.appId, version: release.version});
  const before = await readFile(url, 'utf8').catch(error => {if (error.code !== 'ENOENT') throw error; return '';});
  if (normalizedText(before) !== contents) {
    if (check) throw new Error('app-version.json is out of sync with release.json.');
    await writeFile(url, contents);
  }
  return release;
}

if (isEntryPoint(import.meta.url)) {
  const release = await syncVersion({check: process.argv.includes('--check')});
  console.log(`${release.appId} ${release.version}: package versions ${process.argv.includes('--check') ? 'verified' : 'synchronized'}.`);
}
