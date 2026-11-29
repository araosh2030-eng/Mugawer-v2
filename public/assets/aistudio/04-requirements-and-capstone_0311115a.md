# Mugawer — Requirements & Capstone Checklist

## Functional requirements (from the SRS + product brief)
### Pricing & selling
- Live transparent price index per material in EGP (per kg and per gram).
- Smart calculator: select material, enter exact weight in grams or
  kilograms, optionally upload a condition photo, see exact payout in EGP
  or reward points instantly.
- Zero minimum quantity (neighborhood Mugawer Hubs).

### Pickups & clustering
- Pickup requests with address (map pin) and time window.
- Smart geographic clustering of requests into neighborhood routes.
- Collector route view with ready, grouped shipments.

### Marketplace & rewards
- Used-items marketplace with categories: home appliances, tools &
  equipment, electronics (e-waste).
- Condition badges (بحالة جيدة / مستعمل - خردة), transparent EGP price or
  points, detail modal with order/redeem.
- Custom rewards store: real household and eco-friendly products the user
  freely chooses.
- Withdrawals: Cash, Vodafone Cash, InstaPay.

### Accounts & privacy
- Auth via phone, email, Google; hashed passwords.
- Profile: photo, name, phone; multiple saved addresses on a map.
- Transaction history with digital environmental impact receipts
  (CO2 saved, fuel saved, trees equivalent).
- One-click permanent account + data deletion.

### Business & factory
- Recurring supply contracts, certified disposal, environmental reports.
- Monthly SaaS subscription plans; targeted local ads inventory.

### Admin
- Dashboard with indicators computed from real data.
- Manage users, materials, prices, rewards catalog.
- Search, filter and Excel export on data tables.

## Competitive analysis (from the SRS)
| Competitor | Weakness found | Mugawer's answer |
|---|---|---|
| Bekia (بيكيا) | Price ambiguity, minimum quantities | Live index, gram-level selling, zero minimum |
| Green Pan (جرين بان) | Unclear weights and final amounts | Exact weight input, instant exact payout |
| Purity (بيوريتي) | Collector delays, scattered routes | Smart geographic clustering |
| Tadweer (تدوير) | No real reward choice, weak privacy | Custom rewards store, account deletion |

## Non-functional requirements
- Arabic RTL by default with full EN toggle; Egyptian Arabic copy.
- Brand palette 60/30/10 (see 02-brand-and-design.md).
- Responsive (mobile-first), fast, accessible contrast per palette rules.
- Privacy: GDPR-style data deletion; no sale of user data.
- Stack direction: React front end (web first, mobile app later), real
  backend + relational database + documented REST APIs.

## Capstone deliverables checklist (G2 Software Development)
| # | Deliverable | Status |
|---|---|---|
| 1 | PRD (roles, workflows, user stories) | Drafted in 03-roles-workflows-data.md — to finalize |
| 2 | Product roadmap | Not started |
| 3 | UML diagrams | Not started |
| 4 | ERD | Entity draft in 03 — to draw |
| 5 | System architecture diagram | Not started |
| 6 | Traceability matrix | Not started |
| 7 | Documented APIs | Not started |
| 8 | Web interfaces (HTML/CSS/JS) | v1 demo done; capstone build in AI Studio |
| 9 | Database | Entity draft in 03 — to implement |
| 10 | Admin dashboard with real-data indicators | Not started |
| 11 | Code on git | Not started |
| 12 | Usability report + test cases | Not started |
| 13 | Real user / partner organization (e.g. NGO) | OPEN — not yet named |
| 14 | Underserved-group definition + SDG/impact indicators | OPEN — candidates: informal collectors, low-income households |

## Open decisions (confirm before the first AI Studio prompt)
1. Underserved group focus: informal collectors, low-income households, or both.
2. The real partner organization.
3. Final role set for v1 of the capstone build (citizen, collector,
   business, admin proposed).
4. Deadline and team split.
