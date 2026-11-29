# 06 — Website Structure: Site Map & User Flow

Project: **MUGAWER** — Smart Recycling Guide
Scope of this file: structure and navigation only. No colors, no visual styling (brand lives in `02-brand-and-design.md`).
Source: Ahmed's structure brief (WhatsApp, 26 Nov 2026), the reference mobile-app screenshots he sent (home / categories / account), plus `03-roles-workflows-data.md` and `04-requirements-and-capstone.md`.
Version: FINAL, 26 Nov 2026, with all of Ahmed's voice-note decisions (restaurant extras, tiers, commission, signup methods, marketplace model, points, cart).
Status legend: **[CONFIRMED]** = Ahmed stated it. **[PROPOSAL]** = my suggestion, needs his OK. **[TBD]** = open decision.

---

## 1. Big picture

The product is **one public website + three web applications** (a fourth interface comes later):

| # | Part | Type | Who |
|---|------|------|-----|
| A | Public website (entry) | **Website** — top navbar + footer, no sidebar | Visitors, everyone |
| B | Citizens section | **Web app** — sidebar | المواطنين |
| C | Restaurants & shops section | **Web app** — sidebar | المطاعم والمحلات |
| D | Collectors section (rubabikia dealers + recycling companies) | **Web app** — sidebar | تجار الروبابيكيا / الشركات |
| E | Tricycle rider interface | Web app, own interface | Later phase, not in current build |

Rules Ahmed confirmed:
- The **public website is the only "website"**. Everything behind login is a **web application with a sidebar**.
- The sidebar sits on the **right in Arabic (RTL)** and flips to the **left in English (LTR)**.
- Web app first; a mobile app follows later.
- Build order: **A (public site) → B (citizens) → C (restaurants) → D (collectors)**, one section at a time, finished fully before starting the next.

---

## 2. Roles

| Role | Account type | Notes |
|------|--------------|-------|
| Visitor | none | Sees only the public website (A) |
| Citizen (مواطن) | Citizen | Household seller + store buyer |
| Restaurant / Shop | Business | Has subscriptions (باقات) |
| Collector — rubabikia dealer | Collector | One shared account type with companies |
| Collector — company | Collector + company flag | Same account, but registering **as a company with company info** unlocks special features **[TBD: which features]** |
| Tricycle rider | Rider (later) | Applies from the public site; own interface, phase 2 |
| Admin | Admin | From SRS: users, requests, material prices, reports/Excel export. Placement **[TBD]** |

---

## 3. Site Map

### A. Public website (entry) — website, no sidebar

```
/                       Home: hero, intro to the three sections, "login as what" explainer,
                        mini preview of products from the exchange store, footer
/about                  About us  (من نحن)
/services               Services  (خدماتنا)
/store-preview          Small read-only teaser of the exchange marketplace (latest listings)
/login                  Login: phone number + password/OTP, email + password, or
                        "Continue with Google"  [CONFIRMED]
/register               Register (phone number, email, or Google) → role chooser:
                          • Citizen (مواطن)
                          • Restaurant / Shop (مطعم / محل)
                          • Collector (تاجر روبابيكيا / شركة) — one type; "register as company"
                            adds company info fields
/apply-rider            Apply to work with your tricycle or car (form only; interface later)
Footer: contact, terms & conditions, privacy policy, social links
```

### B. Citizens section — web app, sidebar

Sidebar items (Arabic labels as in the reference app):

```
/b/home                 الرئيسية — greeting, hero banner carousel, offers strip,
                        quick categories (البيكيا recyclables | الأشياء المستعملة used items)
/b/sell                 إنشاء طلب بيع — sell old household items:
                          • Catalog of preset items with fixed prices (per kg بالوزن or
                            per piece بالقطعة) — e.g. بلاستيك، زيت قلي، عبوات كارتون،
                            معادن، إلكترونيات، ورقيات، كتب
                          • Quantity picker per item (+ button, as in reference screenshots)
                          • "أخرى" (Other): add a custom item — quantity + short details
                          • Review → choose address → submit
/b/store                متجر التبادل — peer-to-peer marketplace, like Dubizzle  [CONFIRMED]
                        Users list items and other users contact them. NO in-app payment and
                        NO fulfillment: buyer and seller meet in person. Browse, search,
                        filter by category, listing page (photos, price, condition, seller,
                        area, meeting location).
/b/store/new            Create a listing: photos, title, category, price, condition,
                        description, area, meeting location (where to meet), optional seller
                        phone number shown on the listing, like Dubizzle  [CONFIRMED]
/b/store/my-listings    My listings: active / sold / hidden, edit, delete
/b/store/chat           Small chat between buyer and seller  [CONFIRMED]
/b/store/cart           سلة المتجر — store-only cart (saved items), separate from sell requests
                        [CONFIRMED]
/b/categories           التصنيفات — explore all categories; الأكثر استخداماً (most used)
/b/offers               العروض — offers and discounts
/b/orders               سجل الطلبات / طلباتي — history of sell requests with status
                        (marketplace listings live in my-listings; the cart is store-only)
/b/wallet               المحفظة — current balance (الرصيد الحالي), transactions,
                        0.5% commission on wallet payouts, shown before confirming  [CONFIRMED],
                        طلب الكاش (cash-out request), المحافظ المالية، التحويلات
/b/points               النقاط — points balance, history, redeem options
                        (100 points = 5 EGP; 30 points earned per request)  [CONFIRMED]
/b/account              الحساب — profile settings, تغيير كلمة الدخول, العناوين (addresses),
                        دعوة الأصدقاء (invite friends), اللغة (language toggle)
/b/support              الدعم — تواصل معنا، الشروط والأحكام، سياسة الخصوصية
```

### C. Restaurants & shops section — web app, sidebar

```
/c/dashboard            Dashboard — overview, active requests, subscription status
/c/dispose/new          إدراج حاجات للتخلص منها — create a disposal listing
                        (type: زيت قلي، كارتون، عبوات…, quantity, photos, preferred time)
/c/requests             طلباتي — list of disposal requests with status
/c/requests/:id/track   Live geographic tracking — where the collector / tricycle has
                        reached, Talabat-style (طلبات)  [CONFIRMED]
/c/subscriptions        الاشتراكات — subscription plans (باقات), tiers with different perks;
                        subscribers get recurring / priority pickup; non-subscribers pay
                        per request and see the cost when creating it  [CONFIRMED]
/c/account              إعدادات الحساب
```

Extra features — Ahmed asked us to help fill this section and **approved all four [CONFIRMED]**:
1. **Recurring schedule** — set a fixed weekly/monthly pickup instead of creating each request (ties to the subscription).
2. **Invoices & receipts** — per-pickup record of what was taken and its value.
3. **Monthly waste report** — quantities disposed by material, useful for the business and for the capstone "impact" story.
4. **Branches** — one account, several shop locations, each with its own address and requests.

### D. Collectors section (rubabikia dealers + companies) — web app, sidebar

```
/d/dashboard            Simple dashboard — available pickup requests
/d/requests             Available requests in TWO switchable views [CONFIRMED]:
                          1. MAP view (default): requests pinned geographically (GPS);
                             tap an area / pin → that request's items and details
                          2. LIST view ("الوضع العادي"): requests as a feed of posts,
                             like products; tap one → details incl. its location
/d/areas                أبرز الأماكن — highlighted zones with aggregated quantities
                        as ready shortcuts (e.g. "المعادي: X كجم كرتون"), so a big company
                        can take everything in one district / street / block at once
/d/my-jobs              Accepted collections, status, earnings
/d/account              إعدادات الحساب (+ company info when registered as a company)
```

Company-only extras **[TBD — Ahmed to define]**: e.g. bulk area claims, fleet/driver management, export reports.

### E. Tricycle rider interface — LATER PHASE (documented, not built now)

```
Apply from the public site (/apply-rider): has a tricycle, car, or any vehicle to collect with.
Pays a small subscription (~50 EGP)  [CONFIRMED, price indicative]
Gets ready-made pickup requests, a prepared route (خط سير), and a geographic map to follow.
Own interface, styled like rider apps (Talabat riders). Build after sections A–D are done.
```

### F. Admin — [TBD]

From the SRS: user management, request monitoring, material price management, reports + Excel export. Where it lives (separate /admin web app vs. hidden role) is still open.

---

### Subscription tiers (باقات الاشتراك) — **[CONFIRMED: names, prices and perk split from Ahmed]**

Pay-per-request (no subscription): cost is shown on each request, no extras. Kept.

| Tier | Name (AR / EN) | Price / month (EGP) | Perks [CONFIRMED] |
|------|----------------|---------------------|-------|
| 1 | بريميوم / Premium | 50 | Recurring schedule, invoices, basic live tracking |
| 2 | برو / Pro | 100 | Everything in Premium, priority dispatch, monthly waste report, multiple branches |

Notes: Ahmed rejected the earlier tiers as too expensive and oddly named. The names, prices and the perk split between the two tiers are all confirmed by Ahmed (26 Nov 2026). Pay-per-request stays as the no-subscription option.

---

## 4. User Flows

### Flow 1 — Visitor → registered user
1. Lands on `/` (public website), reads about the product and sections, sees marketplace teaser.
2. Clicks **تسجيل دخول / حساب جديد** in the top navbar.
3. Chooses a section: **مواطن | مطعم/محل | تاجر روبابيكيا/شركة**.
4. Signs up with **phone number**, **email**, or **Google**, then fills the profile fields for that role (company flag adds company fields).
5. Lands in that section's web app home (sidebar layout).

### Flow 2 — Citizen sells household items (core flow)
1. `/b/home` → **إنشاء طلب بيع** (`/b/sell`).
2. Browses the priced catalog (per-kg / per-piece), taps **+** to add items with quantities.
3. Optionally adds **أخرى** — a custom item with quantity and short details.
4. Reviews the estimated total → picks/confirms address → submits.
5. Request appears to collectors (section D, map + list).
6. Collector accepts and comes; citizen receives **cash on pickup**, or chooses the money to land **in the wallet** (platform takes **0.5%** on wallet payouts **[CONFIRMED]**, shown before confirming).
7. Citizen earns **points** (more orders / more quantity → more points).
8. Request status visible in `/b/orders`.

### Flow 3 — Citizen redeems points
1. `/b/points` shows balance and history. Each request earns **30 points**.
2. Redeem options **[CONFIRMED]**: cash to wallet, or offers/discounts.
3. Rate: **100 points = 5 EGP** **[CONFIRMED]**.

### Flow 4 — Marketplace: contact a seller and meet
1. `/b/store` (or the teaser on the public home) → listing page → sees price, seller, area and the meeting location.
2. Opens the small buyer-seller chat, or calls the seller if the seller added a phone number.
3. They agree on a place and meet in person. Payment and handover happen outside the app. Buyer can save items in the store cart (`/b/store/cart`).

### Flow 4b — Marketplace: list an item
1. `/b/store/new` → photos, title, category, price, condition, area, meeting location, optional phone number → publish.
2. Listing shows to all users; interested buyers chat or call.
3. Seller marks it sold; it moves to the sold tab in `/b/store/my-listings`.

### Flow 5 — Restaurant/shop disposes of items
1. `/c/dispose/new`: pick material type (e.g. frying oil, cartons), quantity, photos, time.
2. If **subscriber**: request covered by the plan (recurring/priority pickup per tier).
   If **not subscribed**: the per-request **cost is shown** before confirming, then a collector is dispatched.
3. Request appears in `/c/requests`; `/c/requests/:id/track` shows the collector's live location until arrival.

### Flow 6 — Restaurant subscribes
1. `/c/subscriptions` → compares Premium and Pro, or stays on pay-per-request (see tier table above).
2. Picks a plan → pays → subscription status shows on `/c/dashboard`.

### Flow 7 — Collector takes a request
1. `/d/requests`, default **map view**: sees requests by area; or switches to **list view** (posts feed).
2. Taps a pin/post → request details (items, quantities, location).
3. Accepts → it moves to `/d/my-jobs`; the requester (citizen or restaurant) sees acceptance and tracking.
4. Collects → confirms; citizen paid (cash/wallet) and points granted.

### Flow 8 — Company bulk collection
1. `/d/areas` shows zone shortcuts with aggregated quantities (district / street / block).
2. Company claims a whole zone → all its requests move to `/d/my-jobs`.

### Flow 9 — Tricycle rider (LATER)
1. Applies at `/apply-rider` → approved → pays the small subscription.
2. Receives ready requests + route + map; collects; requesters track him.

---

## 5. Decisions and open items

Closed (Ahmed): restaurant extras (all four); wallet commission 0.5%; signup by phone, email and Google; marketplace is peer-to-peer with in-person meeting, no in-app payment, small chat, optional phone number, meeting location; store cart stays and is separate from sell requests; points (100 = 5 EGP, 30 per request); tiers Premium 50 EGP and Pro 100 EGP plus pay-per-request; perk split between Premium (recurring schedule, invoices, basic tracking) and Pro (all of Premium plus priority, monthly waste report, branches).

Still open:
1. **Admin panel** placement and scope (SRS: users, requests, prices, reports + Excel).
2. **Company-only features** for collector accounts with the company flag.
3. **Marketplace moderation**: reporting and review of listings.
4. **Registration fields per role** (profile fields after signup).

---

*Drafted 26 Nov 2026 from Ahmed's WhatsApp brief of the same day and his three reference screenshots. Structure only; visual identity is defined separately.*
