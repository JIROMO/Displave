import AppKit

private func localized(_ value: String) -> String {
    guard !(Locale.preferredLanguages.first ?? "en").hasPrefix("ja") else { return value }
    return ["配置を保存": "Save Layout", "保存済みレイアウトなし": "No saved layouts",
            "適用": "Apply", "削除": "Delete", "権限チェック": "Check Permissions",
            "終了": "Quit", "保存": "Save", "キャンセル": "Cancel",
            "レイアウト名を入力してください。": "Enter a layout name.",
            "例: 開発モード": "e.g. Development",
            "ウィンドウを取得できませんでした": "No windows found",
            "アクセシビリティ権限を確認してください。": "Please check Accessibility permission.",
            "保存しました": "Layout saved",
            "アクセシビリティ権限が有効です": "Accessibility permission is enabled."][value] ?? value
}

struct SavedWindow: Codable {
    var appName: String
    var bundleId: String
    var title: String
    var x: Int
    var y: Int
    var width: Int
    var height: Int
    var index: Int
}

struct Layout: Codable {
    var id = UUID().uuidString
    var name: String
    var createdAt = ISO8601DateFormatter().string(from: Date())
    var updatedAt = ISO8601DateFormatter().string(from: Date())
    var windows: [SavedWindow]
}

final class Store {
    private let url: URL
    init() {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Displave", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        url = dir.appendingPathComponent("layouts.json")
    }
    func load() -> [Layout] {
        guard let data = try? Data(contentsOf: url) else { return [] }
        return (try? JSONDecoder().decode([Layout].self, from: data)) ?? []
    }
    func save(_ layouts: [Layout]) {
        if let data = try? JSONEncoder().encode(layouts) { try? data.write(to: url, options: .atomic) }
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate {
    private let store = Store()
    private var layouts: [Layout] = []
    private var statusItem: NSStatusItem!
    private var menu: NSMenu!

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.accessory)
        layouts = store.load()
        if let appIcon = loadAppIcon() { NSApp.applicationIconImage = appIcon }
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        let menuIcon = loadAppIcon() ?? NSImage(systemSymbolName: "rectangle.3.group", accessibilityDescription: "Displave")
        menuIcon?.size = NSSize(width: 18, height: 18)
        statusItem.button?.image = menuIcon
        statusItem.button?.image?.isTemplate = false
        statusItem.button?.imageScaling = .scaleProportionallyDown
        statusItem.isVisible = true
        statusItem.button?.toolTip = "Displave - ウィンドウ配置"
        rebuildMenu()
        if !AXIsProcessTrusted() {
            let options = [kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary
            _ = AXIsProcessTrustedWithOptions(options)
        }
    }

    private func loadAppIcon() -> NSImage? {
        let candidates = [
            Bundle.main.url(forResource: "icon", withExtension: "icns"),
            URL(fileURLWithPath: FileManager.default.currentDirectoryPath).appendingPathComponent("assets/icon.icns")
        ].compactMap { $0 }
        for url in candidates where FileManager.default.fileExists(atPath: url.path) {
            if let image = NSImage(contentsOf: url) { return image }
        }
        return nil
    }

    private func rebuildMenu() {
        menu = NSMenu()
        let title = NSMenuItem(title: "Displave", action: nil, keyEquivalent: "")
        title.isEnabled = false; menu.addItem(title); menu.addItem(.separator())
        let save = NSMenuItem(title: "配置を保存", action: #selector(saveLayout), keyEquivalent: "s")
        save.keyEquivalentModifierMask = [.command, .shift]; save.target = self; menu.addItem(save)
        menu.addItem(.separator())
        if layouts.isEmpty {
            let empty = NSMenuItem(title: "保存済みレイアウトなし", action: nil, keyEquivalent: ""); empty.isEnabled = false; menu.addItem(empty)
        } else {
            for layout in layouts {
                let item = NSMenuItem(title: layout.name, action: nil, keyEquivalent: "")
                let sub = NSMenu(); let apply = NSMenuItem(title: "適用", action: #selector(applyLayout(_:)), keyEquivalent: ""); apply.target = self; apply.representedObject = layout.id; sub.addItem(apply)
                sub.addItem(.separator()); let del = NSMenuItem(title: "削除", action: #selector(deleteLayout(_:)), keyEquivalent: ""); del.target = self; del.representedObject = layout.id; sub.addItem(del)
                item.submenu = sub; menu.addItem(item)
            }
        }
        menu.addItem(.separator())
        let perm = NSMenuItem(title: "権限チェック", action: #selector(checkPermission), keyEquivalent: ""); perm.target = self; menu.addItem(perm)
        menu.addItem(.separator()); menu.addItem(withTitle: "終了", action: #selector(quit), keyEquivalent: "q").target = self
        for item in menu.items {
            if let submenu = item.submenu {
                for action in submenu.items { action.title = localized(action.title) }
            } else { item.title = localized(item.title) }
        }
        statusItem.menu = menu
    }

    @objc private func saveLayout() {
        let alert = NSAlert(); alert.messageText = "配置を保存"; alert.informativeText = "レイアウト名を入力してください。"
        let field = NSTextField(frame: NSRect(x: 0, y: 0, width: 250, height: 24)); field.placeholderString = "例: 開発モード"; alert.accessoryView = field
        alert.addButton(withTitle: "保存"); alert.addButton(withTitle: "キャンセル")
        alert.messageText = localized(alert.messageText)
        alert.informativeText = localized(alert.informativeText)
        field.placeholderString = localized("例: 開発モード")
        for button in alert.buttons { button.title = localized(button.title) }
        guard alert.runModal() == .alertFirstButtonReturn, !field.stringValue.isEmpty else { return }
        let windows = captureWindows(); guard !windows.isEmpty else { show("ウィンドウを取得できませんでした", "アクセシビリティ権限を確認してください。"); return }
        layouts.insert(Layout(name: field.stringValue, windows: windows), at: 0); store.save(layouts); rebuildMenu()
        show("保存しました", "\(windows.count) 個のウィンドウを記録しました。")
    }

    @objc private func applyLayout(_ sender: NSMenuItem) { guard let id = sender.representedObject as? String, let layout = layouts.first(where: {$0.id == id}) else { return }; restore(layout.windows) }
    @objc private func deleteLayout(_ sender: NSMenuItem) { guard let id = sender.representedObject as? String else { return }; layouts.removeAll{$0.id == id}; store.save(layouts); rebuildMenu() }
    @objc private func checkPermission() { if AXIsProcessTrusted() { show("アクセシビリティ権限が有効です", "") } else { let options = [kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary; _ = AXIsProcessTrustedWithOptions(options) } }
    @objc private func quit() { NSApp.terminate(nil) }

    private func run(_ script: String) -> String { var error: NSDictionary?; let result = NSAppleScript(source: script)?.executeAndReturnError(&error); return result?.stringValue ?? "" }
    private func captureWindows() -> [SavedWindow] {
        let script = #"""
tell application "System Events"
set out to ""
repeat with p in (every process whose background only is false and visible is true)
 repeat with w in (windows of p)
  try
   set q to position of w
   set s to size of w
   if (item 1 of s) > 50 and (item 2 of s) > 50 then set out to out & (name of p) & "\t" & (name of w) & "\t" & (item 1 of q) & "\t" & (item 2 of q) & "\t" & (item 1 of s) & "\t" & (item 2 of s) & "\n"
  end try
 end repeat
end repeat
return out
end tell
"""#
        return run(script).split(separator: "\n").compactMap { line in let p = line.split(separator: "\t", omittingEmptySubsequences: false); guard p.count == 6, let x=Int(p[2]), let y=Int(p[3]), let w=Int(p[4]), let h=Int(p[5]) else { return nil }; return SavedWindow(appName:String(p[0]), bundleId:"", title:String(p[1]), x:x,y:y,width:w,height:h,index:1) }
    }

    private func restore(_ windows: [SavedWindow]) {
        for w in windows {
            let app = w.appName.replacingOccurrences(of: "\\", with: "\\\\").replacingOccurrences(of: "\"", with: "\\\"")
            let title = w.title.replacingOccurrences(of: "\\", with: "\\\\").replacingOccurrences(of: "\"", with: "\\\"")
            let script = "tell application \"System Events\" to tell process \"\(app)\"\ntry\nset position of first window whose name is \"\(title)\" to {\(w.x), \(w.y)}\nset size of first window whose name is \"\(title)\" to {\(w.width), \(w.height)}\nend try\nend tell"
            _ = run(script)
        }
    }
    private func show(_ message: String, _ detail: String) { let a=NSAlert(); a.messageText=localized(message); a.informativeText=localized(detail); a.runModal() }
}

let app = NSApplication.shared
let delegate = AppDelegate(); app.delegate = delegate; app.run()
