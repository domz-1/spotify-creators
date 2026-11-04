# 🎧 Spotify for Creators — TypeScript SDK & Automation CLI

> Programmatic control of **Spotify for Creators (formerly Anchor)** — upload episodes, schedule them, manage covers, and automate your entire podcast workflow from code or CLI. Built with [Bun](https://bun.sh).

[![Bun](https://img.shields.io/badge/Bun-1.x-black)](https://bun.sh)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue)](https://www.typescriptlang.org)
[![License](https://img.shields.io/badge/license-private-red)](#license)

---

## ✨ Features

- 📤 **Upload episodes** — full pipeline: audio + title + description + cover + schedule in one call
- 🗓️ **Schedule & publish** — set future publish dates, revert to draft, or publish immediately
- 🖼️ **Cover management** — upload/replace episode cover images
- 📋 **List & inspect** — enumerate episodes, fetch details, check status
- 🎬 **YouTube integration** — download recitations from YouTube and upload to Spotify in one command
- 🧩 **Juz concatenation** — merge episodes into full-juz compilations with timeline generation
- 🔁 **Batch uploads** — upload all remaining episodes from a manifest
- 💻 **SDK + CLI** — use as a library in your own TypeScript code, or from the command line

---

## 📁 Project Structure

```
spotify-creators/
├── src/
│   ├── client.ts          # SpotifyCreatorsClient — the SDK
│   ├── cli.ts             # CLI entry point (bun run src/cli.ts …)
│   ├── types.ts           # TypeScript types
│   └── index.ts           # Public exports
├── download_and_upload_yt.ts   # YouTube → Spotify pipeline
├── process_arbaeen.ts           # Concatenate juz, build timeline
├── upload_all_remaining.ts      # Batch upload all remaining episodes
├── upload_compilations.ts       # Upload juz compilations
├── AUTOMATION_PLAYBOOK.md       # Step-by-step automation recipes
└── .env.example                 # Environment template
```

---

## 🚀 Install

```bash
bun install
cp .env.example .env
# then edit .env with your real credentials
```

---

## ⚙️ Environment Variables

Copy `.env.example` → `.env` and fill in:

| Variable | Description |
|---|---|
| `SPOTIFY_BEARER_TOKEN` | Bearer token from your logged-in Spotify for Creators session (extract from browser DevTools → Network → any `/api/` request) |
| `SPOTIFY_SHOW_URI` | Your show URI (e.g. `spotify:show:06NRDgYUgY0g3buUz2uYqt`) |
| `SPOTIFY_STATION_ID` | Numeric station ID (from Anchor API) |
| `SPOTIFY_WEB_STATION_ID` | Short station ID (from Anchor web UI) |
| `SPOTIFY_USER_ID` | Numeric user ID |

> ⚠️ **Never commit `.env`.** It's git-ignored by default.

---

## 🛠️ CLI Usage

### List episodes
```bash
bun run src/cli.ts list 1 10
```

### Episode details
```bash
bun run src/cli.ts info 128708076
```

### Upload & schedule full episode
```bash
bun run src/cli.ts upload ./audio.mp3 "عنوان الحلقة" "وصف الحلقة" \
  --schedule="2026-11-25T14:30:00Z" --cover="./cover.jpg"
```

### Upload & publish immediately
```bash
bun run src/cli.ts upload ./audio.mp3 "عنوان" "وصف" --publish
```

### Schedule an existing draft
```bash
bun run src/cli.ts schedule 128708076 "2026-11-20T10:00:00Z"
```

### Revert episode to draft
```bash
bun run src/cli.ts draft 128708076
```

### Upload cover for an episode
```bash
bun run src/cli.ts cover e3rmc1c ./cover.jpg
```

---

## 💻 SDK Usage (TypeScript)

```typescript
import { SpotifyCreatorsClient } from "./src";

const client = new SpotifyCreatorsClient();

// Upload + schedule in one call
const result = await client.createFullEpisode({
  audioFilePath: "./episode.mp3",
  title: "سورة الغاشية",
  description: "تفسير السعدي",
  coverImagePath: "./cover.jpg",
  scheduleDate: "2026-11-25T14:30:00Z",
});

console.log("Uploaded episode ID:", result.episodeId);

// Manage existing episodes
await client.unpublishToDraft(result.episodeId);
await client.scheduleEpisode(result.episodeId, "2026-11-30T10:00:00Z");
```

---

## 🎬 Automation Playbooks

See [`AUTOMATION_PLAYBOOK.md`](./AUTOMATION_PLAYBOOK.md) for end-to-end recipes:

- **YouTube → Spotify** — download a YouTube recitation and upload it as an episode
- **Juz compilation** — concatenate episodes into a single full-juz file with timeline metadata
- **Bulk upload** — schedule all remaining episodes from a manifest

---

## 📋 Scripts

| Script | Purpose |
|---|---|
| `download_and_upload_yt.ts` | Download a YouTube video/audio → upload to Spotify |
| `process_arbaeen.ts` | Concatenate episodes, build timeline, schedule |
| `upload_all_remaining.ts` | Bulk-upload all pending episodes from manifest |
| `upload_compilations.ts` | Upload juz compilation files |

---

## ⚠️ Security Notes

- **Bearer tokens expire** — re-extract from DevTools when you get `401`
- **Never commit `.env`** — it contains live credentials
- **Never commit `.mp3` / `.jpg`** — audio & covers are git-ignored by default

---

## 📄 License

Private — not for redistribution.

---

Built with ❤️ using [Bun](https://bun.sh), [TypeScript](https://www.typescriptlang.org), and the reverse-engineered Spotify for Creators API.
