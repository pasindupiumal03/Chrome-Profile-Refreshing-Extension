# Sync Refresh Monitor Extension

A powerful Chrome Extension for **sequential multi-profile refreshing** and **real-time keyword detection**. Coordinate multiple Chrome profiles to monitor pages simultaneously with anti-detection timing.

![Extension Preview](./src/assets/icons/extension-popup.png)

## 🌟 Key Features

*   **Sequential Refresh Strategy**: Profiles refresh one-by-one with a configurable gap (e.g., 1s) to avoid 403 errors.
*   **Real-Time Sync**: Uses a local WebSocket server to coordinate all profiles instantly.
*   **Keyword Detection**: Automatically scans page content for specific keywords (e.g., "Associate").
*   **Instant Stop**: When *any* profile finds the keyword, **ALL** profiles stop immediately.
*   **Finder Identification**:
    *   **🎉 Green**: The profile that found the keyword shows a success message.
    *   **🛑 Red**: All other profiles show who found it (e.g., "Found by: profile_abc").
*   **Background Operation**: Works even when the popup is closed or profiles are minimized.

---

## 📁 Project Structure

```
/extension
├── dist/                # Production build (Load this in Chrome)
├── public/              # Static assets (manifest.json, icons)
├── src/
│   ├── background/      # Service Worker (Sync logic, Scheduler)
│   ├── content/         # Content Script (Keyword scanner)
│   ├── popup/           # React UI (Control panel)
│   └── utils/           # Shared utilities (logger, storage, websocket)
├── server/              # Node.js WebSocket Server
│   ├── server.js        # Server logic
│   └── package.json     # Server dependencies
└── webpack.config.js    # Build configuration
```

---

## 🚀 Installation Guide

### Prerequisites
*   Node.js installed.
*   Google Chrome (multiple profiles recommended for testing).

### 1. Build the Extension
Open a terminal in the project root:
```bash
npm install
npm run build
```
This creates a `dist` folder.

### 2. Start the Sync Server
Open a **new** terminal window:
```bash
cd server
npm install
node server.js
```
*You should see: `🚀 Local Sync Server running on ws://localhost:9696`*

### 3. Load into Chrome
1.  Open Chrome and go to `chrome://extensions/`.
2.  Enable **Developer mode** (top right).
3.  Click **Load unpacked**.
4.  Select the `dist` folder from this project directory.
5.  **Repeat for every Chrome Profile** you want to use.

---

## 🎮 Usage Instructions

1.  **Open the Extension**: Click the extension icon in the toolbar.
2.  **Configure Settings**:
    *   **Keyword**: Enter the text to search for (e.g., "Sold Out", "Add to Cart").
    *   **Refresh Gap**: Time between refreshes (e.g., `1000` ms).
3.  **Start Monitoring**:
    *   Click **Start Monitoring** on *any* profile.
    *   **ALL** connected profiles will automatically start scanning and refreshing in sequence.
    *   Status turns **🟡 MONITORING**.
4.  **Detection**:
    *   If a profile finds the keyword:
        *   It stops and turns **🎉 SUCCESS (Green)**.
        *   All other profiles stop and turn **🛑 STOPPED (Red)**, showing the finder's ID.
5.  **Reset**:
    *   Click **"Reset & Start"** on any profile to restart the cycle for everyone.

---

## �️ Troubleshooting

*   **"Connected" but not refreshing?**
    *   Ensure the WebSocket server is running (`node server.js`).
    *   Check if the **Refresh Gap** is reasonable (e.g., 1000ms).
*   **Red "Stopped" on the Finder Profile?**
    *   This is fixed in the latest version. Ensure you reload the extension in `chrome://extensions` after any code changes.
*   **Server Error?**
    *   If port `9696` is busy, edit `server/server.js` and `src/background/index.js` to use a different port.

---

## 📜 License
Private / Custom Development.
