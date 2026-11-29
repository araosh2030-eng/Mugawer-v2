# Mugawer - Engineering Rules (System Design Guide for the AI coder)

Read this before writing or changing any code in this project. Apply these rules in every web app (Citizens, Restaurants and Shops, Collectors). Scale is a capstone/prototype today, but design it so it can grow without rewrites. Do not over-engineer: apply each rule at the simple level that fits, and leave clean extension points.

## 1. Foundations: how a request travels
- Keep a clear flow: UI -> API layer (one service file per domain) -> business logic -> database. No database or provider calls directly inside UI components.
- Every API call has: input validation, authentication check, authorization check, consistent JSON response shape ({ ok, data, error }), and proper HTTP status codes.
- Show loading, empty and error states on every screen. Never leave a blank page on failure.

## 2. Latency and throughput
- Paginate every list (listings, orders, transactions, notifications): cursor or page size of 20. Never load whole collections.
- Load only the fields needed. Lazy-load images and heavy components. Debounce search inputs (300 ms).
- Avoid N+1 reads: batch or denormalize what lists need to show.

## 3. Napkin math (keep numbers in mind)
- Assume thousands of users, tens of thousands of listings and orders. Index and paginate accordingly. Images are the heaviest data: compress and resize on upload (max about 1600 px, quality about 80), store thumbnails for lists.

## 4. Scaling
- Stateless services: no user state stored in server memory. Session/auth state lives in the auth provider or database, so any instance can serve any request.
- Put static assets and images behind a CDN (hosting default or storage CDN) with long cache headers and hashed filenames.
- Caching: cache read-heavy, rarely changing data (catalog, prices, categories, offers) in memory with a TTL (5 to 15 minutes) and invalidate on change. Never cache wallet balances, points, or order status as truth.

## 5. Data and storage
- Use one primary database as the source of truth (Firestore/SQL as configured). Model data by access patterns: what each screen needs to read.
- Add indexes for every filter/sort combination used (category + status + createdAt, userId + createdAt, etc.).
- IDs: use unique, non-guessable IDs (UUID/auto IDs), never sequential numbers in URLs. Store createdAt/updatedAt on everything.
- Money and points: store as integers (piasters for EGP, whole points), never floats. Every balance change writes an append-only ledger row (wallet_transactions, points_ledger) and updates the balance in the same transaction. The balance must always equal the sum of its ledger.
- Use transactions for anything that changes more than one record (sale confirmation + wallet transfer + points for both sides).
- Idempotency: operations that must not repeat (confirm sale, redeem points, withdraw, referral reward) carry an idempotency key or check state first, so a double tap or retry never pays twice.
- Soft-delete listings and orders (status flag); hard delete only on account deletion, which must remove personal data.
- Files and media (photos): upload to object storage, save only the URL and metadata in the database. Validate type and size.

## 6. Communication
- Consistent REST-style endpoints per resource with versioning in the path (/api/v1/...). Use clear names, correct verbs, standard error format.
- Chat and live updates (store chat, order status): use realtime listeners/subscriptions where the backend supports them, otherwise short polling with backoff. Keep messages small and paginated.
- Slow or non-critical work (notifications, impact receipt generation, emails later) runs asynchronously from the main request, so the user never waits for it.

## 7. Reliability
- Validate everything twice: in the UI for experience and on the server for truth.
- Timeouts and retries: external calls (geocoding, maps, SMS later) have a timeout (5 to 8 s), limited retries with exponential backoff, and a graceful fallback message.
- Rate limiting: limit sensitive actions per user and per IP (login attempts, registration, listing creation, chat messages, withdrawals, invites). Return a clear "try again later" message. Nominatim geocoding: max 1 request per second.
- Fail safe: if something fails midway, the user must never lose money or points, and the state must stay consistent.
- Observability: structured logs for key events (register, login, request created, status changed, deal confirmed, withdrawal) with user ID and request ID, no secrets or personal data in logs. Add a simple error boundary and a health check.

## 8. Architecture
- Build as a clean modular monolith: separate modules for auth, users, catalog, sell requests, store/listings, chat, wallet, points, offers, notifications, geo. Each module has its own service layer and data access, so it can be split later.
- Shared code (design tokens, UI components, geo service, money/points helpers, validators) lives in shared folders and is reused by all three apps.
- Configuration (prices, governorates list, points rates, discount multiplier, commission) lives in config files or database settings, never hardcoded inside components.
- Keep Arabic RTL / English LTR support in one i18n layer with translation keys.

## 9. Security (non-negotiable)
- Authentication: hashed passwords by the auth provider (never plain text), minimum 8 chars with at least one symbol, secure sessions/tokens with expiry, protection against brute force.
- Authorization: check on the server that the user owns the resource or has the role (citizen / restaurant / collector / admin) for EVERY read and write. Never trust IDs or roles sent from the client. Database rules must enforce this too.
- Privacy: exact GPS coordinates, home address, phone number, wallet and sale QR tokens are private. Public responses (listings, chats) expose only the public area name and optional phone the user chose to show.
- Secrets: API keys and tokens only in environment variables/secrets, never in code, never in the repo, never in logs, never in client bundles unless the provider key is designed to be public and is restricted.
- Protect against XSS (escape user content, no raw HTML), injection (parameterized queries/validated inputs), CSRF where cookies are used, and unsafe file uploads. Add basic security headers.
- QR codes: the sale QR carries a random, single-use, expiring token tied to the listing; confirming marks it used.
- Account deletion removes personal data and anonymizes ledger rows needed for accounting.

## 10. Shipping
- Testing: write tests for the money and points logic (earn, redeem, discount, withdrawal with 0.5% commission, double-tap idempotency), authorization rules, and the key flows (register, sell request, QR deal). Test Arabic and English.
- Keep changes small and reversible. Use environment-based configuration (dev/prod). Seed data only in dev.
- Before finishing any change: run the app, check the browser console for errors, test the main flow on desktop and mobile widths, and confirm nothing else broke.

## 11. Whole systems: patterns to reuse
- URL-shortener style IDs: short, random, unique codes for invite links and sale tokens, collision-checked.
- News-feed style lists (store listings, offers, order history): paginated, sorted by createdAt, with cached counters instead of counting each time.
- Chat system pattern (store chat): one conversation per buyer + seller + listing, messages ordered by time, read/unread state, pagination, realtime updates.
- Think in HLD first (modules, data, flows) and LLD second (types, functions, validation) before coding each feature, and state assumptions in code comments.

## Definition of done for any feature
1. Works for the user flow and for the edge cases (empty, error, offline, double tap).
2. Validated and authorized on the server.
3. Money/points consistent and ledgered.
4. Private data not leaked.
5. Fast on lists (paginated and indexed).
6. Arabic RTL and English LTR both clean, responsive.
7. No secrets in code, no console errors.
