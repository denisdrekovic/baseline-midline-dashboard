This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Survey rounds

- `src/data/rounds/baseline/`: the 2024 baseline cross-section (2,579 households), converted by `scripts/csv-to-baseline.ts`.
- `src/data/rounds/midline/`: the 2026 midline, built by `scripts/build-midline.ts` from the analyst's final household file of 2 December 2026 (incomes, benchmark flags, panel, scores), with coordinates and raw answers from the Heurista export (study `s_tLDtrv_QNJwG`). Source, field mapping and limits are in `docs/MIDLINE-DATA-2026.md`.

## Logins

Dashboard users come from two Vercel settings, both comma-separated `user:password` lists: `AUTH_USERS` (the original list) and `AUTH_USERS_EXTRA` (further logins added later, such as the partner login created on 2 December 2026). A username that starts with `admin` gets the admin role; every other user is a viewer. `SESSION_SECRET` must be set on every project; without it the app falls back to a published default.
