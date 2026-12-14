# Displave

[![license](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![website](https://img.shields.io/badge/website-displave.com-blue)](https://displave.com)
[![docs](https://img.shields.io/badge/docs-日本語-lightgrey)](https://displave.com)
[![docs](https://img.shields.io/badge/docs-English-lightgrey)](https://displave.com/en.html)

**Your workspace, one click away.**

Displave is a native Swift / AppKit macOS menu bar app that saves and restores window positions and sizes.

---

## Features

- **Save a layout** — Save the positions and sizes of visible apps’ windows as a named layout
- **Apply a layout** — Restore the positions and sizes of open windows whose app names and titles match
- **Menu shortcut** — Press `⌘⇧S` while the Displave menu is open
- **Language** — Japanese for Japanese macOS preferred language; English otherwise (restart after changing language)
- **Menu bar only** — No dock icon, no distractions

## Requirements

- macOS 13 Ventura or later
- Accessibility and System Events automation permissions
- Apple Silicon or Intel

## Distribution

Download the [Swift v0.2.0 universal DMG](https://github.com/JIROMO/Displave/releases/download/v0.2.0/Displave-0.2.0-universal.dmg) or [build from source](#development). Apple has not notarized this release, and macOS may block the first launch. See the [v0.2.0 release notes](https://github.com/JIROMO/Displave/releases/tag/v0.2.0) for details.

The [v0.1.0 release](https://github.com/JIROMO/Displave/releases/tag/v0.1.0) contains the legacy Electron DMG for Apple Silicon.

## Usage

1. **Install** — Open the DMG and drag Displave.app to Applications
2. **Grant permission** — System Settings → Privacy & Security → Accessibility → enable Displave. Allow System Events automation when prompted
3. **Save a layout** — Arrange your windows, then click the menu bar icon → **Save Layout** → enter a name → **Save**
4. **Apply a layout** — Click the menu bar icon → hover over a saved layout → **Apply**
5. **Delete a layout** — Hover over a layout → **Delete** to remove it immediately

## Development

```bash
xcodebuild -project Displave.xcodeproj -scheme Displave \
  -configuration Release -derivedDataPath build CODE_SIGN_IDENTITY=- build
open build/Build/Products/Release/Displave.app
```

Alternatively, open Displave.xcodeproj in Xcode and Run with My Mac selected.
Local signing is for personal use; public distribution requires separate signing and notarization.
Allow Accessibility and System Events automation when prompted.

The current Swift version restores already-open windows by application name and title.
It does not launch missing apps, restore stacking order, or remap changed display arrangements.
Layouts live at `~/Library/Application Support/Displave/layouts.json`; old Electron data is not automatically migrated.

Swift sources, Xcode configuration and icons are tracked. Build outputs, app bundles,
dependencies and Xcode user settings are ignored. Website files and Wrangler dependencies
remain for the project website.

## License

MIT
