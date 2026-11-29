# Mugawer (مُجاور) — Project Overview

> Context file for building the Mugawer app with AI (Google AI Studio).
> Read this first, then 02-brand-and-design.md, 03-roles-workflows-data.md,
> 04-requirements-and-capstone.md, 05-interview-insights.md.

## One-liner
Mugawer is an Egyptian circular-economy platform that lets households and
businesses sell recyclable waste (used cooking oil, cardboard, plastics,
e-waste) from their doorstep at transparent live prices, and connects
collectors ("Robabekia") and recycling factories through smart geographic
clustering.

Arabic pitch: من الزيوت المستعملة إلى الأجهزة القديمة.. حوّل مخلفاتك لكاش أو مكافآت من باب بيتك

## Mission
Connect Egyptian households, restaurants/shops, junk collectors and
recycling factories to gather high-value recyclable waste via smart
geographical neighborhood clustering, eliminating empty routes and saving
fuel and emissions.

## The problem (from street interviews, see 05)
- People throw away cardboard, plastic and used oil, or sell them to
  Robabekia for trivial amounts. Used oil is mostly dumped.
- Prices are opaque: nobody knows the real rate per kg before the collector
  arrives, and weights are disputed.
- Collectors waste fuel and time on scattered, half-empty routes.
- Existing apps (Bekia, Green Pan, Purity, Tadweer) have price ambiguity,
  weight confusion, collector delays and no real choice of rewards.

## Product pillars
1. **Transparent live price index** — real-time EGP prices per kg/gram for
   each material, visible before any pickup.
2. **Gram-level weighing, zero minimum** — sell by gram or kilo; neighborhood
   "Mugawer Hubs" remove minimum-quantity barriers.
3. **Smart geographic clustering** — pickups grouped by neighborhood square
   so collectors get ready, full shipments on efficient routes.
4. **Marketplace + custom reward store** — trade used items or redeem
   recycling earnings for real products the user chooses, or withdraw via
   Cash / Vodafone Cash / InstaPay.
5. **Privacy and control** — full profile/address management and one-click
   permanent account and data deletion.

## Actors (the four parties + admin)
- **المواطنون — Households:** sell recyclables by gram or kilo from home,
  receive cash or instant rewards.
- **المطاعم والمحلات — Restaurants & shops:** regular supply contracts and
  safe, certified disposal of cooking oil and waste, with environmental reports.
- **تجار الروبابيكيا والجامعين — Collectors:** smart geographic clustering of
  residential blocks saves fuel and time and guarantees ready shipments.
- **شركات إعادة التدوير — Recycling factories:** direct, stable supply of
  sorted, guaranteed raw-material shipments with no middlemen.
- **Admin:** platform operations, dashboards, indicators from real data.

## Business model
- **Zero commission** on users and small collectors.
- Revenue from monthly SaaS subscriptions for commercial
  businesses/factories and targeted local ads.

## Capstone framing
- Capstone theme: the digital impact on underserved markets.
- Candidate underserved groups (OPEN, awaiting final decision): informal
  waste collectors and/or low-income households in underserved areas.
- A real partner user (NGO or small business) is required (OPEN).
- Scope order decided: build the **web version first**, then a mobile version.

## Current state
- A front-end demo (v1) of the marketing site exists and was approved:
  floating capsule navbar, hero carousel, live price ticker + calculator,
  4 role cards, marketplace + rewards store, dashboard preview, about/legal.
- v1 is a demo only: no real accounts, backend, database or payments.
- The capstone build adds the real system: multi-role auth, 4 workflows,
  CRUD, search/filter, Excel export, admin dashboard, backend, DB, APIs.

## Demo price index (used in v1, EGP/kg)
- Used cooking oil: 45
- Cardboard: 8
- Plastic: 12
- E-waste: 60
