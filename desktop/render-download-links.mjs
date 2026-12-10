import {readFile, writeFile, readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {validateManifest, compareVersions} from './sweet-suite-release.mjs';
import {isEntryPoint} from './sync-version.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
export function renderDownloadLinks(manifest, reports) {
  validateManifest(manifest);
  const pick = (os, format, arches) => manifest.downloads.filter(item => item.os === os && item.format === format && arches.includes(item.arch))
    .sort((a, b) => compareVersions(b.version, a.version))[0];
  const mac = pick('macos', 'dmg', ['arm64', 'universal']);
  const receipt = mac && reports.flatMap(report => report.reports || []).flatMap(report => report.evidence || [])
    .find(entry => entry.record.url === mac.url && entry.record.sha256 === mac.sha256 && entry.observed?.codeSignature?.verified === true);
  const options = [
    ...(receipt ? [{record: mac, label: mac.arch === 'universal' ? 'Mac Universal (.dmg)' : 'Mac Apple Silicon (.dmg)'}] : []),
    {record: pick('windows', 'exe', ['x64']), label: 'Windows (.exe)'},
    {record: pick('linux', 'deb', ['x64']), label: 'Linux Mint (.deb)'},
    {record: pick('linux', 'appimage', ['x64']), label: 'Linux portable (.AppImage)'},
  ].filter(item => item.record);
  const links = options.map(({record, label}, index) => `<a class="link-btn${index === 0 ? ' primary' : ' secondary'}" href="${escape(record.url)}" download>${label}</a>`).join('\n');
  const note = receipt
    ? (receipt.observed.codeSignature.gatekeeperAccepted ? 'Downloads the installer file directly.'
      : 'Mac: signature integrity verified, but not notarized by Apple. After trying to open it, macOS may require System Settings &gt; Privacy &amp; Security &gt; Open Anyway. Only approve the app if you trust its source.')
    : 'The Mac installer repair is being verified. A Mac download will appear here after its app-bundle signature passes verification.';
  return `<!-- desktop-downloads:start -->\n<div class="download-actions action-row">\n${links}\n</div>\n<p class="note">${note}</p>\n<!-- desktop-downloads:end -->`;
}
export async function generateDownloadLinks() {
  const manifest = JSON.parse(await readFile(join(root, 'sweet-suite-release.json'), 'utf8'));
  const dir = join(root, 'desktop/release-audits');
  const reports = [];
  for (const path of (await readdir(dir)).filter(path => path.endsWith('.json'))) reports.push(JSON.parse(await readFile(join(dir, path), 'utf8')));
  const links = renderDownloadLinks(manifest, reports);
  for (const path of ['index.html', 'pathmaker.html']) {
    const file = join(root, path), before = await readFile(file, 'utf8');
    const pattern = /<!-- desktop-downloads:start -->[\s\S]*?<!-- desktop-downloads:end -->/g;
    if (!pattern.test(before)) throw new Error(`Missing direct-download section: ${path}`);
    await writeFile(file, before.replace(pattern, links));
  }
}
if (isEntryPoint(import.meta.url)) await generateDownloadLinks();
