# Mugawer — Roles, Workflows & Data Model (draft)

Capstone rule: at least 3 roles with permissions, and at least 4 workflows,
each with exactly 4 states and 2 participating roles. The set below is a
draft to confirm with the team before building.

## Roles & permissions
| Role | Arabic | Key permissions |
|---|---|---|
| Citizen (household) | مواطن | Create pickup requests, weigh by gram/kg, view live prices, sell, redeem rewards, withdraw, manage addresses, delete account |
| Business (restaurant/shop) | مطعم/محل | Everything a citizen can do, plus supply contracts, scheduled recurring pickups, environmental reports, subscription management |
| Collector (Robabekia) | جامع | View clustered pickup routes, accept/confirm pickups, confirm weights, mark collection, receive shipments manifest |
| Factory | شركة إعادة تدوير | Post material demand, view incoming sorted shipments, confirm receipt, manage subscription |
| Admin | أدمن | Manage users/materials/prices/rewards catalog, dashboards and indicators from real data, export Excel, moderate marketplace |

## Workflow 1 — Pickup request (Citizen + Collector)
1. **مطلوب / Requested** — citizen creates a pickup (materials, estimated
   weight in g/kg, address, preferred time).
2. **مؤكد / Confirmed** — collector accepts within a clustered route;
   schedule is fixed.
3. **تم التجميع / Collected** — collector confirms actual weight on site;
   payout amount is computed from the live index.
4. **مكتمل / Completed** — payout issued (cash / Vodafone Cash / InstaPay /
   points) and an environmental impact receipt is generated.

## Workflow 2 — B2B supply contract (Business + Factory)
1. **مطلوب / Requested** — business requests a recurring supply/disposal
   contract (material, volume, frequency).
2. **مقبول / Accepted** — factory accepts terms; subscription starts.
3. **نشط / Active** — scheduled pickups run and each fulfillment is logged.
4. **مكتمل / Completed** — contract closed with a final environmental report.

## Workflow 3 — Marketplace order (Seller + Buyer)
1. **معلن / Listed** — a used item is listed with condition badge
   (بحالة جيدة / مستعمل - خردة) and price.
2. **مطلوب / Ordered** — buyer places an order.
3. **قيد التسليم / In delivery** — handoff/delivery arranged.
4. **مكتمل / Completed** — delivery confirmed, payment settled.

## Workflow 4 — Reward redemption (Citizen + Admin)
1. **مكتسب / Earned** — points credited from completed pickups.
2. **مطلوب / Requested** — citizen requests a product from the rewards
   store (or a cash withdrawal).
3. **معتمد / Approved** — admin approves and prepares the reward.
4. **مستبدل / Redeemed** — reward delivered / withdrawal paid, points
   deducted.

## Data model (entities for the ERD)
- **users** (id, role, name, phone, email, password_hash, avatar,
  created_at, deleted_at)
- **addresses** (id, user_id, label, street, district, city, map_lat,
  map_lng)
- **materials** (id, name_ar, name_en, unit, category: oil/cardboard/
  plastic/e-waste/...)
- **price_index** (id, material_id, price_egp_per_kg, updated_at, source)
- **pickup_requests** (id, citizen_id, collector_id, address_id, status,
  scheduled_at, cluster_id)
- **pickup_items** (id, pickup_id, material_id, est_weight_g,
  actual_weight_g, unit_price_egp, photo_url)
- **contracts** (id, business_id, factory_id, material_id, volume_kg,
  frequency, status, started_at, ended_at)
- **marketplace_items** (id, seller_id, title, description, condition,
  price_egp, category, photo_url, status)
- **orders** (id, item_id, buyer_id, status, created_at, delivered_at)
- **wallets** (id, user_id, balance_egp, points)
- **transactions** (id, user_id, type: payout/withdrawal/redemption/
  subscription, amount_egp, points, method: cash/vodafone_cash/instapay,
  created_at)
- **rewards_catalog** (id, title, points_cost, stock, category, photo_url)
- **redemptions** (id, user_id, reward_id, status, created_at, delivered_at)
- **impact_receipts** (id, pickup_id, co2_saved_kg, fuel_saved_l,
  trees_equiv, issued_at)
- **subscriptions** (id, business_or_factory_id, plan, monthly_fee_egp,
  status, renews_at)

## Auth & security
- Login with hashed passwords (never plain text); phone, email and Google
  sign-in.
- Role-based access control on every route and API.
- One-click permanent account + data deletion (privacy requirement).
