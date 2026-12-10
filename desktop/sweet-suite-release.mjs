import {createHash} from 'node:crypto';
import {mkdir, readFile, readdir, writeFile, mkdtemp, rm} from 'node:fs/promises';
import {execFileSync, spawnSync} from 'node:child_process';
import {join, resolve, dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {validVersion, isEntryPoint} from './sync-version.mjs';

const REPO = 'MichaelBrandonFalk/NameEverythingBetter';
const PRODUCT = 'Name Everything Better V2_5';
const APP_ID = 'nameeverythingbetter';
const FORMATS = {macos: ['dmg', 'tar.gz'], windows: ['exe'], linux: ['deb', 'appimage']};
const tools = dirname(fileURLToPath(import.meta.url));
const run = (program, args, options = {}) => execFileSync(program, args, {encoding: 'utf8', timeout: 180000, ...options}).trim();
const requireValue = (condition, message) => {if (!condition) throw new Error(message);};
const json = async path => JSON.parse(await readFile(path, 'utf8'));
const writeJson = async (path, value) => {await mkdir(dirname(resolve(path)), {recursive: true}); await writeFile(path, JSON.stringify(value, null, 2) + '\n');};

export function tagVersion(tag) {
  const version = String(tag).replace(/^desktop-v/, '');
  requireValue(String(tag) === `desktop-v${version}` && validVersion(version), 'Use a stable desktop-vMAJOR.MINOR.PATCH release tag.');
  return version;
}
export function compareVersions(a, b) {
  requireValue(validVersion(a) && validVersion(b), 'Invalid desktop version.');
  const aa = a.split('.').map(Number), bb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (aa[i] !== bb[i]) return aa[i] > bb[i] ? 1 : -1;
  return 0;
}
export function assetKind(name) {
  if (/\.dmg$/i.test(name)) return {os: 'macos', format: 'dmg'};
  if (/\.app\.tar\.gz$/i.test(name)) return {os: 'macos', format: 'tar.gz'};
  if (/setup\.exe$/i.test(name)) return {os: 'windows', format: 'exe'};
  if (/\.deb$/i.test(name)) return {os: 'linux', format: 'deb'};
  if (/\.AppImage$/i.test(name)) return {os: 'linux', format: 'appimage'};
  return null;
}
const tuple = record => [record.os, record.arch, record.format, record.variant || ''].join('/');
export function validateManifest(manifest) {
  requireValue(manifest?.schemaVersion === 1 && manifest.appId === APP_ID && manifest.name === 'Name Everything Better', 'Wrong Sweet Suite schema or app identity.');
  requireValue(Array.isArray(manifest.downloads) && manifest.downloads.length > 0, 'No verified downloads.');
  const seen = new Set();
  for (const record of manifest.downloads) {
    requireValue(validVersion(record.version), 'Missing or invalid installed desktop version.');
    requireValue(FORMATS[record.os]?.includes(record.format) && ['arm64', 'x64', 'universal'].includes(record.arch), 'Invalid platform, architecture or format.');
    requireValue(/^[a-f0-9]{64}$/.test(record.sha256), 'Missing SHA-256.');
    const url = new URL(record.url);
    requireValue(url.protocol === 'https:' && url.host === 'github.com' && !url.username && !url.password && !url.search && !url.hash
      && url.pathname.startsWith(`/${REPO}/releases/download/desktop-v${record.version}/`), 'Expected a direct public installer URL for this release.');
    const kind = assetKind(decodeURIComponent(url.pathname.split('/').at(-1)));
    requireValue(kind?.os === record.os && kind.format === record.format, 'URL format/platform mismatch.');
    requireValue(record.variant === undefined || (typeof record.variant === 'string' && record.variant.trim()), 'Invalid edition variant.');
    requireValue(!seen.has(tuple(record)), 'Duplicate download tuple.'); seen.add(tuple(record));
  }
  return manifest;
}
export function mergeManifests(current, incoming) {
  if (current) validateManifest(current);
  const map = new Map((current?.downloads || []).map(record => [tuple(record), record]));
  for (const record of incoming) {
    validateManifest({schemaVersion: 1, appId: APP_ID, name: 'Name Everything Better', downloads: [record]});
    const old = map.get(tuple(record));
    if (!old || compareVersions(record.version, old.version) > 0) map.set(tuple(record), record);
    else if (record.version === old.version) requireValue(record.url === old.url && record.sha256 === old.sha256, 'Published installer bytes or URL changed at the same version.');
  }
  return validateManifest({schemaVersion: 1, appId: APP_ID, name: 'Name Everything Better', downloads: [...map.values()].sort((a, b) => tuple(a).localeCompare(tuple(b)))});
}

async function api(path) {
  const headers = {'Accept': 'application/vnd.github+json', 'User-Agent': 'NEB-Sweet-Suite-release-audit'};
  if (process.env.GH_TOKEN) headers.Authorization = `Bearer ${process.env.GH_TOKEN}`;
  const response = await fetch(`https://api.github.com/repos/${REPO}/${path}`, {headers});
  requireValue(response.ok, `GitHub ${path}: HTTP ${response.status}`);
  return response.json();
}
async function published(tag) {
  tagVersion(tag);
  const release = await api(`releases/tags/${tag}`);
  requireValue(!release.draft && !release.prerelease && release.published_at, 'Only final public releases can enter the manifest.');
  return release;
}
async function download(url, target) {
  requireValue(new URL(url).protocol === 'https:', 'Installer must use HTTPS.');
  const response = await fetch(url);
  requireValue(response.status === 200 && new URL(response.url).protocol === 'https:', `Installer URL is not live: ${url} (${response.status}).`);
  const hash = createHash('sha256');
  let size = 0, handle;
  if (target) {await mkdir(dirname(target), {recursive: true}); handle = await import('node:fs/promises').then(fs => fs.open(target, 'w'));}
  try {
    for await (const chunk of response.body) {
      size += chunk.length; requireValue(size < 1_000_000_000, 'Installer exceeds audit size limit.'); hash.update(chunk);
      if (handle) await handle.writeFile(chunk);
    }
  } finally {await handle?.close();}
  requireValue(size > 0, 'Empty installer.');
  return {sha256: hash.digest('hex'), size};
}
async function sidecar(path, version) {
  const data = await json(path);
  requireValue(data.appId === APP_ID && data.version === version, `Incorrect portable version sidecar: ${path}`);
  return data;
}
async function elfArch(path) {
  const data = await readFile(path);
  requireValue(data.subarray(0, 4).toString('hex') === '7f454c46' && data[4] === 2 && data[5] === 1, 'Expected a 64-bit little-endian ELF binary.');
  const arch = {62: 'x64', 183: 'arm64'}[data.readUInt16LE(18)];
  requireValue(arch, 'Unknown ELF architecture.'); return arch;
}
export function verifyMacSignature(app) {
  run('codesign', ['--verify', '--deep', '--strict', '--verbose=2', app]);
  const signature = spawnSync('codesign', ['--display', '--verbose=4', app], {encoding: 'utf8', timeout: 30000});
  const details = signature.stderr || '';
  requireValue(signature.status === 0 && /^Identifier=com\.nameeverythingbetter\.desktop$/m.test(details)
    && !details.includes('Sealed Resources=none') && !details.includes('Info.plist=not bound'), 'The app bundle signature does not seal its resources and Info.plist.');
  const assessment = spawnSync('spctl', ['--assess', '--type', 'execute', '--verbose=2', app], {encoding: 'utf8', timeout: 60000});
  return {verified: true, type: details.includes('Signature=adhoc') ? 'ad-hoc' : 'certificate', gatekeeperAccepted: assessment.status === 0};
}
async function macApp(folder, version) {
  const apps = (await readdir(folder)).filter(name => name.endsWith('.app'));
  requireValue(apps.length === 1, 'Expected exactly one Mac app.');
  const app = join(folder, apps[0]), plist = JSON.parse(run('plutil', ['-convert', 'json', '-o', '-', join(app, 'Contents/Info.plist')]));
  requireValue(plist.CFBundleIdentifier === 'com.nameeverythingbetter.desktop' && plist.CFBundleShortVersionString === version && plist.CFBundleVersion === version && plist.CFBundleDisplayName === PRODUCT, 'Incorrect Mac bundle identity/version.');
  const executable = join(app, 'Contents/MacOS', plist.CFBundleExecutable);
  const architectures = run('lipo', ['-archs', executable]).split(/\s+/).sort();
  const arch = architectures.join(' ') === 'arm64 x86_64' ? 'universal' : architectures.length === 1 ? {arm64: 'arm64', x86_64: 'x64'}[architectures[0]] : null;
  requireValue(arch, 'Unexpected Mach-O architecture.');
  await sidecar(join(app, 'Contents/Resources/app-version.json'), version);
  const codeSignature = verifyMacSignature(app);
  return {arch, version: plist.CFBundleShortVersionString, bundleIdentifier: plist.CFBundleIdentifier, displayName: plist.CFBundleDisplayName, executable: `Contents/MacOS/${plist.CFBundleExecutable}`, sidecar: 'Contents/Resources/app-version.json', codeSignature};
}
async function inspectMac(file, format, version, work) {
  const out = join(work, 'unpacked'); await mkdir(out);
  if (format === 'dmg') {
    run('hdiutil', ['attach', '-readonly', '-nobrowse', '-mountpoint', out, file]);
    try {return await macApp(out, version);} finally {run('hdiutil', ['detach', out]);}
  }
  const names = run('tar', ['-tzf', file]).split('\n');
  requireValue(names.every(name => !name.startsWith('/') && !name.split('/').includes('..')), 'Unsafe tar member.');
  run('tar', ['-xzf', file, '-C', out]); return macApp(out, version);
}
async function inspectLinux(file, format, version, work) {
  const out = join(work, 'unpacked'); await mkdir(out);
  if (format === 'deb') {
    const pkg = run('dpkg-deb', ['-f', file, 'Package']), actual = run('dpkg-deb', ['-f', file, 'Version']), architecture = run('dpkg-deb', ['-f', file, 'Architecture']);
    requireValue(pkg === 'name-everything-better-v2-5' && actual === version, 'Incorrect DEB package identity/version.');
    run('dpkg-deb', ['-x', file, out]);
    const arch = await elfArch(join(out, 'usr/bin/name-everything-better'));
    requireValue(({x64: 'amd64', arm64: 'arm64'})[arch] === architecture, 'DEB metadata/binary architecture mismatch.');
    return {arch, version: actual, package: pkg, architecture, executable: '/usr/bin/name-everything-better'};
  }
  run('chmod', ['+x', file]);
  const result = spawnSync(file, ['--appimage-extract'], {cwd: out, timeout: 180000, stdio: ['ignore', 'ignore', 'pipe']});
  requireValue(result.status === 0, `AppImage extraction failed: ${result.stderr?.toString()}`);
  const binary = join(out, 'squashfs-root/usr/bin/name-everything-better');
  const arch = await elfArch(binary), runtimeArch = await elfArch(file);
  requireValue(arch === runtimeArch, 'AppImage runtime/payload architectures differ.');
  const data = await sidecar(join(dirname(binary), 'app-version.json'), version);
  return {arch, version: data.version, executable: 'squashfs-root/usr/bin/name-everything-better', sidecar: 'squashfs-root/usr/bin/app-version.json'};
}
async function inspectWindows(file, version, work) {
  const baseline = join(work, 'baseline-2.5.0.exe');
  const digest = await download(`https://github.com/${REPO}/releases/download/desktop-v2.5.0/Name.Everything.Better.V2_5_2.5.0_x64-setup.exe`, baseline);
  requireValue(digest.sha256 === 'fb83fa682836e3cbc6d5b1eeeb96d575e2fcdd3f5ca03aa9fa21da1ad7dc52c3', 'The published baseline installer bytes changed.');
  return JSON.parse(run('pwsh', ['-NoProfile', '-File', join(tools, 'verify-windows-package.ps1'), '-Installer', file, '-Baseline', baseline, '-Version', version], {timeout: 300000}));
}

export async function audit(tag, os, output) {
  requireValue(({darwin: 'macos', win32: 'windows', linux: 'linux'})[process.platform] === os, 'Run package audits on their native OS.');
  const version = tagVersion(tag), release = await published(tag);
  const assets = release.assets.filter(asset => assetKind(asset.name)?.os === os);
  const work = await mkdtemp(join(tmpdir(), 'neb-suite-audit-'));
  const evidence = [];
  try {
    for (const [index, asset] of assets.entries()) {
      const dir = join(work, String(index)); await mkdir(dir);
      const file = join(dir, asset.name), {format} = assetKind(asset.name);
      const digest = await download(asset.browser_download_url, file);
      requireValue(digest.size === asset.size, 'Downloaded size differs from release asset.');
      if (asset.digest) requireValue(asset.digest === `sha256:${digest.sha256}`, 'Release digest differs from downloaded bytes.');
      const observed = os === 'macos' ? await inspectMac(file, format, version, dir)
        : os === 'linux' ? await inspectLinux(file, format, version, dir) : await inspectWindows(file, version, dir);
      requireValue(observed.version === version, 'Installed version differs from desktop tag.');
      evidence.push({record: {version: observed.version, os, arch: observed.arch, format, url: asset.browser_download_url, sha256: digest.sha256}, filename: asset.name, size: digest.size, observed});
    }
    const report = {appId: APP_ID, tag, verified: true, os, verifiedAt: new Date().toISOString(), evidence};
    await writeJson(output, report); return report;
  } finally {await rm(work, {recursive: true, force: true});}
}

export async function verifyBuilt(os, folder, output) {
  requireValue(({darwin: 'macos', win32: 'windows', linux: 'linux'})[process.platform] === os, 'Use a native package runner.');
  const {version} = await import('./sync-version.mjs').then(module => module.releaseVersion());
  const files = [];
  async function walk(dir) {
    for (const entry of await readdir(dir, {withFileTypes: true})) {
      const path = join(dir, entry.name);
      if (entry.isDirectory() && !entry.name.endsWith('.app')) await walk(path);
      else if (entry.isFile() && assetKind(entry.name)?.os === os) files.push(path);
    }
  }
  await walk(resolve(folder));
  const requiredFormats = os === 'macos' ? ['dmg'] : FORMATS[os];
  requireValue(requiredFormats.every(format => files.some(file => assetKind(file)?.format === format)), 'Missing built installer formats.');
  const work = await mkdtemp(join(tmpdir(), 'neb-built-audit-')), evidence = [];
  try {
    for (const [index, file] of files.entries()) {
      const dir = join(work, String(index)); await mkdir(dir);
      const {format} = assetKind(file);
      const observed = os === 'macos' ? await inspectMac(file, format, version, dir)
        : os === 'linux' ? await inspectLinux(file, format, version, dir) : await inspectWindows(file, version, dir);
      evidence.push({file: file.split(/[\\/]/).at(-1), format, observed});
    }
    await writeJson(output, {appId: APP_ID, version, os, verified: true, evidence});
  } finally {await rm(work, {recursive: true, force: true});}
}

async function latestCheck(manifest) {
  // Older, platform-specific releases must not roll another platform backward.
  for (let page = 1; ; page++) {
    const releases = await api(`releases?per_page=100&page=${page}`);
    for (const release of releases.filter(item => !item.draft && !item.prerelease && /^desktop-v\d+\.\d+\.\d+$/.test(item.tag_name))) {
      const version = tagVersion(release.tag_name);
      for (const asset of release.assets) {
        const kind = assetKind(asset.name); if (!kind) continue;
        const arch = /(?:aarch64|arm64)/i.test(asset.name) ? 'arm64' : /(?:amd64|x64)/i.test(asset.name) ? 'x64' : /universal/i.test(asset.name) ? 'universal' : null;
        requireValue(arch, `Unrecognized installer architecture; add a native audit for ${asset.name}.`);
        const current = manifest.downloads.find(record => tuple(record) === tuple({...kind, arch}));
        requireValue(current && compareVersions(current.version, version) >= 0, `Newer/unverified public installer requires an audit: ${asset.name}.`);
      }
    }
    if (releases.length < 100) break;
  }
}
export async function publishManifest(reportsDir, output, evidenceFile) {
  const files = (await readdir(reportsDir)).filter(name => name.endsWith('.json'));
  requireValue(files.length === 3, 'Expected independent Mac, Windows and Linux audit reports.');
  const reports = await Promise.all(files.map(name => json(join(reportsDir, name))));
  requireValue(new Set(reports.map(report => report.os)).size === 3, 'Duplicate/missing platform audit.');
  const incoming = [];
  for (const report of reports) {
    requireValue(report.verified === true && report.appId === APP_ID && Array.isArray(report.evidence), 'Unverified audit report.');
    for (const entry of report.evidence) {
      requireValue(entry.record.os === report.os && entry.observed.version === entry.record.version && entry.observed.arch === entry.record.arch
        && tagVersion(report.tag) === entry.record.version, 'Audit evidence does not match manifest record.');
      incoming.push(entry.record);
    }
  }
  const current = await json(output).catch(error => {if (error.code !== 'ENOENT') throw error; return null;});
  const manifest = mergeManifests(current, incoming);
  await latestCheck(manifest);
  for (const record of manifest.downloads) {
    await published(`desktop-v${record.version}`);
    const digest = await download(record.url);
    requireValue(digest.sha256 === record.sha256, `Final public checksum mismatch: ${record.url}`);
  }
  await writeJson(evidenceFile, {appId: APP_ID, verifiedAt: new Date().toISOString(), reports});
  await writeJson(output, manifest); return manifest;
}

if (isEntryPoint(import.meta.url)) {
  const [command, a, b, c] = process.argv.slice(2);
  if (command === 'audit') await audit(process.env.SWEET_SUITE_TAG, a, b);
  else if (command === 'built') await verifyBuilt(a, b, c);
  else if (command === 'publish') await publishManifest(a, b, c);
  else if (command === 'validate') validateManifest(await json(a));
  else throw new Error('Use audit OS REPORT, built OS FOLDER REPORT, publish REPORTS MANIFEST EVIDENCE, or validate MANIFEST.');
}
