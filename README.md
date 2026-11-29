# I&Care

Billing and inventory app for the I&Care mobile and accessories shop.

## What it does

- GST and non-GST bills, printed on A4
- Phone stock by IMEI, accessory stock by quantity
- Barcode scanning, with sticker labels for items without a barcode
- Customers saved automatically from bills
- Aadhaar linking, offline
- Light and dark mode

## Run it locally

```powershell
npm install
Copy-Item .env.example .env.local
npm run db:migrate
npm run dev
```

Fill in the secrets in `.env.local` first. Then open http://localhost:3000 and finish the one-time setup.

## Tech

Next.js, TypeScript, Drizzle ORM. SQLite locally, Turso in production, deployed on Vercel.
