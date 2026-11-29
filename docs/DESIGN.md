---
version: "alpha"
name: Mugawer
description: >-
  Visual identity for MUGAWER (مُجاور), the Smart Recycling Guide for Egyptian
  neighborhoods. Arabic RTL is the primary language and direction; English LTR
  is the secondary. This file has the final say on colors, typography and
  layout direction. It works alongside frontend-design (distinct visual
  direction) and design-rules (anti-default bias): those files govern how
  decisions are made, this file governs what the decisions are. When they
  disagree, this file wins on color, font and direction.
colors:
  primary: "#0F5B4A"          # Emerald — 60% of every screen
  secondary: "#F3EAD8"        # Cream — 30%
  accent: "#FFD60A"           # Canary — 10%, CTAs and highlights only
  white: "#FFFFFF"
  ink: "#12352C"              # Near-black green for text on cream/yellow
  on-primary: "#F3EAD8"       # Text on emerald
  on-accent: "#12352C"        # Text on canary: always dark, never white
  emerald-deep: "#0A4237"     # Darker emerald for footer, dark-mode surfaces
  emerald-tint: "#1B7360"     # Lighter emerald for hover/active on primary
  cream-warm: "#EDE0C8"       # Deeper cream for borders on cream surfaces
  light:
    background: "{colors.primary}"
    surface: "{colors.secondary}"
    card: "{colors.white}"
    text: "{colors.ink}"
    text-inverse: "{colors.on-primary}"
  dark:
    background: "{colors.emerald-deep}"
    surface: "#0E4A3D"
    card: "#14584A"
    text: "{colors.secondary}"
    text-inverse: "{colors.ink}"
typography:
  ar-display:
    fontFamily: IBM Plex Sans Arabic
    fontWeight: 700
    fontSize: 2.75rem
    lineHeight: 1.35
  ar-h1:
    fontFamily: IBM Plex Sans Arabic
    fontWeight: 700
    fontSize: 2rem
    lineHeight: 1.4
  ar-h2:
    fontFamily: IBM Plex Sans Arabic
    fontWeight: 600
    fontSize: 1.5rem
    lineHeight: 1.45
  ar-body:
    fontFamily: IBM Plex Sans Arabic
    fontWeight: 400
    fontSize: 1rem
    lineHeight: 1.75
  ar-small:
    fontFamily: IBM Plex Sans Arabic
    fontWeight: 400
    fontSize: 0.875rem
    lineHeight: 1.7
  en-display:
    fontFamily: IBM Plex Sans
    fontWeight: 700
    fontSize: 2.75rem
    lineHeight: 1.15
  en-h1:
    fontFamily: IBM Plex Sans
    fontWeight: 700
    fontSize: 2rem
    lineHeight: 1.2
  en-h2:
    fontFamily: IBM Plex Sans
    fontWeight: 600
    fontSize: 1.5rem
    lineHeight: 1.3
  en-body:
    fontFamily: IBM Plex Sans
    fontWeight: 400
    fontSize: 1rem
    lineHeight: 1.6
  en-small:
    fontFamily: IBM Plex Sans
    fontWeight: 400
    fontSize: 0.875rem
    lineHeight: 1.5
rounded:
  sm: 8px                     # inputs, chips, small badges
  md: 14px                    # buttons
  lg: 20px                    # cards
  capsule: 999px              # navbar, pills, role switcher
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 40px
  xxl: 64px
motion:
  levitate:
    duration: 3000ms
    timingFunction: ease-in-out
  reveal:
    duration: 400ms
    timingFunction: cubic-bezier(0.22, 1, 0.36, 1)
  tap:
    duration: 150ms
    timingFunction: ease-out
components:
  navbar-capsule:
    backgroundColor: "rgba(255, 255, 255, 0.72)"
    rounded: "{rounded.capsule}"
    padding: 12px
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    typography: "{typography.ar-body}"
    rounded: "{rounded.md}"
    padding: 14px
  button-primary-hover:
    backgroundColor: "#F0C400"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.md}"
    padding: 14px
  card:
    backgroundColor: "{colors.light.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: 24px
  sidebar:
    backgroundColor: "{colors.emerald-deep}"
    textColor: "{colors.on-primary}"
    width: 260px
  badge-points:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.capsule}"
---

## Overview

MUGAWER (مُجاور, "neighbor") is a smart recycling guide for Egyptian
neighborhoods: citizens sell recyclables and used items, restaurants and
shops dispose of oil and cartons, and collectors (rubabikia dealers and
recycling companies) pick everything up. The personality is warm, local
and practical: a trusted neighbor, not a faceless SaaS dashboard.

The identity is built on one commitment: a deep emerald neighborhood green,
softened by warm cream, with a single flash of canary yellow saved for
moments of action. Glassmorphism appears only where real layering exists
(the floating capsule navbar over the hero, overlays over maps). Motion is
weightless and calm, like things gently floating up for collection.

**Precedence.** This file has the final say on colors, fonts and text
direction. It is designed to work alongside two companion instruction
files: a frontend-design skill (push for a distinctive visual direction)
and an anti-default design-rules file (do not reach for generic AI
defaults). Those files shape *how* to decide; this file is *what* was
decided. If any of them suggest a different color, font, or direction,
follow this file. Everything the anti-default rules warn against is
settled here on purpose, per brand: emerald and cream are this brand's
approved identity, not a reflex default.

## Colors

The palette is approved and final. Ratio on every screen: roughly 60%
emerald, 30% cream, 10% canary.

- **Primary Emerald `#0F5B4A` (60%):** page backgrounds, headers, the
  sidebar, primary surfaces, the logo mark.
- **Secondary Cream `#F3EAD8` (30%):** section backgrounds, cards on
  emerald, breathing space.
- **Accent Canary `#FFD60A` (10%):** CTAs, badges, point balances,
  highlights. Use sparingly; if yellow appears everywhere, it means
  nothing.
- **White `#FFFFFF`:** cards and overlays on dark surfaces, text on
  emerald where cream is too warm.
- **Ink `#12352C`:** body text on cream, canary and white.

Contrast rules, no exceptions:

- Dark ink text on canary and cream. Never white text on canary.
- Cream or white text on emerald. Never ink text on emerald.
- Gradients and low-opacity shades of these three colors are allowed;
  white may join them. No other hues enter the UI.

Dark mode stays inside the palette: backgrounds shift to `emerald-deep`
and darker emerald surfaces, text becomes cream. It is a shade shift, not
a new palette.

Forbidden: the deprecated v1 palette (`#1B4332`, `#40916C`, `#74C69D`,
`#D8F3DC`) was replaced. Do not reintroduce it. Do not add indigo, purple,
or any outside accent.

## Typography

The site is bilingual. Arabic is the primary language; English is
secondary. Each language gets its own family from the same superfamily so
mixed screens feel like one voice:

- **Arabic: IBM Plex Sans Arabic** (fallback: Tajawal, then system Arabic).
- **Latin: IBM Plex Sans** (fallback: system sans).

Arabic rules:

- Never apply `letter-spacing` to Arabic text; it breaks letter joining.
- Arabic line-height is taller than Latin (1.4 headings, 1.75 body) to
  clear diacritics.
- Numerals in prices, points and quantities use Western Arabic digits
  (0-9) in both languages for consistency with Egyptian convention.
- Arabic copy is Egyptian dialect, conversational and plain.

Build a real type scale from the tokens above: display, h1, h2, body,
small. One family per language, weight and size carrying the hierarchy.

## Layout

Direction is a first-class design axis, not an afterthought.

- **Arabic (default):** `<html lang="ar" dir="rtl">`. The whole layout
  flows right to left.
- **English:** `<html lang="en" dir="ltr">`. The same layout mirrors
  completely; it is never a separate design.
- The AR/EN switcher flips `dir` and swaps every string. Nothing stays
  untranslated.

Hard rules:

- **Sidebar:** web-app sections (citizens, restaurants, collectors) place
  the sidebar on the **right in Arabic** and the **left in English**. The
  public website has a top navbar and footer, no sidebar.
- **Logical CSS properties only.** Use `margin-inline-start`,
  `padding-inline-end`, `inset-inline-start`, `text-align: start`, etc.
  Never physical `left`/`right` properties for layout, spacing or
  alignment, so mirroring is automatic.
- **Icon and arrow mirroring.** Directional icons (arrows, chevrons, back
  buttons, breadcrumbs, progress indicators) mirror with direction:
  "forward" points left in Arabic, right in English. Flip them with
  `transform: scaleX(-1)` under `[dir="rtl"]` or use direction-aware
  assets. Non-directional icons (phone, location pin, recycling symbol,
  clock, checkmarks) never flip.
- **Numbers, phone numbers and Latin brand names** stay LTR inside RTL
  text (`unicode-bidi: isolate` or `<bdi>` where mixing breaks order).
- RTL text aligns to the right; do not center Arabic body copy by
  default.

Structure follows the sitemap: one public website (floating capsule
navbar, hero carousel, footer) plus web-app sections behind login, each
with its sidebar. Content decides section count and shape; do not force
every section into three equal cards.

## Elevation & Depth

- Shadows are tinted emerald, never neutral grey:
  `0 8px 32px rgba(15, 91, 74, 0.18)` for cards on cream, deeper
  `rgba(10, 66, 55, 0.35)` under floating elements.
- Glassmorphism is reserved for surfaces that genuinely float over other
  content: the capsule navbar over the hero, modals, the map overlay.
  Recipe: translucent white or emerald at ~70% opacity, `backdrop-filter:
  blur(16px)`, a 1px border at 20% white. Do not frost flat cards that sit
  on a plain background.
- Commit to one edge treatment per surface: either a soft border OR a
  shadow, not both fighting.

## Shapes

- **Capsule (999px):** the floating navbar, pills, the role switcher,
  point badges. The capsule is the brand's signature shape.
- **20px:** content cards, listing cards in the exchange store.
- **14px:** buttons, banner images.
- **8px:** inputs, small chips, tags.
- Vary radius by element size and role; one radius everywhere reads as a
  template.

## Motion & Micro-interaction

The brand motion is "anti-gravity": subtle, slow vertical levitation
(`{motion.levitate}`, a few pixels up and down) on the hero visual and the
role cards, as if items are floating up for pickup.

- One orchestrated moment per screen: the hero levitation. Everything else
  is quiet.
- Reveals and state changes use `{motion.reveal}`; taps and hovers use
  `{motion.tap}`. No bounce or elastic easing.
- The hero carousel autoplays gently; transitions crossfade rather than
  slide aggressively.
- Respect `prefers-reduced-motion`: stop levitation, keep instant state
  changes.

## Voice & Content Strategy

- Arabic copy is Egyptian dialect, warm and direct: "بيع حاجاتك القديمة"
  not formal MSA.
- English copy is plain and conversational; sentence case everywhere, in
  both languages.
- Buttons say exactly what happens: "إنشاء طلب بيع", "تأكيد الطلب".
- Honesty labels: any demo data, demo prices or placeholder images are
  labeled as such on the page. No fabricated trust content (fake user
  counts, fake testimonials, fake logos).
- Numbers matter to this product (prices per kg, points, wallet balance):
  set them clearly in the accent or ink, never decorative.

## Components

**Capsule navbar (public site).** Floating, centered, glassmorphic:
logo mark, five nav links (الرئيسية، الأدوار، حاسبة الأسعار، السوق
والمكافآت، عن مُجاور), role switcher, AR/EN toggle, dark/light toggle,
login. It floats over the hero with emerald-tinted shadow.

**Buttons.** Primary is canary with ink text, the one loud element on the
screen. Secondary is a cream/white outline on emerald. Destructive stays
inside palette (deep emerald outline with an ink label; do not import a
red).

**Cards.** White on emerald sections, cream on white sections, 20px
radius, single emerald-tinted shadow. No decorative colored strip on the
inline-start border; that treatment is reserved for semantic alerts
(success/warning states on requests and orders).

**Sidebar (web apps).** Emerald-deep background, cream labels, the active
item gets a canary indicator on its inline-start edge. Right side in
Arabic, left in English, per the Layout rules.

**Marketplace listing card.** Photo, title, price in EGP, condition chip,
area with location pin. The exchange store is person-to-person (Dubizzle
style), so cards show seller area and contact, not checkout chrome.

**Points and wallet.** Point balances use the canary badge. Wallet amounts
are ink on white cards; the 0.5% payout commission is disclosed inline
before confirming.

**Toggles.** AR/EN and dark/light are small capsule switches in the
navbar; state is always visible, never a mystery icon.

## Logo

The mark is the letter M with a location pin, inside a circle of two recycling arrows. All three files are transparent PNGs of the same artwork, with the cream circle, emerald and canary kept. Inside the M and around the arrows and pin there is no white, so whatever sits behind the logo shows through.

Files: `mugawer-logo.png` (1024), `mugawer-logo-512.png` (512), `mugawer-logo-192.png` (192). Always use the file that matches the use; never scale a small file up.

**1024 (`mugawer-logo.png`), full logo.** Large, high-resolution placements: hero or about-page brand block, the loading and splash screen, the social share image (Open Graph, on a cream or ink canvas), login and register page header on desktop, print or slide use. Minimum display size 240px. Do not use below that; use 512 instead.

**512 (`mugawer-logo-512.png`), standard logo.** The everyday logo: capsule navbar (display 40 to 48px, keeps sharp on 2x and 3x screens), footer brand block (display 56 to 72px), login and register card header on mobile, empty states, email headers, the PWA install icon at 512. Minimum display size 32px.

**192 (`mugawer-logo-192.png`), small icon.** Favicon source (export 16, 32, 48 from it, or use as `<link rel="icon">`), apple-touch-icon and PWA icon at 192, browser tab, small chips next to the wordmark inside the sidebar of the web apps (display 28 to 36px), notification and avatar-size marks. Minimum display size 16px. At 16 to 24px the circle shape is what reads, so show it alone with no text next to it.

**Clear space.** Keep an empty margin on every side equal to one quarter of the logo width (the width of the pin). No text, icon or edge of a card inside it. In the capsule navbar the logo sits inside the capsule padding, which already satisfies this.

**Backgrounds.**
- Works directly on: white, cream `#F3EAD8` (the circle fill disappears into cream, so keep a thin emerald ring visible; it does), light sections, glass navbar over light content, canary only if the logo stays at 48px or more.
- Emerald `#0F5B4A`, emerald-deep `#0A4237` and ink `#12352C` (footer, dark mode, hero over emerald): the logo's green is the same family as these surfaces, so the M and the arrows lose contrast with the page. Place the logo on a cream capsule or rounded tile (cream `#F3EAD8`, radius 14 to 20px, 8px padding) when it sits on these backgrounds. Do not put it bare on emerald.
- Over photos or illustrations: always on a cream or white tile, never bare.

**Never.** Never recolor, tint, invert, add a stroke, add a drop shadow, outline or glow, apply opacity below 100%, rotate, crop, or put text over it. Never stretch or squash it: keep a 1:1 ratio and use `object-fit: contain` with equal width and height. Never rebuild the mark in CSS or SVG; always use the provided PNGs. Do not add an Arabic name inside the mark. The wordmark "MUGAWER" with "SMART RECYCLING GUIDE" is set as live text beside it, in the brand font, when a wordmark is needed. Give the image `alt="مُجاور"` in Arabic pages and `alt="Mugawer"` in English pages, and `alt=""` when the name already appears as adjacent text.

## Do's and Don'ts

**Do**

- Do treat this file as the final authority on colors, fonts and
  direction, overriding any generic instruction.
- Do default to Arabic RTL and mirror completely for English.
- Do use logical CSS properties everywhere so mirroring is free.
- Do mirror arrows, chevrons, back buttons and progress indicators; keep
  non-directional icons unmirrored.
- Do keep the 60/30/10 balance; cream sections should feel like breathing
  room between emerald ones.
- Do use glassmorphism only where content genuinely layers underneath.
- Do label demo data honestly.
- Do keep illustrations in the flat vector style: brand palette only, leaf
  motifs, Egyptian context (Cairo map, Nile, pyramids, neighborhood
  streets, sorting at home), 16:9 for hero slides, no text baked into
  images.

**Don't**

- Don't reintroduce the deprecated v1 greens (`#1B4332`, `#40916C`,
  `#74C69D`, `#D8F3DC`) or any color outside the approved palette.
- Don't put white text on canary, or ink text on emerald.
- Don't use physical `left`/`right` CSS properties for layout; they break
  the mirror.
- Don't flip non-directional icons or Latin numerals with direction.
- Don't apply letter-spacing to Arabic, or set Arabic in a Latin-only
  font.
- Don't apply one border radius to every element, or fade-up-on-scroll to
  every section.
- Don't invent testimonials, user counts or partner logos.
- Don't center Arabic body copy by default.
- Don't mix MSA formality into the Egyptian dialect voice.

## Collectors app (organisations)

The third section of Mugawer (`/d/*`) serves **collection organisations** (recycling companies and collection shops) that dispatch their own drivers and vehicles. It stays strictly inside the Mugawer palette (`#0F5B4A` Emerald, `#F3EAD8` / `#FBF6EA` Cream, `#FFD60A` Canary, `#12352C` Ink, `#0A4237` Deep Emerald) and the sitewide Arabic typography roles (`IBM Plex Sans Arabic`, `El Messiri`, `Lalezar`, `Aref Ruqaa`), while taking a **distinct street-utility visual direction** compared to the light, warm Restaurants & Shops workspace:

- **Emerald-forward dispatch framing:** Top utility bar, map header strip, hero wallet banner, and the 5-item bottom navigation bar are solid `#0F5B4A` (deepening to `#0A4237` for map/dispatch chrome and high-contrast numeric HUD chips).
- **Map-first opening:** The home dashboard opens directly onto an interactive Cairo/Egypt Areas Map (~50vh) with solid, high-contrast district cluster badges showing open request counts, material tags, total weight, and priority indicators—followed by compact equal-height dispatch KPI cards.
- **Solid, crisp utility surfaces:** Cards use solid `#FBF6EA` on `#F3EAD8` canvas (or solid `#0D4D3F` on `#08382E` in dark mode) with `1px solid rgba(15, 91, 74, 0.22)` borders and subtle emerald-tinted shadow (`0 6px 18px rgba(15, 91, 74, 0.08)`). No frosted translucent cards (`alpha < 1`).
- **One canary CTA per screen:** `#FFD60A` with `#12352C` ink text is reserved for the single decisive action on each view (e.g., *Accept request*, *Pull area*, *Start round*, *Confirm weight & complete*) and the expanded active bottom-bar pill.
- **Touch-ready utility controls:** Primary dispatch buttons, area chips, and driver selectors use `48px`+ touch targets and clear tabular numerals (`tabular-nums num-ltr`).
- **Subtle flat drawings:** Brand-tinted SVG material drawings (oil drum, cardboard stack, scrap metal gear, plastic bottle) sit only in outer margins at `<= 16%` opacity, never underneath readable text.
- **Role boundary in UI copy:** All wording refers strictly to collection organisations (`شركة جمع` / `محل خامات`) and their field drivers (`السائقين / طاقم الجمع`), never individual "captains".

