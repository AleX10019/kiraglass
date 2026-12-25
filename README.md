# KiraGlass

Chrome / Chromium extension (Manifest V3) that brings an **iOS 27-inspired real-time Liquid Glass UI** to the YouTube video player — featuring GPU-accelerated glass refraction, 3 glass rendering styles (with automatic GPU fallback to Standard Blur), iOS 27 staggered blur-slide context menus, Liquid Glass subtitles, Normalize Unlock 200% volume boost with haptic audio, wheel overscroll rubber-band physics, toggleable 3D Tilt, an iPhone-style drag-to-arrange control bar, custom profiles, and 5 languages.

> Tiện ích dành cho **Google Chrome & trình duyệt nhân Chromium (Brave, Edge, …)** mang giao diện **Liquid Glass chuẩn iOS 27** lên trình phát video YouTube — với 3 chế độ kính tối ưu GPU/CPU (tự động hạ cấp sang Blur chuẩn khi máy tắt tăng tốc phần cứng hoặc không hỗ trợ WebGL), hiệu ứng trượt dải iOS 27 cho menu chuột phải, phụ đề nẩy đàn hồi, mở khóa âm lượng 200% kèm âm thanh rung, kéo giãn đàn hồi khi lăn chuột kịch đầu/đáy, công tắc Tilt 3D, sắp xếp bố cục kiểu iPhone, hồ sơ tùy chỉnh và 5 ngôn ngữ.

> [!NOTE]
> **Browser Support / Hỗ trợ trình duyệt:** Works smoothly on **Google Chrome**, **Brave**, and other **Chromium-based browsers** (Edge, Vivaldi, Opera). If WebGL or hardware acceleration is unavailable/blocked, KiraGlass automatically disables Liquid Glass and switches to native CSS **Standard Blur** while preserving 100% of animations. **Firefox** is not officially packaged yet.
>
> *Hỗ trợ mượt mà trên **Google Chrome**, **Brave** và các trình duyệt nhân **Chromium**. Nếu trình duyệt/GPU không hỗ trợ tốt WebGL (hoặc tắt tăng tốc phần cứng), KiraGlass sẽ tự động ẩn Liquid Glass và chuyển sang **Blur chuẩn** (CSS thuần) để giữ độ mượt tối đa. **Firefox** hiện chưa có bản đóng gói ký số chính thức.*

---

## What's New in v2.3 / Có gì mới ở v2.3

### New Features & Synergy / Tính năng mới & Đồng bộ
- **True Native CSS Standard Blur (`Blur chuẩn`):** Rebuilt Standard Blur mode to use native CSS `backdrop-filter: blur(...)` — blurs seamlessly even outside the `<video>` frame (thumbnails, sidebar), disables all WebGL video uploads & cursor Fresnel tracking for ultra-low GPU/CPU usage, and cleanly hides YouTube's dark Settings backdrop behind the glass card.
- **Automatic Liquid Glass → Blur Fallback:** Automatically detects missing WebGL, software GPUs (`SwiftShader`, `llvmpipe`, `Microsoft Basic Render Driver`), or blocked `<video>` texture reads — hiding Liquid Glass controls in the popup and switching smoothly to **Standard Blur**. Automatically restores **Liquid Glass** as soon as hardware acceleration is re-enabled.
- **iOS 27 Staggered Blur-Slide Right-Click Menu:** YouTube's native video right-click menu items now cascade smoothly downward with fast blur fade-in (`blur(6px) → 0px`).
- **Deep Synergy with [KiraDan v2.1](https://github.com/AleX10019/youtube-danmaku):**
  - Directional spring push-bounce + 3D yaw lean when sliding into/out of KiraDan's **Translate ›** 5-language submenu.
  - Vertical elastic expand/contract bounce when translated comment text resizes the context menu.
  - Real **KiraGlass** pills (Liquid Glass / Blur / Clear) + elastic drag-stretch on KiraDan's pinned **`∨ N replies`** and **Reply** buttons — gently pulling the comment's avatar, name, time, Like, and text along with your drag!

### Performance & Bug Fixes / Tối ưu hiệu năng & Sửa lỗi
- **Major CPU & GPU Optimization (Zero Visual Loss):** Eliminated per-frame full-document `querySelectorAll` in `getOpenPopups()`, eliminated pinned-timeline chapter layout reflow storms in `syncPinnedTimeline()`, cached `isMiniplayerActive()` & `syncPinnedWatermark()`, added WebGL **Scissored Dirty-Rect Clear**, cached static shader uniforms & Gaussian kernel uploads, and skipped interior ray-box `sqrt` math on ~75% of Liquid Glass pixels (`q == 0`).
- **Fixed YouTube First Right-Click Chrome Menu Bug:** Intercepts YouTube's sporadic first right-click bug that accidentally popped up Chrome's native menu instead of YouTube's player menu (*second right-click or `Shift + Right-Click` still opens Chrome's menu*).
- **Fixed Manual Subtitles Losing Bounce on Fast Lines:** Removed false-positive auto-caption detection on manual subtitles and lowered kick debounce (`150ms → 40ms`) so rapid lyrics/dialogue always retain crisp elastic bounce.

---

## Core Features / Tính năng cốt lõi

- **3 Glass Rendering Styles:** Switch anytime between **Liquid Glass** (full real-time WebGL refraction & RGB dispersion), **Standard Blur** (native CSS `backdrop-filter` blurring video + outside-video content, zero WebGL overhead), or **Clear / Transparent** (borderless translucent glass with adjustable backdrop darkness) — all preserving 100% of every animation & liquid morph.
- **Normalize Unlock (200% Volume Boost) & Haptic Elastic Volume:**
  - Click the Volume icon to smoothly expand/collapse the normal `0–100%` slider.
  - Pressing **`M`** or dragging to **`0%` / `100%`** triggers a **3-bounce elastic wall shudder** paired with custom haptic SFX.
  - **Press & hold the Volume icon for `0.5s`** to lift it upward via fluid droplet morph into a compact **200% Volume Boost** capsule with a seamless white-to-crimson gradient overdrive track, 3-bounce collision shudder + haptic SFX at `200%`, and glowing red speaker indicator. Click outside or press `Esc` to collapse cleanly.
- **Wheel Overscroll Rubber-Band Physics:** Scrolling past the top or bottom limit inside **Settings**, **Right-Click Context Menus**, or **KiraDan** popups stretches the glass card elastically in the natural push direction while locking background page scroll.
- **Toggleable Tilt 3D & Non-Linear iOS 27 Animations:** Interruptible hover unlock waves, fluid metaball Liquid Morph Settings menu with fast suction close, stay-open Quality selector, elastic drag-stretch on every capsule, and a **Tilt 3D** switch in the popup.
- **Liquid Glass Subtitles (CC):** Real-time refractive glass cards for YouTube subtitles with a built-in **Subtitle Size** slider directly inside YouTube's Captions menu.
- **iPhone-Style Control Bar Layout Editor:** Rearrange control bar capsules freely across left and right sides with bouncy spring reflow, or drag Play/Pause between the center of the video and the bottom bar — saved automatically inside **Profiles**.
- **Inspector Popup, Profiles & Verified Updater:** Minimal dark inspector UI with live WebGL preview, custom profiles (JSON Import/Export), 5 languages (**Tiếng Việt, English, 日本語, 中文, 한국어**), automatic GitHub Release notifications, and 1-click Windows `Update.bat` with SHA-256 verification.

---

## Quick Usage Guide / Hướng dẫn sử dụng nhanh

1. **Glass Style / Kiểu kính:** Open the **KiraGlass** popup → **Optics / Kính & Khúc xạ** to switch between **Liquid Glass**, **Standard Blur / Blur chuẩn**, and **Clear / Trong suốt** (saved per Profile).
2. **Volume & 200% Boost / Âm lượng 200%:** Click the **Volume** icon to expand/collapse `0–100%`. **Press & hold `0.5s`** to morph upward into **200% Volume Boost**; click outside or press `Esc` to close.
3. **Layout Editor / Sắp xếp bố cục:** Enable **Arrange layout / Sắp xếp bố cục** in YouTube's **Settings (`⚙️`)** or the popup's **Layout** tab, then pull strongly (`~400px`) on any capsule to move it.
4. **Subtitles & Pin / Phụ đề & Ghim thanh:** Resize subtitles inside **`⚙️ → Subtitles/CC`** (*double-click slider to reset*). Click **`📌`** on the control bar to pin controls permanently.
5. **Tilt 3D & V-Sync:** Toggle **Tilt 3D** and choose **Display V-Sync** or **Video FPS V-Sync** inside **Layout / Bố cục**.

---

## Installation / Cài đặt

1. Download the latest `.zip` from [**Releases**](https://github.com/AleX10019/kiraglass/releases) and extract it to a folder.
2. Open `chrome://extensions` (or `brave://extensions` / `edge://extensions`).
3. Turn on **Developer mode** (Chế độ nhà phát triển).
4. Click **Load unpacked** (Tải tiện ích đã giải nén) and select the extracted folder.
5. Open any YouTube video and click the **KiraGlass** icon to customize live.

## Updating / Cập nhật bản mới

When a new version is available, the extension icon shows a **`NEW`** badge:

- **Windows (1-Click):** Double-click **`Update.bat`** inside the extension folder, then click **Reload** on **KiraGlass** in `chrome://extensions`.
- **macOS / Linux / Manual:** Download the latest `.zip` from Releases, extract over the existing folder, and click **Reload**.

---

## License

[MIT](LICENSE) © 2026 AleX10019
