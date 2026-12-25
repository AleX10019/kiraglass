# KiraGlass

Google Chrome extension (Manifest V3) that brings an **iOS 27-inspired real-time Liquid Glass UI** to the YouTube video player — featuring GPU-accelerated glass refraction, 3 glass rendering styles, Liquid Glass subtitles, Normalize Unlock 200% volume boost with haptic audio, wheel overscroll rubber-band physics, toggleable 3D vertical pitch, an iPhone-style drag-to-arrange control bar, custom profiles, and 5 languages.

> Tiện ích dành cho **Google Chrome** mang giao diện **Liquid Glass chuẩn iOS 27** lên trình phát video YouTube — với 3 chế độ kính tối ưu GPU/CPU, phụ đề Liquid Glass, mở khóa âm lượng 200% kèm âm thanh phản hồi rung, hiệu ứng kéo giãn đàn hồi khi lăn chuột kịch đầu/đáy, công tắc bật/tắt nghiêng Tilt 3D, sắp xếp bố cục thanh điều khiển kéo-thả kiểu iPhone, quản lý hồ sơ tùy chỉnh và 5 ngôn ngữ.

> [!NOTE]
> **Browser Support / Hỗ trợ trình duyệt:** Currently recommended for **Google Chrome** only. Other browsers (such as **Brave**, **Firefox**, etc.) are not yet stable and may experience display or compatibility issues.
>
> *Hiện tại tiện ích chỉ hỗ trợ tốt nhất trên **Google Chrome**. Các trình duyệt khác như **Brave**, **Firefox**,... hiện đang gặp lỗi và chưa ổn định.*

---

## Features / Tính năng nổi bật

- **3 Glass Rendering Styles (GPU/CPU Optimization):** Switch anytime between **Liquid Glass** (full real-time refraction & RGB dispersion), **Standard Blur** (creamy YouTube-style blur with adaptive 0.25× FBO & ~30Hz backdrop refresh), or **Clear / Transparent** (zero video upload, zero blur pass, ~0% idle GPU/CPU with adjustable backdrop darkness) — all preserving 100% of every animation & liquid morph.
- **Normalize Unlock (200% Volume Boost) & Haptic Elastic Volume:**
  - Click the Volume icon to smoothly expand/collapse the normal `0–100%` slider (no accidental hover pop-out, no stray *"Mute (m)"* tooltip).
  - Pressing **`M`** (mute/unmute) or dragging the normal volume slider to **`0%` / `100%`** triggers a crisp **3-bounce elastic wall shudder** paired with dedicated custom haptic sounds.
  - **Press & hold the Volume icon for `0.5s`** to lift it upward via fluid droplet morph into a compact **200% Volume Boost** capsule with a seamless white-to-crimson gradient overdrive track, matching YouTube's native track thickness & circle thumb, 3-bounce collision shudder + haptic SFX at `200%`, and glowing red speaker indicator. Click outside or press `Esc` to collapse cleanly.
- **Wheel Overscroll Rubber-Band Physics:** Scrolling past the top or bottom limit (or spamming the scroll wheel) inside **Settings**, **Right-Click Context Menus**, or **KiraDan's Replies & Comment Context Popups** stretches the entire glass card elastically in the natural push direction while locking background page scrolling.
- **Toggleable Tilt 3D & Non-Linear iOS 27 Animations:** Interruptible hover unlock waves, fluid metaball Liquid Morph Settings menu with fast suction close (isolated to the Settings button in Split Groups mode), stay-open Quality selector, elastic drag-stretch on every capsule, and a **Tilt 3D** switch in the popup to toggle between 3D vertical pitch and pure 2D animations.
- **GPU-First Real-Time Engine & Deep Sleep:** Unified WebGL2/WebGL1 renderer with closed-form analytic SDF refraction, hardware bilinear Gaussian blur, automatic **0% CPU / 0% GPU Deep Sleep** when idle, and **Display V-Sync** (60–240Hz) or **Video FPS V-Sync**.
- **Liquid Glass Subtitles (CC):** Real-time refractive glass cards for YouTube subtitles with clean white proportional Sans-Serif typography and a built-in **Subtitle Size** slider directly inside YouTube's Captions menu.
- **iPhone-Style Control Bar Layout Editor:** Rearrange control bar capsules freely across left and right sides with bouncy spring reflow, or drag Play/Pause between the center of the video and the bottom bar — saved automatically inside **Profiles**.
- **Deep Synergy with [KiraDan v2.0](https://github.com/AleX10019/youtube-danmaku):** Launching a comment sends a luminous liquid shockwave across the glass bar; KiraDan's **top-left Replies Panel**, **Comment Right-Click Menu**, and **subtitle-style status toasts** automatically adopt your active **KiraGlass** style (Liquid Glass / Standard Blur / Clear), spring bounce, drag-stretch, wheel overscroll, and Tilt 3D settings.
- **Clean Inspector Popup, Profiles & Verified Updater:** Minimal dark inspector UI with live WebGL preview, custom profiles (JSON Import/Export), 5 languages (**Tiếng Việt, English, 日本語, 中文, 한국어**), automatic GitHub Release notifications, and 1-click Windows `Update.bat` with SHA-256 verification.

---

## Quick Guide to Features / Hướng dẫn nhanh tính năng

### 1. Normalize Unlock (200% Volume Boost) & Haptic Bounce / Mở khóa âm lượng 200% & Âm thanh nảy
- **Normal Volume (`0–100%`):** Click the **Volume** icon to expand/collapse the slider. Pressing **`M`** (mute/unmute) or dragging to **`0%`** / **`100%`** triggers a **3-bounce elastic shake** with custom haptic bounce audio.
- **Unlock up to `200%`:** **Press and hold the Volume icon for `0.5s`** — the icon squeezes and lifts upward as a fluid droplet into a sleek capsule with a smooth white-to-red gradient boost zone. Hitting `200%` triggers a 3-bounce collision shudder with haptic audio; click anywhere outside (or press `Esc`) to close it back into the glowing red speaker icon.

> *Bấm icon **Loa** để bung/thu thanh âm lượng `0–100%`. Nhấn phím **`M`** hoặc kéo chạm kịch **`0%` / `100%`** sẽ kích hoạt **lắc elastic 3 nhịp kèm âm thanh nảy riêng**. **Nhấn giữ icon Loa `0.5s`** để nhấc khối kính lên thành thanh **Mở khóa âm lượng tới 200%** (dải gradient trắng → đỏ rực mượt, không gạch ngăn, rung va chạm 3 nhịp ở `200%`). Bấm ra ngoài hoặc nhấn `Esc` để thu gọn về icon Loa.*

### 2. Wheel Overscroll Stretch & Tilt 3D Toggle / Kéo giãn khi lăn chuột & Bật/tắt Tilt 3D
- Scroll past the top or bottom edge inside **Settings**, **Context Menu**, or **KiraDan** popups to feel natural reverse rubber-band stretch while page scrolling stays locked.
- Toggle **Tilt 3D / Nghiêng 3D** in **Layout / Bố cục** to switch between 3D perspective pitch and crisp flat 2D motion across all animations.

> *Khi lăn chuột kịch đầu/đáy trong hộp **Cài đặt**, **Menu chuột phải**, hoặc hộp **Phản hồi / Tùy chọn KiraDan**, cả khối kính sẽ đẩy giãn đàn hồi ngược chiều tự nhiên và chặn cuộn trang YouTube bên dưới. Bạn có thể bật/tắt **Nghiêng 3D (Tilt 3D)** trong tab **Bố cục** bất kỳ lúc nào.*

### 3. 3 Glass Rendering Styles / 3 Chế độ kính hiển thị
- Switch instantly at the top of the **Optics / Kính & Khúc xạ** tab (saved per **Profile**):
  - **Liquid Glass:** Full real-time lens refraction, RGB dispersion, and blur.
  - **Standard Blur / Blur chuẩn:** Lightweight YouTube-style blur with adaptive downscaling & 30Hz backdrop refresh.
  - **Clear / Trong suốt:** Borderless translucent pills with an adjustable **Backdrop darkness / Độ tối khối nền** slider — zero video upload and zero blur passes for maximum smoothness on low-end GPUs while preserving every animation.

### 4. Arrange Control Bar Layout / Sắp xếp bố cục thanh điều khiển
- Open YouTube's **Settings (`⚙️`)** menu and turn on **Arrange layout / Sắp xếp bố cục** (or toggle it in the popup's **Layout / Bố cục** tab).
- **Pull strongly (`~400px`)** on any control capsule to pop it free and move it anywhere across the left or right bar, or drag **Play/Pause** between the center of the video and the bottom-left bar. Click **`↺`** next to the toggle anytime to reset.

### 5. Liquid Glass Subtitles, Frame Sync & Quick Pin / Phụ đề, V-Sync & Ghim thanh
- Resize subtitles live inside **`⚙️ → Subtitles/CC (Phụ đề)`** using the **Subtitle size / Cỡ chữ phụ đề** slider (*double-click to reset to 100%*).
- Choose **Display refresh rate** or **Match video FPS** in **Layout → Frame sync (V-Sync)**.
- Click the **Pin (`📌`)** button on the control bar to keep controls visible while cleanly hiding the timeline when not hovering.

---

## Installation / Cài đặt

1. Download the latest `.zip` from [**Releases**](https://github.com/AleX10019/kiraglass/releases) and extract it to a folder.
2. Open `chrome://extensions` in **Google Chrome**.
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
