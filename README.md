# YouTube Liquid Glass

Chrome / Edge extension (Manifest V3) that brings **real-time WebGL Liquid Glass** refraction, Gaussian blur, chromatic dispersion, and Fresnel specular highlights to YouTube player controls — with live preview, custom config profiles, optional center Play/Seek controls, and 5 languages.

> Tiện ích Chrome/Edge áp dụng hiệu ứng **Liquid Glass WebGL thời gian thực** (khúc xạ kính, làm mờ Gaussian, tán sắc RGB, viền sáng Fresnel) lên thanh điều khiển YouTube kèm xem trước trực tiếp, hồ sơ cấu hình, cụm nút Play/Tua giữa màn hình và 5 ngôn ngữ.

---

## Features / Tính năng nổi bật

- **Real-Time WebGL Glass Engine:** Samples live video frames behind YouTube's control pills for authentic lens refraction, Gaussian blur, chromatic aberration, vibrancy, and Fresnel rim lighting.
- **Clean Default Preset & Custom Profiles:** Ships with a tuned clean Liquid Glass default preset, plus a full Config Profiles manager with quick-switch chips and JSON Import/Export.
- **Flexible Layout & Center Controls:** Supports grouped, split, or individual right controls, additive (`Add`) / `Screen` / `Normal` icon blend modes, and optional centered Play/Pause + Rewind/Forward Liquid Glass buttons.
- **Works Seamlessly with [YouTube Danmaku](https://github.com/AleX10019/youtube-danmaku):** Automatically wraps the comment composer inside the WebGL Liquid Glass control pill.
- **5 Languages:** Switch anytime between **Tiếng Việt, English, 日本語, 中文, 한국어**.
- **Built-in GitHub Update Checker:** Checks [GitHub Releases](https://github.com/AleX10019/youtube-liquid-glass-extension/releases) automatically and displays a `NEW` badge + download button in the popup when a new version is published.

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

1. Bump `"version"` in `manifest.json` (e.g. `1.0.0` → `1.1.0`).
2. Commit and push to `main`.
3. Create and push a matching tag (`v1.1.0`) — GitHub Actions (`.github/workflows/release.yml`) will automatically package the `.zip` and publish a GitHub Release.

## License

[MIT](LICENSE) © 2026 AleX10019
