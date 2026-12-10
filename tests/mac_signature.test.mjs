import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, copyFile, rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {verifyMacSignature} from '../desktop/sweet-suite-release.mjs';

test('Mac release checks reject unsealed or modified bundles and accept a sealed ad-hoc bundle', {skip: process.platform !== 'darwin'}, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'neb-signature-test-'));
  const app = join(dir, 'Fixture.app');
  try {
    await mkdir(join(app, 'Contents/MacOS'), {recursive: true});
    await mkdir(join(app, 'Contents/Resources'));
    await copyFile('/usr/bin/true', join(app, 'Contents/MacOS/test'));
    await writeFile(join(app, 'Contents/Info.plist'), '<?xml version="1.0"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>com.nameeverythingbetter.desktop</string><key>CFBundleExecutable</key><string>test</string><key>CFBundlePackageType</key><string>APPL</string></dict></plist>');
    const resource = join(app, 'Contents/Resources/app-version.json');
    await writeFile(resource, '{"appId":"nameeverythingbetter","version":"2.6.1"}');
    assert.throws(() => verifyMacSignature(app));
    execFileSync('codesign', ['--force', '--sign', '-', '--identifier', 'com.nameeverythingbetter.desktop', app]);
    const signature = verifyMacSignature(app);
    assert.equal(signature.verified, true);
    assert.equal(signature.type, 'ad-hoc');
    await writeFile(resource, '{"tampered":true}');
    assert.throws(() => verifyMacSignature(app));
  } finally {await rm(dir, {recursive: true, force: true});}
});
