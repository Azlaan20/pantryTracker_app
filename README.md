# Pantry Tracker

[Open Pantry Tracker](https://pantry-tracker-app-two.vercel.app)

A Next.js app for a private pantry. For an existing account, select Forgot password? and request a reset link using your registered email. Your Pantry Tracker password is separate from your Google password. Register with email and password, add an item and quantity, search, then use + or − to adjust stock. The last decrement removes the item. Drag filtered results or use the up arrow. Ordering stays in this browser per account. The light and dark themes use Roboto and green controls.

![Inventory with four foods, their quantities and buttons to change them](docs/list.webp)

*The app with test data.*

## Setup

Use Node 24.12+ on the 24.x line, npm and Java 25 for Firebase CLI 16.0.0. Run `npm ci`. For local development start `npx -y firebase-tools@16.0.0 emulators:start --only auth,firestore --project demo-pantry`. In another shell set NEXT_PUBLIC_EMULATORS to 1 before `npm run dev`. Visit http://localhost:3000. Without this flag set NEXT_PUBLIC_FIREBASE_API_KEY in an ignored .env.local file or the Vercel project before building. Use the public browser key matching the Firebase web app in firebase.js. For a fork, replace that public web configuration, enable email/password and provision a Firestore database in your own project. Never add private keys.

## Architecture

Firebase Auth restores the local session. The auth observer mounts a UID-keyed inventory and unsubscribes its snapshot listener on unmount. Items use users/{uid}/inventory/{trimmed case-sensitive name}. Names have 1–80 characters. Slashes, control characters and reserved IDs are invalid. A transaction reads and updates an integer quantity between 1 and 999999. Firestore rules check the path owner and enforce the schema. All other paths are denied to client SDKs.

## Verification and release

Run `npm test`, `npm audit` and `npx playwright install chromium`. With NEXT_PUBLIC_EMULATORS=1 run `npm run build`, then with ports 3100, 8080 and 9099 free run `npx -y firebase-tools@16.0.0 emulators:exec --project demo-pantry --only auth,firestore "npm run integration"`. CI performs these checks on pushes and pull requests. Unset the emulator flag and run `npm run build` for production. Review the preview before merging to main. Vercel project pantry-tracker-app uses Node 24 and Next.js defaults. Deploy rules separately with `npx -y firebase-tools@16.0.0 deploy --only firestore:rules --project inventory-management-59738`. Roll back the app by promoting a tested compatible build. Keep legacy paths denied.

## Legacy records

Only an administrator should run scripts/migrate.cjs. It targets inventory-management-59738. Keep legacy client access closed and pause administrative writes. Install firebase-tools@16.0.0 outside this checkout, sign in with the Firebase CLI and point FIREBASE_TOOLS_LIB to that installation's absolute firebase-tools/lib directory. Run `node scripts/migrate.cjs MODE` for each step.

1. plan checks source fields and exact UID matches. Investigate missing owners separately. Never infer a new owner from an item name.
2. backup creates protected pantryBackups copies with source timestamps. Repeat to verify unchanged copies.
3. apply creates eligible items and pantryMigration markers atomically. Existing targets cause an abort. Missing owners remain quarantined in the source and backup. Repeats skip markers.
4. verify checks the initial quantities and commit times before opening access. rollback removes only unchanged generated pairs using update-time conditions. Changes block rollback. Source and backups remain intact. This small-dataset tool aborts on pagination or over 500 writes. It cannot reconstruct records overwritten by the old shared IDs.

## Licence

No licence has been chosen. Please ask before reusing the code.
