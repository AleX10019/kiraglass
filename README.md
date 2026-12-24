# KiraGlass

Google Chrome extension (Manifest V3) that brings an **iOS 27-inspired real-time Liquid Glass UI** to the YouTube video player — featuring GPU-accelerated glass refraction, Liquid Glass subtitles, non-linear metaball morphing with 3D vertical pitch, an iPhone-style drag-to-arrange control bar, custom profiles, and 5 languages.

> Tiện ích dành cho **Google Chrome** mang giao diện **Liquid Glass chuẩn iOS 27** lên trình phát video YouTube — với khúc xạ kính tối ưu thuần GPU, phụ đề Liquid Glass, hiệu ứng tách giọt Liquid Morph kèm nghiêng dọc 3D, sắp xếp bố cục thanh điều khiển kéo-thả kiểu iPhone, quản lý hồ sơ tùy chỉnh và 5 ngôn ngữ.

> [!NOTE]
> **Browser Support / Hỗ trợ trình duyệt:** Currently recommended for **Google Chrome** only. Other browsers (such as **Brave**, **Firefox**, etc.) are not yet stable and may experience display or compatibility issues.
>
> *Hiện tại tiện ích chỉ hỗ trợ tốt nhất trên **Google Chrome**. Các trình duyệt khác như **Brave**, **Firefox**,... hiện đang gặp lỗi và chưa ổn định.*

---

## Features / Tính năng nổi bật

- **3 Glass Rendering Styles (GPU/CPU Optimization):** Choose between **Liquid Glass** (full real-time refraction & RGB dispersion), **Standard Blur** (creamy YouTube-style blur with adaptive 0.25× FBO & ~30Hz backdrop refresh), or **Clear / Transparent** (zero video upload, zero blur pass, ~0% idle GPU/CPU with adjustable backdrop darkness) — all keeping 100% of every animation & liquid morph!
- **Normalize Unlock (200% Volume Boost) & Elastic Volume:** Click the Volume icon to smoothly expand/collapse the normal slider (with rubber-band overscroll stretch past 0%/100%). **Press & hold the Volume icon for `0.5s`** to lift it upward via fluid droplet morph into a compact **200% Volume Boost** bar with a red overdrive zone, hearing warning, 3-bounce elastic wall shudder + custom haptic sound at 200%, and glowing red speaker indicator.
- **GPU-First Real-Time Liquid Glass Engine:** Unified WebGL2/WebGL1 renderer with closed-form analytic SDF refraction, hardware bilinear Gaussian blur, zero-allocation video texture updates, and automatic **0% CPU / 0% GPU Deep Sleep** when controls are hidden. Supports **Display V-Sync** (60–240Hz) or **Video FPS V-Sync**.
- **Liquid Glass Subtitles (CC):** Real-time refractive glass cards for YouTube subtitles with clean white proportional Sans-Serif typography, spring morphing (and smooth ease-in-out for auto-generated captions), plus a built-in **Subtitle Size** slider directly inside YouTube's Captions menu.
- **Non-Linear iOS 27 Animations & 3D Pitch:** Interruptible hover unlock waves, fluid metaball Liquid Morph Settings menu with fast suction close, symmetrical 3D vertical pitch on Settings & right-click menus, stay-open Quality selector, and elastic rubber-band drag-stretch on every capsule.
- **iPhone-Style Control Bar Layout Editor:** Rearrange control bar capsules freely across left and right sides with bouncy spring reflow, or drag Play/Pause between the center of the video and the bottom bar — saved automatically inside **Profiles**.
- **Flexible Layouts, Additive Timeline & Pin Bar:** Switch between **Single Bar** or **Split Groups** (with a standalone circular Settings button), crisp blur-free additive timeline with Most Replayed heatmap, cursor-reactive Fresnel highlights, and a quick **Pin (`📌`)** button.
- **Synergy Combo with [KiraDan](https://github.com/AleX10019/youtube-danmaku):** Launching a comment from **KiraDan** sends a luminous liquid shockwave across the glass bar that physically ripples and bounces every control icon along its path.
- **Clean Inspector Popup, Profiles & Verified Updater:** Minimal dark inspector UI with live WebGL preview, custom profiles (JSON Import/Export), 5 languages (**Tiếng Việt, English, 日本語, 中文, 한국어**), automatic GitHub Release notifications, and 1-click Windows `Update.bat` with SHA-256 verification.

---

## Quick Guide to New Features / Hướng dẫn nhanh tính năng mới

### 1. Arrange Control Bar Layout / Sắp xếp bố cục thanh điều khiển
- Open YouTube's **Settings (`⚙️`)** menu on the video and turn on **Arrange layout / Sắp xếp bố cục** (or toggle it in the popup's **Layout / Bố cục** tab).
- **Pull strongly (`~400px`)** on any control capsule to pop it free, then move it anywhere across the left or right bar — neighboring capsules bounce aside automatically to open a slot.
- **Move Play/Pause between Center & Bottom:** Pull the center Play/Pause button strongly down to the bottom-left bar to dock it there (or pull the bottom Play button high up to the center of the video to restore center controls). The popup setting syncs automatically.
- Click **`↺`** next to the toggle in `⚙️` (or **Reset / Đặt lại** in the popup) anytime to restore the default layout. Save your favorite layouts inside the **Profiles / Hồ sơ** tab.

> *Mở menu **Cài đặt (`⚙️`)** trên video → bật **Sắp xếp bố cục** → **kéo giữ mạnh ra xa** để bật tách khối và di chuyển sang vị trí mới (các khối xung quanh tự nẩy tránh chỗ). Bạn cũng có thể kéo mạnh nút **Phát/Tạm dừng** từ giữa video xuống góc trái thanh dưới (hoặc kéo ngược từ thanh dưới lên giữa video) — cài đặt sẽ tự đồng bộ và lưu được theo từng **Hồ sơ**.*

### 2. Liquid Glass Subtitles & Size Slider / Phụ đề Liquid Glass & Chỉnh cỡ chữ
- Enable or disable **Subtitles (CC) / Phụ đề (CC)** in the popup's **Layout / Bố cục** tab.
- To resize subtitles live, open **`⚙️ → Subtitles/CC (Phụ đề)`** on YouTube and drag the **Subtitle size / Cỡ chữ phụ đề** slider at the bottom of the language list (*double-click the label to reset to 100%*).

> *Bật/tắt tại tab **Bố cục → Phụ đề (CC)**. Khi muốn đổi cỡ chữ, mở **`⚙️ → Phụ đề`** ngay trên video và kéo thanh **Cỡ chữ phụ đề** ở cuối danh sách (bấm đúp chữ để đưa nhanh về 100%).*

### 3. Frame Sync (V-Sync) / Đồng bộ khung hình (V-Sync)
- In **Layout → Frame sync (V-Sync) / Bố cục → Đồng bộ khung hình (V-Sync)**:
  - **Display refresh rate / Tần số quét màn hình:** Full monitor V-Sync (60/120/144/240Hz) for ultra-fluid animations and cursor lighting, automatically sleeping at `0%` GPU/CPU when hidden.
  - **Match video FPS / Theo FPS video:** Locks rendering 1:1 to the video's native frame rate (24/30/60fps) for maximum GPU & battery efficiency.

### 4. Normalize Unlock (200% Volume Boost) / Mở khóa âm lượng 200%
- **Normal Volume:** Click the **Volume** icon to expand or collapse the `0–100%` slider smoothly (hovering no longer pops it open accidentally). Pulling past `0%` or `100%` stretches the glass pill elastically.
- **Unlock up to 200%:** **Press and hold the Volume icon for `0.5s`** — the pill compresses, then lifts upward with a fluid droplet morph into a compact dual-zone slider (`0–100%` white / `100–200%` red boost zone). Hitting `200%` triggers a 3-bounce elastic shudder with haptic audio; moving your cursor outside collapses it back down with a vivid red indicator on the Volume icon.

> *Bấm vào icon **Loa** để bung/thu thanh âm lượng `0–100%` (không tự bung khi rê chuột; kéo quá đầu thanh sẽ giãn đàn hồi cả khối kính). **Nhấn giữ icon Loa `0.5s`** để nhấc khối kính lên thành thanh **Mở khóa âm lượng tới 200%** (vùng đỏ tăng lực + cảnh báo thính giác + rung va chạm 3 nhịp kèm âm thanh khi chạm `200%`). Rê chuột ra ngoài hộp sẽ tự thu giọt nước về icon Loa (đỏ mờ dần khi đang dùng `200%`).*

### 5. Glass Rendering Styles / 3 Chế độ kính hiển thị
- Switch instantly at the top of the **Optics / Kính & Khúc xạ** tab (saved per **Profile**):
  - **Liquid Glass:** Full real-time lens refraction, RGB dispersion, and blur.
  - **Standard Blur / Blur chuẩn:** Lightweight YouTube-style blur with adaptive downscaling & 30Hz backdrop refresh (hides refraction sliders).
  - **Clear / Trong suốt:** Pure translucent pills with an adjustable **Backdrop darkness / Độ tối khối nền** slider — zero video frame upload and zero blur passes for maximum smoothness on low-end GPUs while preserving every animation and fluid morph.

### 6. Quick Pin & Stay-Open Quality / Ghim thanh & Đổi chất lượng nhanh
- Click the **Pin (`📌`)** button on the video control bar to keep the bar visible while automatically hiding the timeline when not hovering.
- In **`⚙️ → Quality (Chất lượng)`**, clicking any resolution switches quality immediately while keeping the menu open so you can compare options effortlessly.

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
