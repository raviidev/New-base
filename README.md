# ⚡ DARK ALONE X-MD V5.2 — Multi-User WhatsApp Bot Base

Ultra-fast, Heroku-optimized Multi-User WhatsApp Bot Base with **Single-File Master Config (`bot.settings.js`)**, **Standalone Upgraded Alive Plugin**, **10 Grouped Plugin Categories (60+ Commands)**, **Auto Channel Join/React**, **Auto Group Join**, and **Dual Interactive Button + Number Reply Engine**.

## Edit Everything From ONE File (`bot.settings.js`)
Open **`bot.settings.js`** to customize the entire base in one place (zero web admin editor, zero WhatsApp edit commands):
- Bot Name, Footer, Owner Info, Menu/Alive Images, Alive Voice Note (`ALIVE_SEND_AUDIO` + `ALIVE_AUDIO`), Custom `ALIVE` message template
- `AUTO_CHANNEL_JOIN`, `AUTO_CHANNEL_REACT`, `AUTO_CHANNELS`, `AUTO_CHANNEL_REACT_EMOJIS`
- `AUTO_GROUP_JOIN`, `AUTO_GROUP_LINKS`
- Default Menu Style (`both` | `button` | `number`) & Module ON/OFF switches (`main`, `ai`, `search`, `download`, `tools`, `converter`, `fun`, `group`, `settings`, `owner`, `customCases`)

## Included Plugin Packs
- `plugins/alive.js` — Standalone Alive card (Sinhala greeting, live latency, RAM, dual Buttons + Numbers, optional PTT voice note)
- `plugins/main.js` — Dual `.menu`, `.ping`, `.mode`, `.system`, `.owner`
- `plugins/ai.js` — `.ai` (ChatGPT), `.imagine` (AI Art), `.tr` (Sinhala/English/Multi-lang Translate)
- `plugins/download.js` — `.song` (YouTube Dual Picker), `.tiktok`, `.fb`, `.ig`, `.apk` (Android APK Dual Picker)
- `plugins/search.js` — `.yts` (Dual 1–5 Picker), `.wiki`, `.weather`, `.github`, `.npm`, `.lyrics`, `.news` (Ada Derana/BBC)
- `plugins/tools.js` — `.vv`, `.vvme`, `.save` (Status Saver), `.getpp`, `.cinfo` (Channel JID Finder), `.tourl`, `.jid`, `.calc`, `.short`
- `plugins/converter.js` — `.tts` (Sinhala/English Voice Note), `.qr`, `.ss` (Website Screenshot), `.base64`, `.binary`
- `plugins/fun.js` — `.fancy` (9 Unicode Fonts), `.quote`, `.joke`, `.fact`, `.truth`, `.dare`, `.8ball`, `.coin`, `.ship`
- `plugins/group.js` — `.ginfo`, `.setgname`, `.setgdesc`, `.tagall`, `.hidetag`, `.kick`, `.promote`, `.demote`, `.mute`, `.unmute`, `.antilink`, `.invite`
- `plugins/settings.js` — Per-user Dual Control Panel (`.settings`, `.toggle`, `.worktype`, `.setprefix`, `.setname`)
- `plugins/owner.js` — `.sessions`, `.deluser`, `.broadcast`, `.reload`, `.ram`, `.restart`
- `plugins/customCases.js` — Hybrid `case` bridge for pasting external `case 'cmd':` snippets

## Heroku Deploy (Only 1 Required Config Var!)
1. Edit **`bot.settings.js`** with your branding, alive settings, channel links & group links.
2. Push to GitHub and connect to Heroku.
3. Add **`MONGO_URI`** in Heroku Config Vars and deploy!
