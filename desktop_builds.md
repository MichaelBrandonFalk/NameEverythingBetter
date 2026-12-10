# Name Everything Better V2 Desktop Apps

The V2 desktop apps package the same Movies and Captions, Art and profile editor as the website. Naming works offline. Windows, Linux and macOS share the JavaScript naming engine. Previous V1 Mac downloads remain available.

## Downloads

Installers are published on the [latest desktop release page](https://github.com/MichaelBrandonFalk/NameEverythingBetter/releases/latest).

- Windows 10/11, 64-bit: download the setup.exe installer. It installs Microsoft WebView2 if needed; this first-time runtime installation may require an internet connection.
- Linux Mint 21/22, 64-bit: download the .deb package and open it with the package installer. Alternatively, run `sudo apt install ./<downloaded-file>.deb` from the folder containing the download. This installs the required GTK/WebKit packages.
- Linux portable option: download the .AppImage, allow executing it in Properties > Permissions, and launch it. Mint may need libfuse2 and libwebkit2gtk-4.1-0 installed. If the AppImage will not launch, use the DEB package.
- macOS: download the .dmg. The V2 app has a separate versioned name from the older Mac app.

The Mac package is ad-hoc signed for bundle integrity but is not Apple-notarized. Windows installers are not publisher-signed. macOS may require per-app approval in Privacy & Security, and Windows may show publisher checks. Installation should follow your organization's policy. Build verification does not replace a hands-on test on your own Windows or Mint system.

## Profiles

Use Advanced Settings to make an editable profile, add types, change recipes and save. Export and import profiles to move them between platforms. See [naming_profiles.md](naming_profiles.md).

Copy actions use the native clipboard. CSV and profile exports open the system Save dialog. Profile imports open the system file picker. No file processing or naming service is required.

## Build from source

The native wrapper uses [Tauri v2](https://v2.tauri.app/start/prerequisites/). Install its platform prerequisites, Rust and Node.js, then:

```bash
cd desktop
npm ci
npm run build
```

The prepare-site step copies a small, explicit list of frontend files into desktop/site. It does not package the workspace or old app downloads. Installers are written into desktop/src-tauri/target/release/bundle.

GitHub Actions builds each platform natively through .github/workflows/desktop.yml. A manual workflow run creates draft release assets for verification. Published versions should get a new release tag and version rather than replacing old assets.

The app stores profiles under Tauri's local webview storage for com.nameeverythingbetter.desktop. The stable application identifier preserves profiles across V2 updates.

## V2.1 episode workflows

V2.1 adds Vertical Episodes in both Movies and Captions and PathMaker. Episode Selection supports manual ranges/lists with an explicitly entered house number per episode, or Excel/CSV upload using a task-specific template. Batch outputs download as real Excel workbooks. PathMaker includes the full S3 destination for every horizontal and vertical file. Earlier desktop releases remain available under their original release tags.

## V2.2 profile rules export

V2.2 adds Export This Profile's Rules As Text Document in Advanced Settings. It creates a readable .txt guide for the selected saved standard or custom profile. Native apps use the system Save dialog. JSON profile export/import remains available separately.

## V2.3 channel configuration

All MOV types now include a Channel Configuration dropdown, defaulting to Stereo audio only (`20`). Other choices are Surround audio only (`51`), Stems only (`DME`), and 8, 12, 14, 16 or 18 tracks (`8trk`, `12trk`, `14trk`, `16trk`, `18trk`). The code appears between the house number and language suffix, including horizontal and vertical outputs in PathMaker. Captions, art, external references and folder paths are unchanged.

Episode input templates include `channel_configuration`. Older spreadsheets without that column, and blank cells, default to stereo. Existing custom profiles remain unchanged; make a fresh editable copy of NEB Standard, or add the dropdown and `{audio_trk}` token to custom MOV recipes. Earlier releases remain available.

## V2.4 Spanish language code

Spanish now uses `es` consistently for video and caption names, art names, and localized folders such as `feature_es` and `s03_es`. Spanish house numbers still use `LAS` followed by seven digits. English naming is unchanged. Legacy saved/imported `las` language settings upgrade once; other custom settings and recipes are preserved. Previous releases remain available.

## V2.5 Virtual Screening art

Virtual Screening now shares Movie's required art types, ratios, highest-resolution dimensions and Axinom/syndication tags. Filenames retain `_virtual_screening_`. One-at-a-time naming supports Cover Art, Background Art and Title Treatment. Virtual Screening Episode is unchanged. NEB Standard and newly created profile copies use these requirements; existing custom profiles retain their saved requirements.

## Sweet Suite integration and desktop releases

Sweet Suite app ID: `nameeverythingbetter`.
Manifest: `https://michaelbrandonfalk.github.io/NameEverythingBetter/sweet-suite-release.json`.
This is packaging metadata, not an updater. NEB neither installs Sweet Suite nor checks for updates itself.

The canonical numeric desktop version is `desktop/release.json`. Change only its `version`, then run `node desktop/sync-version.mjs`. This derives package.json, package-lock.json, Cargo.toml, Cargo.lock, tauri.conf.json and app-version.json. CI and beforeBuild reject drift. Use stable MAJOR.MINOR.PATCH; browser labels and historical branded names are not version sources.

The product name is deliberately frozen at `Name Everything Better V2_5`. Tauri uses it for the NSIS uninstall key and DEB package name. Do not increment that suffix: it would create a separate installed identity. Actual installed versions come from the numeric package metadata.

| Platform | Stable installed identity | Version source |
| --- | --- | --- |
| macOS | `com.nameeverythingbetter.desktop`; `Name Everything Better V2_5.app` | CFBundleShortVersionString and CFBundleVersion |
| Windows | `Software\Microsoft\Windows\CurrentVersion\Uninstall\Name Everything Better V2_5`; DisplayName `Name Everything Better V2_5` | DisplayVersion and executable ProductVersion/FileVersion |
| Linux DEB | Package `name-everything-better-v2-5`; executable `/usr/bin/name-everything-better` | DEB Version |
| Mac portable tar.gz | `Name Everything Better V2_5.app/Contents/MacOS/name-everything-better` | Plist metadata, plus `Contents/Resources/app-version.json` |
| Linux AppImage | AppDir `usr/bin/name-everything-better` | Adjacent AppDir `usr/bin/app-version.json` |

Portable sidecars contain `appId` and the same numeric `version`. From 2.6.1 onward the Mac sidecar lives in `Contents/Resources`, not the code-only `Contents/MacOS` directory. The AppImage sidecar is inside the squashfs AppDir, beside the payload executable, not beside the outer AppImage file. There is no loose portable Windows EXE release; its EXE is an NSIS installer. macOS DMG and tar.gz packages both contain the versioned app bundle. Published macOS downloads are Apple Silicon arm64; Windows EXE and Linux DEB/AppImage are x64. No Intel or universal Mac build is claimed.

Published 2.5.0 has real numeric Mac and DEB metadata but lacks portable sidecars. The older PyInstaller `Name Everything Better V1_38.app` has bundle identifier/display name `Name Everything Better V1_38` and a misleading CFBundleShortVersionString of `0.0.0` (directly inspected). Do not publish that placeholder as a release version. V1 archives and the separately named NEB+PathMaker/Verso apps remain legacy downloads; they are not alternate editions of this manifest.

Historical V2 releases used display names `Name Everything Better V2_0`, `V2_1`, `V2_2`, `V2_3`, `V2_4` and `V2_5`. The Mac bundle identifier stays `com.nameeverythingbetter.desktop`. Sweet Suite should recognize these display-name aliases and legacy NSIS/DEB identities derived from them (`name-everything-better-v2-0` through `name-everything-better-v2-5`). Older versioned identities may coexist. The 2.5.0-to-current Windows upgrade is explicitly tested; this integration does not uninstall separately identified historical packages.

On Linux, older differently named V2_0 through V2_4 DEBs may conflict over the shared executable path and require removing the old package before installing the current one. No automatic cross-identity migration is claimed. The current V2_5 DEB identity is retained, so future releases upgrade that package normally.

### Publish a desktop release

1. Update `desktop/release.json`, run the sync script, and commit the derived files. Keep identifiers and productName unchanged.
2. Run Build Desktop Apps (or push the matching `desktop-vX.Y.Z` tag). Build checks read native package metadata, verify portable sidecars, and test the Windows upgrade from the immutable 2.5.0 installer. All checks must pass before publishing its draft release. Never rebuild an already public version.
3. Publish the release. Verify and publish Sweet Suite manifest runs on the published event. If a bot published the release without triggering another workflow, dispatch this workflow manually with its published desktop tag.
4. Independent Mac, Windows and Linux jobs download the exact public files, verify metadata and architecture, and compute SHA-256. Windows installs and checks the registry/executable; Linux reads DEB metadata and extracts the AppImage. Mac reads both DMG and tar.gz bundle plists and Mach-O architecture. These are metadata checks, not an interactive Mint or Windows UX test.
5. The publisher merges only verified tuples, preserves other platforms' latest records, checks for newer unverified public installers, and re-downloads all manifest URLs to validate final hashes. Same-version URL/hash replacement is rejected; older versions cannot roll records back. It commits only `sweet-suite-release.json` and `desktop/release-audits/<tag>.json`, then explicitly dispatches Pages.
6. Confirm the live root manifest matches the committed JSON. Full package observations and tested upgrade evidence are retained in the audit JSON and workflow artifacts. A failed platform audit blocks manifest publication; never fill missing records with guessed versions or checksums.

Older installer bytes, URLs, and tags are preserved. Per-record versions allow future platforms and installer formats to release independently. Existing package identities are frozen; installing a newer release over V2_5 replaces that identity rather than introducing V2_6.

If a hosted runner is unavailable, the same auditor can run on an available native machine: `SWEET_SUITE_TAG=desktop-vX.Y.Z node desktop/sweet-suite-release.mjs audit macos /tmp/suite-reports/macos.json` (use the matching OS). Collect the three native reports in one directory, then run `node desktop/sweet-suite-release.mjs publish /tmp/suite-reports sweet-suite-release.json desktop/release-audits/desktop-vX.Y.Z.json`. This still checks public URLs, final hashes, latest tuples and package observations; it does not permit guessed records. Commit the generated files and dispatch Pages manually. Record which native checks ran locally versus CI.

### Verified 2.6.0 receipt

The five final public artifacts are recorded with their filenames, URLs, hashes and observed package fields in `desktop/release-audits/desktop-v2.6.0.json`. Mac arm64 DMG and app.tar.gz metadata/sidecar checks passed in the initial native build and again against final public files on the local Mac. Final Windows x64 EXE and Linux x64 DEB/AppImage audits passed in native CI run `47935834834`; Windows installed 2.5.0, upgraded to 2.6.0 in the same registry key/directory, and verified ProductVersion/FileVersion. Linux checks ran on Ubuntu 22.04, not an interactive Mint desktop.

The duplicate Mac build and final Mac CI audit stayed queued and were cancelled; their completed Windows/Linux checks were retained. Publication used the documented fallback with the successful local Mac report plus the native Windows/Linux public-audit reports. The normal published-release workflow remains configured for future native CI audits. All 39 source tests passed locally, including the Windows CRLF regression, and the corrected Windows/Linux build checks passed. All five previously published 2.5.0 digests were checked against the original downloaded files and remain unchanged.

## 2.6.1 Mac signing repair and direct downloads

The 2.6.0 Mac package passed metadata checks but failed strict code-signature verification: the bundle lacked a complete resource seal. Metadata checks alone did not catch this. Do not redistribute the old Mac package as a repaired build; its published bytes remain unchanged.

2.6.1 explicitly enables ad-hoc bundle signing, moves the Mac version sidecar to `Contents/Resources/app-version.json`, and verifies the complete bundle with `codesign --verify --deep --strict` in both built installers and final public downloads. The audit records signature type and Gatekeeper assessment separately; a valid ad-hoc signature does not mean Apple notarization. CI also starts the signed Mac bundle and checks it remains running.

This build is not notarized. If macOS blocks first launch and the user trusts the download, use the per-app Open Anyway action in System Settings > Privacy & Security after trying to open it. Do not disable Gatekeeper globally. Developer ID credentials and Apple notarization are still needed for a fully Apple-verified distribution.

`desktop/render-download-links.mjs` generates explicit Mac DMG, Windows EXE, Linux Mint DEB and portable AppImage buttons from the verified Sweet Suite manifest. No button navigates to the GitHub release page. Mac links additionally require matching signature-verification evidence; old metadata-only receipts cannot enable them. Pages regenerates these links on every deployment. The native app links to the website for current installers rather than embedding stale installer URLs.

All native 2.6.1 build and public-download audit jobs completed successfully, including the Mac signature and signed-bundle startup checks. Final public Mac downloads also passed an independent local signature audit. See `desktop/release-audits/desktop-v2.6.1.json` for package observations and exact artifact checksums. The final source suite has 42 passing tests on the local Mac.
