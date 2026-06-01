const { Tray, Menu, nativeImage, app, dialog } = require("electron");
const path = require("path");
const { execSync } = require("child_process");
const {
  getLayouts,
  saveLayout,
  deleteLayout,
  updateLayoutWindows,
} = require("./layouts");
const {
  captureCurrentWindows,
  restoreLayout,
  getWindowAppKey,
} = require("./windows");
const {
  checkAccessibilityPermission,
  requestAccessibilityPermission,
} = require("./permissions");

const isJa = app.getLocale().startsWith("ja");
const t = {
  appName: isJa ? "Displave" : "Displave",
  saveLayout: isJa ? "配置を保存" : "Save Layout",
  noLayouts: isJa ? "保存済みレイアウトなし" : "No saved layouts",
  apply: isJa ? "適用" : "Apply",
  delete: isJa ? "削除" : "Delete",
  saving: isJa ? "保存中..." : "Saving...",
  restoring: isJa ? "復元中..." : "Restoring...",
  restoringLayout: (name) =>
    isJa ? `「${name}」を復元中...` : `Restoring "${name}"...`,
  restoringApp: (name, index, total) =>
    isJa
      ? `復元中... ${name} (${index}/${total})`
      : `Restoring... ${name} (${index}/${total})`,
  skippingApp: (name) =>
    isJa ? `スキップ... ${name}` : `Skipping... ${name}`,
  checkPermissions: isJa ? "権限チェック" : "Check Permissions",
  quit: isJa ? "終了" : "Quit",
  inputPrompt: isJa ? "レイアウト名を入力" : "Enter layout name",
  inputDefault: isJa ? "例: 開発モード" : "e.g. Dev Mode",
  inputSave: isJa ? "保存" : "Save",
  inputCancel: isJa ? "キャンセル" : "Cancel",
  noWindowsMsg: isJa ? "ウィンドウを取得できませんでした" : "No windows found",
  noWindowsDetail: isJa
    ? "アクセシビリティ権限が付与されているか確認してください。"
    : "Make sure accessibility permissions are granted.",
  savedMsg: (name) => (isJa ? `「${name}」を保存しました` : `"${name}" saved`),
  savedDetail: (n) =>
    isJa
      ? `${n} 個のウィンドウを記録しました。`
      : `${n} window${n === 1 ? "" : "s"} captured.`,
  prunedMsg: (name, n) =>
    isJa
      ? `「${name}」から見つからないアプリを削除しました`
      : `Removed missing app${n === 1 ? "" : "s"} from "${name}"`,
  prunedDetail: (names) =>
    isJa
      ? `次回からは復元対象に含めません: ${names}`
      : `They will no longer be included next time: ${names}`,
  deleteConfirm: (name) =>
    isJa ? `「${name}」を削除しますか？` : `Delete "${name}"?`,
  deleteBtn: isJa ? "削除" : "Delete",
  cancelBtn: isJa ? "キャンセル" : "Cancel",
  permOkMsg: isJa
    ? "アクセシビリティ権限が有効です"
    : "Accessibility permission is enabled.",
  ok: "OK",
};

class TrayManager {
  constructor() {
    this.tray = null;
    this.busyLabel = null;
  }

  init() {
    this.tray = new Tray(this.createIcon());
    this.tray.setToolTip("Displave");
    this.tray.on("click", () => {
      this.tray.popUpContextMenu();
    });
    this.rebuildMenu();
  }

  createIcon() {
    try {
      const iconPath = path.join(__dirname, "../../assets/tray-icon.png");
      const img = nativeImage.createFromPath(iconPath);
      img.setTemplateImage(true);
      return img;
    } catch {
      return nativeImage.createEmpty();
    }
  }

  updateIcon() {
    this.tray?.setImage(this.createIcon());
  }

  setBusy(label, title = label) {
    this.busyLabel = label;
    this.tray?.setTitle(title);
    this.tray?.setToolTip(label);
    this.rebuildMenu();
  }

  clearBusy() {
    this.busyLabel = null;
    this.tray?.setTitle("");
    this.tray?.setToolTip("Displave");
    this.rebuildMenu();
  }

  rebuildMenu() {
    const layouts = getLayouts();
    const isBusy = Boolean(this.busyLabel);

    const layoutItems =
      layouts.length > 0
        ? layouts.map((layout) => ({
            label: layout.name,
            enabled: !isBusy,
            submenu: [
              {
                label: t.apply,
                enabled: !isBusy,
                click: () => this.handleApply(layout),
              },
              { type: "separator" },
              {
                label: t.delete,
                enabled: !isBusy,
                click: () => this.handleDelete(layout),
              },
            ],
          }))
        : [{ label: t.noLayouts, enabled: false }];

    const menu = Menu.buildFromTemplate([
      { label: t.appName, enabled: false },
      { type: "separator" },
      ...(isBusy
        ? [{ label: this.busyLabel, enabled: false }, { type: "separator" }]
        : []),
      {
        label: t.saveLayout,
        accelerator: "CmdOrCtrl+Shift+S",
        enabled: !isBusy,
        click: () => this.handleSave(),
      },
      { type: "separator" },
      ...layoutItems,
      { type: "separator" },
      {
        label: t.checkPermissions,
        enabled: !isBusy,
        click: () => this.handleCheckPermissions(),
      },
      { type: "separator" },
      { label: t.quit, role: "quit" },
    ]);

    this.tray.setContextMenu(menu);
  }

  async handleSave() {
    if (this.busyLabel) return;

    if (!checkAccessibilityPermission()) {
      requestAccessibilityPermission();
      return;
    }

    const name = nativeInputDialog(t.inputPrompt, t.inputDefault);
    if (!name) return;

    this.setBusy(t.saving);
    try {
      const windows = await captureCurrentWindows();
      if (windows.length === 0) {
        dialog.showMessageBoxSync({
          type: "warning",
          title: "Displave",
          message: t.noWindowsMsg,
          detail: t.noWindowsDetail,
          buttons: [t.ok],
        });
        return;
      }

      saveLayout(name, windows);

      dialog.showMessageBoxSync({
        type: "info",
        title: "Displave",
        message: t.savedMsg(name),
        detail: t.savedDetail(windows.length),
        buttons: [t.ok],
      });
    } finally {
      this.clearBusy();
    }
  }

  async handleApply(layout) {
    if (this.busyLabel) return;

    if (!checkAccessibilityPermission()) {
      requestAccessibilityPermission();
      return;
    }

    let restoreResult = null;

    this.setBusy(t.restoringLayout(layout.name), t.restoring);
    try {
      restoreResult = await restoreLayout(layout.windows, {
        onProgress: ({ appName, index, total }) => {
          this.setBusy(t.restoringApp(appName, index, total), t.restoring);
        },
        onSkipped: ({ appName }) => {
          this.setBusy(t.skippingApp(appName), t.restoring);
        },
      });
    } finally {
      this.clearBusy();
    }

    const cleanup = this.updateLayoutAfterRestore(layout, restoreResult);
    if (cleanup.removedApps.length > 0) {
      dialog.showMessageBoxSync({
        type: "warning",
        title: "Displave",
        message: t.prunedMsg(layout.name, cleanup.removedApps.length),
        detail: t.prunedDetail(cleanup.removedApps.join(", ")),
        buttons: [t.ok],
      });
    }
  }

  updateLayoutAfterRestore(layout, result) {
    const removedKeys = new Set((result?.skippedApps || []).map((a) => a.key));
    const fallbackKeys = new Set(
      (result?.fallbackApps || []).map((a) => a.key),
    );
    const removedApps = [];
    let changed = false;

    if (removedKeys.size === 0 && fallbackKeys.size === 0) {
      return { removedApps };
    }

    const nextWindows = [];
    for (const win of layout.windows) {
      const key = getWindowAppKey(win);

      if (removedKeys.has(key)) {
        if (!removedApps.includes(win.appName)) removedApps.push(win.appName);
        changed = true;
        continue;
      }

      if (fallbackKeys.has(key) && win.bundleId !== "missing value") {
        nextWindows.push({ ...win, bundleId: "missing value" });
        changed = true;
      } else {
        nextWindows.push(win);
      }
    }

    if (changed) {
      const updated = updateLayoutWindows(layout.id, nextWindows);
      if (updated) {
        layout.windows = updated.windows;
        layout.updatedAt = updated.updatedAt;
        this.rebuildMenu();
      }
    }

    return { removedApps };
  }

  handleDelete(layout) {
    const result = dialog.showMessageBoxSync({
      type: "question",
      title: "Displave",
      message: t.deleteConfirm(layout.name),
      buttons: [t.deleteBtn, t.cancelBtn],
      defaultId: 1,
      cancelId: 1,
    });

    if (result === 0) {
      deleteLayout(layout.id);
      this.rebuildMenu();
    }
  }

  handleCheckPermissions() {
    if (checkAccessibilityPermission()) {
      dialog.showMessageBoxSync({
        type: "info",
        title: "Displave",
        message: t.permOkMsg,
        buttons: [t.ok],
      });
    } else {
      requestAccessibilityPermission();
    }
  }
}

function nativeInputDialog(prompt, defaultAnswer = "") {
  try {
    const escaped = defaultAnswer.replace(/"/g, '\\"');
    const result = execSync(
      `osascript -e 'display dialog "${prompt}" default answer "${escaped}" with title "Displave" buttons {"${t.inputCancel}", "${t.inputSave}"} default button "${t.inputSave}"'`,
      { encoding: "utf8", timeout: 60000 },
    ).trim();

    const match = result.match(/text returned:(.*)/);
    const name = match ? match[1].trim() : "";
    return name || null;
  } catch {
    return null;
  }
}

module.exports = { TrayManager };
