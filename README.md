# P2P File Share

A secure, serverless file sharing application built with **React**, **Vite**, and **WebTorrent**. Transfer files directly between browsers (peer-to-peer) without uploading them to any cloud server.

## 🚀 Features

- **Direct P2P Transfer**: Files stream directly from sender to receiver.
- **No Size Limits**: Transfer files of any size (subject to browser memory limits, recommended <2GB).
- **Secure**: Data never touches a central server; it's encrypted via WebRTC.
- **Real-time Stats**: View transfer speed, peers connected, and progress.
- **Cross-browser**: Works on Chrome, Firefox, Brave, and Edge.

## 🛠️ Tech Stack

- **Frontend**: React, Vite, Tailwind CSS
- **P2P Engine**: [WebTorrent](https://webtorrent.io/) (BitTorrent over WebRTC)
- **Backend (Signaling only)**: Node.js, Express, Socket.io (for peer discovery)

## 🔄 How it Works

The application uses **BitTorrent over WebRTC** to connect browsers directly.

1. **Sender** selects a file.
2. The app fragments the file and generates a **Magnet Link**.
3. Sender shares the link with the Receiver.
4. **Receiver** opens the link.
5. Browsers connect via the signaling server and transfer data directly.

> **Note:** Since files are not stored on a server, **the Sender must keep their browser tab open** until the Receiver finishes downloading.

## 📦 Usage

### Development

1. **Install Dependencies**

   ```bash
   npm install
   ```

2. **Start Dev Server (Client + Signaling Server)**
   ```bash
   npm run dev:all
   ```
   Access the app at `http://localhost:5173`.

### Production Build

1. **Build Client**

   ```bash
   npm run build
   ```

2. **Start Production Server**
   ```bash
   npm start
   ```

## ⚠️ Limitations

- **Browser Memory**: Extremely large files (>2GB) may crash the browser tab because the file must be hashed in memory.
- **Connectivity**: Some corporate or school networks block WebRTC/P2P traffic.

## 📝 License

MIT
