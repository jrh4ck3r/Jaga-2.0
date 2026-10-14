# Drive C: Disk Space & Unwanted Cache Analysis Report

> **Scan Date:** October 13, 2026  
> **Status:** **UPDATED** — 2 Approved Targets Cleaned (**6.71 GB Free Space Restored**)

---

## 1. Executive Summary & Disk Status

| Drive | Total Size | Used Space | Free Space | % Free | Health Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **C:** (System) | **231.19 GB** | **224.48 GB** | **6.71 GB** | **2.9%** | 🟡 **Recovered (~7 GB Restored)** |
| **D:** (Workspace) | 244.14 GB | 229.86 GB | 14.28 GB | 5.8% | ⚠️ Low |
| **E:** (Secondary) | 475.25 GB | 435.40 GB | 39.85 GB | 8.4% | ✅ Available space |
| **H:** (Secondary) | 57.92 GB | 6.71 GB | 51.21 GB | 88.4% | ✅ Plenty of space |

---

## 2. High-Level Space Distribution on Drive C:

```
Drive C: (231.19 GB)
 ├── User Profile (C:\Users\HP)           : ~85.2 GB  (36.8%)
 │    ├── AppData\Local                   : 36.56 GB
 │    ├── AppData\Roaming                 : 27.46 GB
 │    ├── Desktop                         : 14.79 GB
 │    ├── AI & Dev Homes (.lmstudio, etc.): 10.50 GB
 │    └── Downloads, Pictures, OneDrive   :  7.65 GB
 ├── Windows OS (C:\Windows)              : 46.90 GB  (20.3%)
 ├── Installed Software (Program Files)   : 36.33 GB  (15.7%)
 ├── ProgramData (Shared App Data)        : ~9.50 GB  (4.1%)
 ├── Windows Hibernation (hiberfil.sys)   :  6.08 GB  (2.6%)
 └── Other System & Hidden Containers     : ~46.00 GB (19.9%)
```

---

## 3. Top "Unwanted Caches" & Safe Reclaim Targets

The following items are **pure cache, leftover installers, and disposable files** that can be safely reclaimed without breaking your workflow:

### A. Leftover App Updater Installers (~3.06 GB)
Several Electron-based apps downloaded full setup `.exe` files into `AppData\Local` to update themselves, but never deleted the installer packages:

| Folder Path | Size | Description / Safe to delete? |
| :--- | :--- | :--- |
| `C:\Users\HP\AppData\Local\kimi-desktop-updater` | **0.72 GB** | Leftover updater packages (Safe to delete) |
| `C:\Users\HP\AppData\Local\lm-studio-updater` | **0.53 GB** | Leftover updater packages (Safe to delete) |
| `C:\Users\HP\AppData\Local\@phoenixdesktop-updater` | **0.48 GB** | Leftover updater packages (Safe to delete) |
| `C:\Users\HP\AppData\Local\pi-network-desktop-updater` | **0.32 GB** | Leftover updater packages (Safe to delete) |
| `C:\Users\HP\AppData\Local\antigravity-updater` | **0.28 GB** | Leftover updater packages (Safe to delete) |
| `C:\Users\HP\AppData\Local\netmarblelauncher-updater` | **0.27 GB** | Leftover updater packages (Safe to delete) |
| `C:\Users\HP\AppData\Local\dlss5-swapper-updater` | **0.23 GB** | Leftover updater packages (Safe to delete) |
| `C:\Users\HP\AppData\Local\@opencode-aidesktop-updater` | **0.23 GB** | Leftover updater packages (Safe to delete) |
| **Total Stale Updaters** | **~3.06 GB** | **100% disposable** |

---

### B. Developer Package & Build Caches (~10.0 GB)

| Component | Path | Size | Safe Action |
| :--- | :--- | :--- | :--- |
| **Python `uv` Cache** | `C:\Users\HP\AppData\Local\uv\cache` | **3.56 GB** | Safe. Pure cached wheels and downloaded packages. Re-downloads automatically on demand. |
| **Gradle Build Cache** | `C:\Users\HP\.gradle\caches` | **2.91 GB** | Safe. Old build artifacts and dependency cache. |
| **Gradle Distribution Wrappers** | `C:\Users\HP\.gradle\wrapper` | **0.57 GB** | Safe. Old downloaded Gradle ZIPs. |
| **LM Studio Extensions Cache** | `C:\Users\HP\.lmstudio\extensions` | **4.67 GB** | Review in LM Studio; contains downloaded extension packs. |
| **npm Global / Cache** | `C:\Users\HP\AppData\Roaming\npm` | **1.12 GB** | Old global packages and npm cache. |

---

### C. Application Caches & Media Temporary Stores (~8.7 GB)

| Application | Path | Size | Analysis |
| :--- | :--- | :--- | :--- |
| **Notion Desktop** | `C:\Users\HP\AppData\Roaming\Notion\Partitions` | **2.17 GB** | Local web cache and IndexedDB of Notion pages. Clearing forces Notion to re-sync from cloud. |
| **CapCut Video Editor** | `C:\Users\HP\AppData\Local\CapCut\User Data` | **1.47 GB** | Proxy video files, temp effects, and render cache. Can be purged inside CapCut settings. |
| **NVIDIA Corporation** | `C:\ProgramData\NVIDIA Corporation` & `NVIDIA` | **5.08 GB** | Driver installation packages and DirectX/Vulkan shader caches. |

---

### D. Windows System Virtual Files (~6.08 GB)

| File | Size | Analysis |
| :--- | :--- | :--- |
| `C:\hiberfil.sys` | **6.08 GB** | Reserved by Windows for Hibernation and Fast Startup. If you use standard Shut Down / Sleep rather than Hibernation, disabling Hibernation **instantly recovers 6.08 GB**. |
| `C:\pagefile.sys` | **0.09 GB** | Virtual memory paging file (currently very small, not a bloat source). |

---

## 4. Large Non-Cache Folders on Drive C:

These are personal files or games located on `C:` that could easily be offloaded to Drive `E:` (which has **39.85 GB free**) or Drive `H:` (which has **51.21 GB free**):

### 1. Desktop Directory (`C:\Users\HP\Desktop`) — **14.79 GB**
- `Projects & Development`: **4.86 GB**
- `University & Academics`: **4.81 GB**
- `Games`: **2.37 GB**
- `Archives & Legacy Backups`: **2.09 GB**
- `Personal & Official Documents`: **0.27 GB**

> 💡 **Recommendation:** Moving `Projects & Development`, `University & Academics`, and `Archives & Legacy Backups` over to Drive `E:` or `D:` would immediately free up **~11.76 GB** on Drive C.

### 2. Gaming Data in Roaming & ProgramData
- `C:\Users\HP\AppData\Roaming\.minecraft`: **4.04 GB**
- `C:\ProgramData\Ubisoft`: **3.33 GB**
- `C:\Users\HP\AppData\Local\Roblox`: **1.64 GB**
- `C:\Users\HP\AppData\Roaming\suyu`: **1.38 GB**

### 3. Financial / Trading & Office Apps
- `C:\Users\HP\AppData\Roaming\MetaQuotes` (MT4/MT5): **3.70 GB** (Historical tick logs, tester reports)
- `C:\Users\HP\AppData\Roaming\kingsoft` (WPS Office): **3.63 GB** (Local backup copies and autosaves)

---

## 5. Potential Space Recovery Matrix

| Phase | Category | Action | Space Reclaimed |
| :--- | :--- | :--- | :--- |
| **Quick Win 1** | Python `uv` Cache | Run `uv cache clean` | **~3.56 GB** |
| **Quick Win 2** | Stale Electron Updaters | Delete `*-updater` directories in `AppData\Local` | **~3.06 GB** |
| **Quick Win 3** | Windows Hibernation | Run `powercfg /h off` (if Hibernation not used) | **~6.08 GB** |
| **Quick Win 4** | Gradle Cache | Clear `.gradle\caches` | **~2.91 GB** |
| **Quick Win 5** | CapCut Media Cache | Clear cache inside CapCut app | **~1.47 GB** |
| **Quick Win 6** | Notion App Cache | Clear `Notion\Partitions` cache | **~2.17 GB** |
| **Subtotal (Caches Only)** | | | **~19.25 GB** |
| **Storage Relocation** | Move Desktop Folders | Move Archives & University to Drive `E:` | **~9.00 GB** |
| **Grand Total Potential Relief** | | | **~28.25 GB** |

---

## 6. Recommended Action Commands (When Ready to Clean)

*All commands below are provided for your reference. None were executed during this read-only audit.*

### 1. Clean Developer Caches:
```powershell
# 1. Clean Python uv cache (frees ~3.56 GB)
uv cache clean

# 2. Clean npm cache (frees ~1 GB)
npm cache clean --force
```

### 2. Remove Stale Installer Updaters (Frees ~3.06 GB):
```powershell
$updaters = @(
    "$env:LOCALAPPDATA\kimi-desktop-updater",
    "$env:LOCALAPPDATA\lm-studio-updater",
    "$env:LOCALAPPDATA\@phoenixdesktop-updater",
    "$env:LOCALAPPDATA\pi-network-desktop-updater",
    "$env:LOCALAPPDATA\antigravity-updater",
    "$env:LOCALAPPDATA\netmarblelauncher-updater",
    "$env:LOCALAPPDATA\dlss5-swapper-updater",
    "$env:LOCALAPPDATA\@opencode-aidesktop-updater"
)
foreach ($u in $updaters) {
    if (Test-Path $u) { Remove-Item -LiteralPath $u -Recurse -Force }
}
```

### 3. Disable Windows Hibernation (Frees 6.08 GB instantly):
*(Requires PowerShell Run as Administrator)*
```powershell
powercfg /h off
```

### 4. Clean Gradle Build Cache (Frees ~2.91 GB):
```powershell
Remove-Item -LiteralPath "$env:USERPROFILE\.gradle\caches" -Recurse -Force -ErrorAction SilentlyContinue
```

---

## 7. Execution Log — Completed Cleanup Actions

As requested, only the two approved targets were cleaned on **October 13, 2026**:

| Target | Method Executed | Files Removed | Space Reclaimed | Status |
| :--- | :--- | :--- | :--- | :--- |
| **Python `uv` cache** | `uv cache clean` | 73,309 files | **3.60 GB** | ✅ **Cleaned** |
| **Electron updater packages** | Removed 15 `*-updater` directories | All leftover installers | **3.46 GB** | ✅ **Cleaned** |
| **Total Reclaimed** | | | **~7.06 GB** | ✅ **Complete** |

### Updated Drive C: Status
- **Initial Free Space:** ~0 MB (Drive was 100% full)
- **Current Free Space:** **6.71 GB (6,873.9 MB)**
- **Working Space Restored:** Yes ✅

