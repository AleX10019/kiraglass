# YouTube Liquid Glass

Chrome / Edge extension (Manifest V3) that transforms the YouTube player UI into an **iOS 27-inspired real-time WebGL Liquid Glass** experience — featuring live lens refraction, Gaussian blur, chromatic dispersion, localized cursor-reactive Fresnel highlights, elastic rubber-band drag physics, 3D tilt-bend menu animations, iPhone lock-screen unlock transitions, custom profiles, and 5 languages.

> Tiện ích Chrome/Edge biến giao diện trình phát YouTube thành **Liquid Glass WebGL thời gian thực chuẩn iOS 27** — gồm khúc xạ kính trực tiếp, làm mờ Gaussian, tán sắc RGB, ánh sáng Fresnel chạy theo trỏ chuột, kéo giãn đàn hồi vật lý, hộp Cài đặt / Chuột phải nẩy 3D, hiệu ứng bật/ẩn thanh điều khiển kiểu mở khóa iPhone, quản lý hồ sơ cấu hình và 5 ngôn ngữ.

---

## Major Highlights & What's New (`v1.4` Big Update)

### ✨ iOS 27 Liquid Glass Optics & Lighting
- **Real-Time WebGL Refraction Engine:** Samples live video frames behind every control pill, center Play/Seek circle, Settings menu, and right-click Context menu with lens refraction, Gaussian blur, chromatic aberration, vibrancy, and glass tint.
- **Refined Localized Cursor-Reactive Fresnel:** Focused, delicate glass specular glint (`38–84px` radius) that glides smoothly along the bevel closest to your pointer without washing out large menus.
- **Localized Click & Drag Glow Orb:** Clicking or dragging any control radiates a soft, wide circular spotlight centered right under your pointer that smoothly blooms in and fades out — replacing harsh flat white hover circles and YouTube's opaque Spacebar pause bezel.

### 🫧 iOS 27 Elastic Physics & 3D Animations
- **True Affine Rubber-Band Drag-Stretch (`scale(sX, sY)`):** Press and tug any control bar pill, center Play/Seek circle, Settings card, or Context menu to stretch it like a real liquid droplet (circles deform into true mathematical ovals in the WebGL SDF shader) and snap elastically back on release.
- **Whole-Box Directional Liquid Morphing:** Switching Settings submenus (e.g. *Settings ↔ Quality / Subtitles*) drives whole-box momentum surges, elastic stretch/squash, and subtle 3D tilt in the exact direction the panel expands or shrinks — locked at 0ms lag between DOM text and WebGL glass via Web Animations (`KeyframeEffect`).
- **3D Tilt-Bend Menu Launch & Bouncy Drop-Close:** Opening Settings launches straight up from the bottom bar with iOS 27 3D perspective tilt-bend (`perspective + rotateX/Y/Z`) from Frame 0 (zero fade-then-jump glitch), and closing plays an anticipation bounce drop-down back into the bar. Right-click Context menus pop in with matching 3D corner tilt.
- **iPhone Lock-Screen Hover Unlock & Fly-Out Bounce:** Hovering onto a hidden video smoothly flies all bottom control pills and center Play/Seek circles into place from Frame 0 with spring bounce; when controls auto-hide, they tuck and bounce cleanly outward.
- **Full-Capsule Menu Hover Pills:** Settings and Context menu items highlight with smooth full-capsule pills matching the rounded glass container.

### 🎛️ Customization, Profiles & Companion Support
- **Clean Default Preset & Config Profiles Manager:** Ships with a refined clean Liquid Glass default preset, quick-switch profile chips, and full JSON Import/Export.
- **Flexible Control Layouts:** Supports grouped, split, or individual right controls, additive (`Add`) / `Screen` / `Normal` icon blend modes, and optional centered Play/Pause + Rewind/Forward Liquid Glass circles.
- **Seamless Companion to [YouTube Danmaku](https://github.com/AleX10019/youtube-danmaku):** Automatically wraps Danmaku's inline comment composer directly inside the WebGL Liquid Glass control pill.
- **5 Languages & 1-Click GitHub Updater:** Switch anytime between **Tiếng Việt, English, 日本語, 中文, 한국어**, with automatic GitHub Release update notifications (`NEW` badge) and Windows `Update.bat`.

---

## Tóm tắt các thay đổi lớn (`v1.4`)

- **Ánh sáng Fresnel & chạm chuẩn iOS 27:** Thu gọn vệt sáng viền chạy theo con trỏ chuột cho nhỏ nhẹ tinh tế hơn; phát sáng tròn mềm tập trung theo vị trí click/kéo thay cho khung sáng cũ; loại bỏ chấm tròn trắng hover mặc định và vòng tròn đen khi bấm phím `Space`.
- **Vật lý kéo giãn đàn hồi thực thụ:** Bấm giữ và kéo giãn mọi khối nút (thanh bar, nút Play/Tua giữa, hộp Cài đặt, menu Chuột phải) biến dạng chuẩn `transform scale` trong shader WebGL rồi thả buông nẩy đàn hồi về vị trí cũ.
- **Hoạt ảnh 3D Tilt-Bend & Morphing vật lý:** Hộp Cài đặt nhảy từ dưới lên kèm độ nghiêng 3D quán tính ngay từ Frame 0 (không còn nháy mờ trước) và nẩy tụt xuống khi đóng; đổi mục con (Chất lượng / Phụ đề) tạo lực đẩy morphing toàn khối mượt mà; menu chuột phải cũng bật nẩy 3D đồng bộ.
- **Hiệu ứng mở/ẩn thanh điều khiển kiểu mở khóa iPhone:** Rê chuột vào video thì các khối nút bar & nút Play/Tua giữa phóng nẩy về vị trí ngay từ Frame 0; khi tự ẩn thì nhún nẩy bay ra ngoài mượt mà.
- **Hover bo tròn full-capsule** cho từng dòng trong hộp Cài đặt & menu Chuột phải, kèm **1-Click `Update.bat`** trên Windows.

---

## Installation / Cài đặt

1. Download the latest `.zip` from [**Releases**](https://github.com/AleX10019/youtube-liquid-glass-extension/releases) (or click **Code → Download ZIP**) and extract it to a folder.
2. Open `chrome://extensions` (or `edge://extensions`).
3. Turn on **Developer mode** (Chế độ nhà phát triển).
4. Click **Load unpacked** (Tải tiện ích đã giải nén) and select the extracted folder (the folder containing `manifest.json`).
5. Open any YouTube video and click the extension icon to tune optics, material, shapes, and profiles live.

## Updating / Cập nhật bản mới

When a new version is released on GitHub, the extension icon shows a **`NEW`** badge (or click **Check updates** in the popup):

- **1-Click Updater (Windows – Recommended):** Double-click **`Update.bat`** inside the extension folder → it automatically downloads the latest GitHub Release and updates all files (keeping all your settings & profiles), then just click **Reload** in `chrome://extensions`.
- **Manual (macOS / Linux / Windows):** Click **Download** in the popup, extract over the old folder, and click **Reload** in `chrome://extensions`.

---

## Releasing a New Version (For Maintainers)

1. Bump `"version"` in `manifest.json` (e.g. `1.4` → `1.5`).
2. Commit and push to `main`.
3. Create and push a matching tag (`v1.5`) — GitHub Actions (`.github/workflows/release.yml`) will automatically package the `.zip` and publish a GitHub Release.

## License

[MIT](LICENSE) © 2026 AleX10019
