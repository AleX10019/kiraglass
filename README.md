# KiraGlass

Chrome / Chromium extension (Manifest V3) that brings an **iOS 27-inspired real-time Liquid Glass UI** to the YouTube video player — featuring GPU-accelerated glass refraction, 3 glass rendering styles (with automatic GPU fallback to Standard Blur), iOS 27 staggered blur-slide context menus, Liquid Glass subtitles, Normalize Unlock 200% volume boost with haptic audio, wheel overscroll rubber-band physics, toggleable 3D Tilt, an iPhone-style drag-to-arrange control bar, custom profiles, and 5 languages.

> Tiện ích dành cho **Google Chrome & trình duyệt nhân Chromium (Brave, Edge, …)** mang giao diện **Liquid Glass chuẩn iOS 27** lên trình phát video YouTube — với 3 chế độ kính tối ưu GPU/CPU (tự động hạ cấp sang Blur chuẩn khi máy tắt tăng tốc phần cứng hoặc không hỗ trợ WebGL), hiệu ứng trượt dải iOS 27 cho menu chuột phải, phụ đề nẩy đàn hồi, mở khóa âm lượng 200% kèm âm thanh rung, kéo giãn đàn hồi khi lăn chuột kịch đầu/đáy, công tắc Tilt 3D, sắp xếp bố cục kiểu iPhone, hồ sơ tùy chỉnh và 5 ngôn ngữ.

> [!NOTE]
> **Browser Support / Hỗ trợ trình duyệt:** Works smoothly on **Google Chrome**, **Brave**, and other **Chromium-based browsers** (Edge, Vivaldi, Opera). If WebGL or hardware acceleration is unavailable/blocked, KiraGlass automatically disables Liquid Glass and switches to native CSS **Standard Blur** while preserving 100% of animations. **Firefox** is not officially packaged yet.
>
> *Hỗ trợ mượt mà trên **Google Chrome**, **Brave** và các trình duyệt nhân **Chromium**. Nếu trình duyệt/GPU không hỗ trợ tốt WebGL (hoặc tắt tăng tốc phần cứng), KiraGlass sẽ tự động ẩn Liquid Glass và chuyển sang **Blur chuẩn** (CSS thuần) để giữ độ mượt tối đa. **Firefox** hiện chưa có bản đóng gói ký số chính thức.*

---

## What's New in v2.6 / Có gì mới ở v2.6

- **iOS 27 Home Screen ↔ Watch Page Spring Transition:**
  - Treat YouTube's Home page like an **iOS 27 Home Screen** — clicking any video (including inline hover previews) launches the full Watch page out of its thumbnail with a sub-stepped WWDC harmonic spring, natural 3D `rotateX / rotateY / rotateZ` tilt, asymmetric liquid-droplet corners, and a 16:9 aspect-locked hero crossfade (toggleable in the popup).
  - **iOS Bottom Home Indicator + `Esc` / `Backspace` Swipe-Back:** Drag up from the bottom Home Indicator pill (or press **`Esc` / `Backspace`**) to shrink the live Watch page back into its original Home thumbnail — even after watching multiple sidebar videos or scrolling into comments — with **zero Home feed reload** and preserved scroll position.
  - **True Non-Linear Spam Interruption (`120–144fps` Pure GPU):** Interrupt opening mid-air or click any video on Home mid-close for instant mid-air spring reversal with continuous velocity, zero frame jump, and sleek top navbar / category-chip fade gradients.
- **Full Liquid Glass Fullscreen Suite (More Videos, Quick Actions, Gemini AI, Comments & Live Chat):**
  - Docked the Fullscreen **`^` (More Videos)** button into the right control bar (draggable in **Arrange layout** and saved in **Profiles**, leaving the middle gap clear for [KiraDan](https://github.com/AleX10019/kiradan)'s heatmap) — clicking blooms a liquid droplet into a centered vertical scrollable video drawer with true WebGL reverse-droplet spring collapse.
  - Brought all 3 glass styles (*Liquid Glass*, *Standard Blur*, *Clear*), elastic drag-stretch with trailing-edge follow, 3D tilt, and wheel overscroll bounce to Fullscreen **Quick Actions**, **Overflow (`...`) / Save to Playlist**, centered **Share**, and right-edge floating **Ask Gemini AI**, **Comments**, and **Live Chat / Premiere Replay** panels (expanding smoothly from Quick Actions without shrinking the `100vw` video while locking accidental fullscreen grid scroll).

### Previous Highlights (v2.5)

- **Quick `< Group buttons >` Stepper in YouTube Settings (`⚙️`):** Switch directly between **`Single bar / Gộp 1 thanh`** and **`Split groups / Tách theo nhóm`** right below *Arrange layout*, with bouncy FLIP split/merge spring animations & haptic SFX (2-way synced with the popup).
- **Quick `< Glass >` Stepper in YouTube Settings (`⚙️`):** Cycle instantly between **`Liquid` → `Blur (YouTube)` → `Clear / Trong suốt`** directly inside YouTube's Settings menu (automatically skips `Liquid` when WebGL/hardware acceleration is unavailable).
- **Standard Blur Play Button Symmetry Fix:** Fixed vertical stretching on the docked bottom Play button in **Standard Blur** mode so every control-bar capsule stays a crisp `40px` (`48px` in fullscreen) height.

### Previous Highlights (v2.4)

- **iOS 26 Droplet Open Morph & Non-Linear Spam Interruption:** Settings menu, Video Right-Click menu, and [KiraDan](https://github.com/AleX10019/kiradan) Replies Panel bloom smoothly out of a liquid droplet with exact polygon edge masking (zero text bleed) and instant non-linear reversal if closed mid-open.
- **Full Acoustic Haptic Sound Pack (15 Web Audio Voices + Custom Open SFX):** Tactile glass sounds for every interaction — popup open/close, directional bandpass whoosh when sliding submenus (Settings & Translate), rubber-band snap-back, seek chirps, overscroll thuds, layout lock/unlock chords, detach/dock clicks, and whisper-soft control bar hover breath (toggleable with volume slider in popup).
- **Full Keyboard Shortcut Feedback:** Holding **`Space` / `K` / `C` / `T` / `F`** physically squeezes & lights up the matching button with elastic rebound on release; **`M`** glows the Volume pill with its 3-bounce shake; **`←/→` / `J/L`** and center **`-10s` / `+10s`** stretch & light up the Time pill directionally while pulsing the center seek buttons.
- **Boundary-Overflow, 360° Diagonal Circle Stretch & Collision Choker:** Pills only stretch once dragged past their edges; circular buttons stretch diagonally along any pull angle; dragging a control-bar button into a neighbor fuses them via a **Liquid Choker** metaball bridge (while staying crisp and separate at rest).
- **Layout Edit Waves & Snappier Hover Entry:** Enabling Layout Edit sweeps a bright light wave across all buttons; locking it sweeps a soft red wave with a gentle 3-bounce lock shake. Hover-enter stagger is nearly 2× snappier and stays staggered even on rapid re-hover.
- **Instant GPU/CPU Deep Sleep When Controls Hide:** Immediately disables WebGL canvas compositor layers, frees video VRAM/FBO textures, and strips CSS `backdrop-filter` blur on hidden control-bar capsules the moment the exit zoom finishes — restoring hardware video overlay (MPO) while keeping subtitles and open popups untouched.
- **Refined Default Profile:** Updated out-of-the-box defaults (`blurRadiusPx: 3`, `tintOpacity: 0.52`, `rightControlsMode: 'split'`, `tilt3d: false`, `hapticSounds: true`).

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

1. **Glass Style & Haptics / Kiểu kính & Âm thanh:** Open the **KiraGlass** popup to switch between **Liquid Glass**, **Standard Blur**, and **Clear**, or adjust **Haptic Sounds** volume.
2. **Volume & 200% Boost / Âm lượng 200%:** Click the **Volume** icon for `0–100%`, or **press & hold `0.5s`** to morph upward into **200% Volume Boost**.
3. **Keyboard Shortcuts / Phím tắt:** Use **`Space` / `K` / `M` / `C` / `T` / `F` / `←` / `→` / `J` / `L`** for full press-and-glow animations on the matching glass buttons.
4. **Layout Editor / Sắp xếp bố cục:** Toggle **Arrange layout / Sắp xếp bố cục** in YouTube's **Settings (`⚙️`)** or the popup, then pull any capsule (including Fullscreen **`^` More Videos**) to rearrange.
5. **Subtitles & Pin / Phụ đề & Ghim thanh:** Resize subtitles inside **`⚙️ → Subtitles/CC`**; click **`📌`** on the bar to pin controls permanently.
6. **iOS 27 Home Transition / Vuốt về Trang chủ:** Click any Home video to spring-launch; drag the bottom **Home Indicator** pill upward (or press **`Esc` / `Backspace`**) to collapse smoothly back to Home without reloading your feed.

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

[GPL-3.0](LICENSE) © 2026 AleX10019
