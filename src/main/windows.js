const { execFileSync } = require("child_process");
const { screen } = require("electron");

// windowIndex: 1 = frontmost, higher = further back
const CAPTURE_SCRIPT = `
tell application "System Events"
  set windowList to {}
  set processList to every process whose background only is false and visible is true
  repeat with proc in processList
    set appName to name of proc
    set bundleId to bundle identifier of proc
    try
      set procWindows to every window of proc
      set winCount to count of procWindows
      repeat with i from 1 to winCount
        set win to item i of procWindows
        try
          set winTitle to name of win
          set winPos to position of win
          set winSize to size of win
          set winX to item 1 of winPos
          set winY to item 2 of winPos
          set winW to item 1 of winSize
          set winH to item 2 of winSize
          if winW > 50 and winH > 50 then
            set windowList to windowList & {appName & "|" & (bundleId as string) & "|" & winTitle & "|" & winX & "|" & winY & "|" & winW & "|" & winH & "|" & i}
          end if
        end try
      end repeat
    end try
  end repeat
  return windowList
end tell
`;

function escapeAppleScriptString(value) {
  return String(value || "")
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"');
}

function getWindowAppKey(win) {
  return win.bundleId && win.bundleId !== "missing value"
    ? win.bundleId
    : win.appName;
}

// Build an AppleScript to apply saved positions/sizes for all windows of one app.
// Matches by title first; falls back to index if the title has changed.
function buildRestoreScript(appName, appWindows) {
  const escapedApp = escapeAppleScriptString(appName);
  // Position/size blocks per window
  const windowBlocks = appWindows
    .map((win, listIdx) => {
      const escapedTitle = escapeAppleScriptString(win.windowTitle);
      return `
  -- Window ${listIdx + 1}: "${escapedTitle}"
  set targetWin to missing value
  repeat with w in wins
    if name of w is "${escapedTitle}" then
      set targetWin to w
      exit repeat
    end if
  end repeat
  if targetWin is missing value and (count of wins) >= ${listIdx + 1} then
    set targetWin to item ${listIdx + 1} of wins
  end if
  if targetWin is not missing value then
    set position of targetWin to {${win.x}, ${win.y}}
    set size of targetWin to {${win.width}, ${win.height}}
  end if`;
    })
    .join("\n");

  // Z-order: set index from back to front so frontmost ends up on top
  const sortedByIndex = [...appWindows].sort(
    (a, b) => (a.windowIndex || 1) - (b.windowIndex || 1),
  );
  const zOrderBlocks = sortedByIndex
    .map((win) => {
      const escapedTitle = escapeAppleScriptString(win.windowTitle);
      return `
  repeat with w in wins
    if name of w is "${escapedTitle}" then
      set index of w to 1
      exit repeat
    end if
  end repeat`;
    })
    .reverse()
    .join("\n");

  return `
tell application "System Events"
  set proc to first process whose name is "${escapedApp}"
  set wins to every window of proc
  if (count of wins) > 0 then
${windowBlocks}
${zOrderBlocks}
  end if
end tell
`;
}

function hasBundleId(win) {
  return Boolean(win.bundleId && win.bundleId !== "missing value");
}

function buildLaunchByBundleScript(bundleId) {
  const escaped = escapeAppleScriptString(bundleId);
  return `tell application id "${escaped}" to activate`;
}

function buildLaunchByNameScript(appName) {
  const escaped = escapeAppleScriptString(appName);
  return `tell application "${escaped}" to activate`;
}

function runAppleScript(script) {
  execFileSync("/usr/bin/osascript", ["-e", script], {
    encoding: "utf8",
    timeout: 30000,
  });
}

function getScreenIndex(x, y, displays) {
  for (let i = 0; i < displays.length; i++) {
    const { bounds } = displays[i];
    if (
      x >= bounds.x &&
      x < bounds.x + bounds.width &&
      y >= bounds.y &&
      y < bounds.y + bounds.height
    ) {
      return i + 1;
    }
  }
  return 1;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runAppleScriptWithRetry(script, delays = [0, 100, 200, 300]) {
  let lastError = null;

  for (const delay of delays) {
    if (delay > 0) await sleep(delay);

    try {
      runAppleScript(script);
      return true;
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError;
}

function launchApp(win) {
  if (hasBundleId(win)) {
    try {
      runAppleScript(buildLaunchByBundleScript(win.bundleId));
      return { method: "bundleId", usedFallback: false };
    } catch (bundleErr) {
      try {
        runAppleScript(buildLaunchByNameScript(win.appName));
        return {
          method: "appName",
          usedFallback: true,
          fallbackFrom: "bundleId",
          fallbackError: bundleErr,
        };
      } catch (nameErr) {
        nameErr.bundleError = bundleErr;
        throw nameErr;
      }
    }
  }

  runAppleScript(buildLaunchByNameScript(win.appName));
  return { method: "appName", usedFallback: false };
}

async function captureCurrentWindows() {
  try {
    const result = execFileSync("/usr/bin/osascript", ["-e", CAPTURE_SCRIPT], {
      encoding: "utf8",
      timeout: 15000,
    }).trim();

    if (!result) return [];

    const displays = screen.getAllDisplays();

    return result
      .split(", ")
      .map((line) => {
        const parts = line.split("|");
        if (parts.length < 7) return null;

        const [appName, bundleId, windowTitle, xStr, yStr, wStr, hStr, idxStr] =
          parts;
        const x = parseInt(xStr, 10);
        const y = parseInt(yStr, 10);
        const width = parseInt(wStr, 10);
        const height = parseInt(hStr, 10);
        const windowIndex = parseInt(idxStr, 10) || 1;

        if (isNaN(x) || isNaN(y) || isNaN(width) || isNaN(height)) return null;

        return {
          appName: appName.trim(),
          bundleId: bundleId.trim(),
          windowTitle: windowTitle.trim(),
          x,
          y,
          width,
          height,
          windowIndex,
          screen: getScreenIndex(x, y, displays),
        };
      })
      .filter(Boolean);
  } catch (err) {
    console.error("Failed to capture windows:", err);
    return [];
  }
}

async function restoreLayout(windows, options = {}) {
  // Group by app — launch once, apply all windows together
  const appMap = new Map();
  for (const win of windows) {
    const key = getWindowAppKey(win);
    if (!appMap.has(key)) appMap.set(key, { win, windows: [] });
    appMap.get(key).windows.push(win);
  }

  const appEntries = [...appMap.values()];
  const totalApps = appEntries.length;
  const result = {
    restoredApps: [],
    fallbackApps: [],
    skippedApps: [],
    failedApps: [],
  };

  for (const [
    index,
    { win: firstWin, windows: appWindows },
  ] of appEntries.entries()) {
    const key = getWindowAppKey(firstWin);

    options.onProgress?.({
      appName: firstWin.appName,
      index: index + 1,
      total: totalApps,
    });

    let launchResult;
    try {
      launchResult = launchApp(firstWin);
    } catch (err) {
      const skippedApp = {
        key,
        appName: firstWin.appName,
        bundleId: firstWin.bundleId,
        windowCount: appWindows.length,
        reason: "launch_failed",
      };
      result.skippedApps.push(skippedApp);
      options.onSkipped?.(skippedApp);
      console.error(`Skipped ${firstWin.appName}:`, err.message);
      continue;
    }

    if (launchResult.usedFallback) {
      result.fallbackApps.push({
        key,
        appName: firstWin.appName,
        bundleId: firstWin.bundleId,
        windowCount: appWindows.length,
        from: launchResult.fallbackFrom,
        to: launchResult.method,
      });
    }

    try {
      await runAppleScriptWithRetry(
        buildRestoreScript(firstWin.appName, appWindows),
      );
      result.restoredApps.push({
        key,
        appName: firstWin.appName,
        bundleId: firstWin.bundleId,
        windowCount: appWindows.length,
        launchMethod: launchResult.method,
      });
    } catch (err) {
      const failedApp = {
        key,
        appName: firstWin.appName,
        bundleId: firstWin.bundleId,
        windowCount: appWindows.length,
        reason: "restore_failed",
      };
      result.failedApps.push(failedApp);
      console.error(`Failed to restore ${firstWin.appName}:`, err.message);
    }
  }

  return result;
}

module.exports = { captureCurrentWindows, restoreLayout, getWindowAppKey };
