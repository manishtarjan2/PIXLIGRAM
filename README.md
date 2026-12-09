# PIXLIGRAM

PixLix & Pixligram — Event Media Delivery, Studio/Customer/Guest Portals, and Social Platform.

## Structure
- `apps/web` — React + Vite + Tailwind frontend (Vercel-ready via `vercel.json`)
- `apps/api` — Express + TypeScript + SQLite/Mongoose media & social API
- `uploads/events` — Event gallery photos, videos, thumbnails, and compressed streams
- `uploads/social` — Social posts, Vybe reels, 24h Moments, avatars, Ping attachments & audio

## Local Development
```powershell
npm install
npm run dev
```

- Web: `http://localhost:3000`
- API: `http://localhost:5000`
