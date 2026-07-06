<p align="center">
  <img src="assets/banner.svg" alt="FastDrop — Instant file & live-text sharing on your Wi-Fi" width="720">
</p>

**Instantly share files and live text between devices on your Wi-Fi.**

Run one command, open a URL on your phone, and drop files or type text that appears on every connected device in real time. No accounts, no cloud, no setup — everything stays on your network and vanishes when the server restarts.

## Run

```
node server.js
```

Zero dependencies — just Node.js. The terminal prints two URLs:

- `http://localhost:3210` — this device
- `http://<your-ip>:3210` — open this on your phone or any other device on the same Wi-Fi

## Features

- **Live text** — type on one device, it appears instantly on all others; Copy button included
- **Files** — drag & drop anywhere on the page (or tap to choose), download/delete from any device, upload progress bar
- **Themes** — light/dark toggle with soft colors, follows system preference by default
- **Ephemeral** — files and text are wiped every time the server restarts

## Notes

- Change the port with `PORT=8080 node server.js`
- If other devices can't connect, allow Node through your firewall for private networks
