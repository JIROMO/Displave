# Displave

[![license](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![release](https://img.shields.io/github/v/release/JIROMO/Displave)](https://github.com/JIROMO/Displave/releases)
[![downloads](https://img.shields.io/github/downloads/JIROMO/Displave/total)](https://github.com/JIROMO/Displave/releases)
[![website](https://img.shields.io/badge/website-displave.com-blue)](https://displave.com)
[![docs](https://img.shields.io/badge/docs-日本語-lightgrey)](https://displave.com)
[![docs](https://img.shields.io/badge/docs-English-lightgrey)](https://displave.com/en.html)

**Your workspace, one click away.**

Displave is a native Swift / AppKit macOS menu bar app that saves and restores window positions and sizes.

---

## Features

- **Save any layout** — Capture the position and size of every open window with one click
- **Apply instantly** — Windows snap back to exactly where you left them
- **Menu shortcut** — `⌘⇧S` (not a global hotkey)
- **Language** — Japanese for Japanese macOS preferred language; English otherwise (restart after changing language)
- **Menu bar only** — No dock icon, no distractions

## Requirements

- macOS 13 Ventura or later
- Apple Silicon
- Accessibility permission
- Xcode with macOS SDK to build

## Download

Existing v0.1.0 releases contain the old Electron version. Build the Swift version below.

## Usage

1. **Install** — Build below and copy the resulting Displave.app to Applications
2. **Grant permission** — System Settings → Privacy & Security → Accessibility → enable Displave
3. **Save a layout** — Arrange your windows, then click the menu bar icon → **Save Layout** (or `⌘⇧S`)
4. **Apply a layout** — Click the menu bar icon → hover over a saved layout → **Apply**
5. **Delete a layout** — Hover over a layout → **Delete**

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
