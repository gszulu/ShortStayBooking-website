# ShortStay.com booking engine — master build prompt

Source: *Scope of Work slide for Neda Labs* (88 slides, Masaki Comfort × Neda Labs, Dec 2026).
Owner: ValenSaga Investment Limited (GoValens), Masaki, Dar es Salaam.
Use this file in two ways: paste **Part A** once as the system / project prompt for any AI coding tool or dev team, then run the **Part B** step prompts in order. **Part C** is the acceptance checklist. A working reference build (vanilla JS, no backend) sits next to this file in `/app` and the engine rules are implemented and unit-tested in `/app/js/engine.js`.

---

## Part A — Master prompt (paste once)

You are building **ShortStay.com** (UI brand *Malazi Bookings*), a Tanzania-first online travel agency (OTA) with its own booking engine and an **nTZS** stablecoin payment gateway run by **Neda Labs** (nTZS on Base, 1 nTZS = 1 TZS). It replaces dependence on Booking.com / Airbnb for Tanzanian hosts. Pilot: 90 days with GoValens inventory (Masaki Comfort I–V, Mikocheni Comfort, Tegeta Comfort).

### A1. Business rules that must never be broken
1. **Commission is single-digit**: default **8%** of the guest price, set only by a super admin in *Platform config*. (The current admin preview shows 12% — replace it.) The host sees `guest price − commission = earnings` live as they type.
2. **Instant payouts**: on a paid booking, guest funds go into nTZS escrow; host share is released to the host (nTZS wallet, or Selcom to bank / mobile money) on check-in. Admin can force a release (*Release Funds — manual override*).
3. **Prices**: store and charge in TZS (integer shillings). Display rule everywhere: **USD per night big, "~ TZS" estimate underneath in Shilling Green**, or TZS-first when the user's currency preference is TZS. FX rate is an admin setting (default 2,700 TZS / USD).
4. **A booking can only be created if availability exists for every night under a valid, open rate plan** and the listing status is *Open / Bookable*. Dates are held for **14 minutes** during payment, shown as a visible countdown.
5. **Only verified stays can review**; reviews are linked to a booking ID.
6. **Two identifiers per listing**: unique property name (host-set, uniqueness checked ignoring case and spaces, rename = admin-approved request) and an immutable property number issued on approval, format `MZ-{CITY3}-{000123}`, units `MZ-DAR-000123-U01`. Numbers are never edited or reused.
7. **Listing status**: Open / Bookable · Snoozed (with reopening date) · Closed. Guests only ever see bookable listings.
8. Host contact details are never shown before a booking; descriptions and host profile may not contain phone numbers or emails (validate and block).
9. Every admin action is written to an append-only audit log.

### A2. Stack
- **Next.js 15 (App Router) + TypeScript**, deployed on Netlify or Vercel. Mobile-first; most guests arrive from a WhatsApp link.
- **Firebase**: Auth (email, phone OTP for +255, Google), Firestore, Storage, Cloud Functions. Roles via **custom claims** (`role: guest|host|admin`, `adminRole: super|operations|finance|trust|support|content`). Admin lives on a **separate domain with 2FA**, never linked from the public site.
- **Payments**: Neda Labs nTZS gateway (mobile money push — M-Pesa, Airtel Money, Mixx by Yas, HaloPesa — and card on-ramp → nTZS → escrow → StayToken). DPO for card collections where nTZS card on-ramp is unavailable. **Selcom** for host payouts to bank / mobile money.
- **Maps**: Google Maps JavaScript API + Places API (New) autocomplete restricted to `TZ`; draggable pin; store address parts + lat/lng (5-decimal display). Set budget alerts (map loads 10k free/month then $7/1,000; autocomplete 10k free then $2.83/1,000).
- Optional channel manager: Yanolja (eZee Absolute) for hosts already on Booking.com — one connectivity provider per property.
- Notifications: email + SMS + WhatsApp (booking confirmation, StayPass, review invite).
- i18n: **Swahili and English** (Swahili first on the language list), currency USD / TZS.

### A3. Design system (one library for all three modules)
| Token | Value | Use |
|---|---|---|
| Malazi Red | `#D90429` | Primary actions only. One red button per screen. Never body text or big backgrounds |
| Red Tint | `#FDE8EB` | Secondary buttons, selected states, "20% off" badges |
| Ink | `#0F172A` | Headings, body, prices |
| Night | `#020618` | Footer, dark badges |
| Shilling Green | `#15803D` | **~TZS amounts and success only** (never discount prices) |
| Star Amber | `#F59E0B` | Ratings only |
| Surface | `#FAFAFA` | Page background |
| Mist | `#F1F5F9` | Chips, inputs, dividers |

Type: **Outfit** (headings, prices) + **Inter** (everything else). Five sizes only: Display 48/56 700 · Heading 32/40 700 · Subheading 22/28 600 · Body 16/24 400 · Label 12/16 700 caps. Radius: pill 999, card 24, input 12. Spacing 4-pt: 4, 8, 12, 16, 24, 32, 48, 64. Icons: Lucide. Photos 4:3.
Breakpoints: <640 one column, bottom tab nav, booking as bottom bar, filters in a full-screen "Refine search" sheet · 640–1024 two-up grid, map as toggle · ≥1024 12-col grid, max width 1280, gutter 24, sticky booking card, map side panel.
Core components: Button (pill; primary/secondary/ghost), Category chip (icon + label, horizontal scroll on mobile), Badge (on photos, trust), Listing card (photo 4:3 + type badge, title, rating, location, blurb, USD + ~TZS), Form field (caps label, date picker, guest stepper, +255 phone), Booking card (dates, guests, breakdown, payment, reassurance), Stepper / progress bar, Radio card, Toggle, Empty state, Toast, Sheet.

### A4. Sitemap — four zones, one sign-in
- **Public** `/`, `/search`, `/stays/:slug`, `/destinations`, `/list-your-property`, `/help`.
- **Guest** `/checkout`, `/account/trips`, `/account/trips/:ref` (booking + receipt + StayPass), `/account/messages`, `/account/wishlist`, `/account/profile`.
- **Host** `/host` (Today), `/host/onboarding`, `/host/reservations`, `/host/calendar`, `/host/listings`, `/host/inbox`, `/host/reviews`, `/host/payouts`, `/host/insights`. A host is a guest account with a host profile switched on.
- **Admin** (separate domain, 2FA): listing moderation, users + KYC, bookings + disputes, payments + reconciliation, reviews + content, homepage + deals, support desk, analytics, settings, audit log. "View as host / guest" inspect modes.

### A5. Data model (twelve records)
`User` (role, contact, language, currency) · `HostProfile` (individual|business, KYC status, BRELA no., TIN, owners ≥25%, payout account) · `Property` (name, number, type, address, lat/lng, facilities, rules, policies, descriptions, status, quality rating) · `RoomType` (unit no., beds per room, sleeps, adults/children/infants max, size m², bathrooms, amenities, photos, count) · `RatePlan` (type standard|non-refundable|weekly, discount %, meals, cancellation days, pay now|later, occupancy discount, child pricing) · `Availability` (per room type per night: price, rooms left, closed, minStay) · `Booking` (ref, guest, stay, rooms, price breakdown, status pending|confirmed|cancelled|no_show|completed, hold expiry) · `Payment` (provider nTZS|DPO, reference, amount, currency, status, escrow tx) · `Payout` (Selcom/nTZS ref, host, period, gross, commission, net, status) · `Review` (bookingId, category scores, comment liked/disliked, host reply) · `MessageThread` (bookingId, guest, host, platform, messages, request cards) · `Promotion` (type early-booker|last-minute|weekend|launch, discount, dates, eligible plans).

### A6. Pricing formula (implement once, server-side, reuse everywhere)
```
nightly = base price for the night (availability override else rate plan base)
nightly × (1 − occupancyDiscount)            if adults < max occupancy and group pricing on
nightly × (1 − ratePlanDiscount)             non-refundable (default 10%) / weekly (default 15%, ≥7 nights)
nightly × (1 − passDiscount)                 pass type: Night 0, Week −10% (7+), Month −20% (28+)
nightly × (1 − promoDiscount)                launch deal 20% for first 3 bookings or 90 days, whichever first
nightly × (1 − memberDiscount)               signed-in guests: member price (default 10%)
children: infants 0–2 free; bands by age → free | % of adult | fixed
subtotal = Σ nights; VAT + service included (all-in pricing)
city tax = US$1.5 / person / night, shown separately, not included
commission = round(subtotal × commissionRate); hostNet = subtotal − commission
```
Discounts must be genuine (consumer protection): show struck-through old price in ink-muted, new price in ink-strong with a Red-Tint "20% off" badge.

### A7. Cancellation and holds
Free-cancellation window chosen by host: 1 / 5 / 14 / 30 days before arrival (recommend 5). Inside window: 50% charged, no-show 100%. Non-refundable: 100% always. **Accidental-booking protection**: any cancellation within 24 h of booking is free. Hold = 14 min; on expiry release inventory and show "dates released — try again".

---

## Part B — Step prompts (run in order; each ends with a working, tested increment)

**Step 1 — Repo, tokens, components.** "Scaffold a Next.js 15 TypeScript app with Firebase. Create `tokens.css` with every value in A3, load Outfit + Inter from Google Fonts, and build the core components in A3 as typed React components with Storybook stories for default, hover, focus, disabled, error and loading. Mobile-first. No other colours allowed — add a lint rule that flags raw hex values outside `tokens.css`."

**Step 2 — Data model and security rules.** "Create Firestore collections and TypeScript types for the twelve records in A5. Write security rules: guests read only bookable properties and their own bookings; hosts read/write only their properties, availability, reservations and payouts; admins by `adminRole` per the role table (Part C6). Add the property-number generator as a Cloud Function triggered on listing approval (`MZ-DAR-000123`, units `-U01`), using a transaction counter per city. Name uniqueness: normalise `lower(name).replace(/\s+/g,'')` and store in a `propertyNames` index doc."

**Step 3 — Booking engine core.** "Implement `quote()`, `checkAvailability()`, `createHold()`, `confirmBooking()`, `cancelBooking()` and `computePayout()` as pure functions plus Cloud Functions wrappers, following A6 and A7 exactly. Holds and bookings decrement `roomsLeft` inside a Firestore transaction per night; a scheduled function releases expired holds every minute. Write unit tests for: occupancy discount ($45 → $40.50 single guest), non-refundable 10% ($45 → $40.50), weekly 15%, pass types (220,000 × 3 = 660,000 TZS), launch deal ($45 → $36), commission 8%, child bands (0–2 free, 3–10 30%, 11–17 50%), cancellation inside/outside window and the 24-hour rule, double-booking under concurrency, hold expiry."

**Step 4 — Homepage (slide 5).** "Build `/` in this order: header (logo · Stays · List your property · USD/TZS · Swahili/English · Sign in); hero 'Karibu, find your next stay' with Destination, Check-in — Check-out, '2 adults · 1 room' stepper and red Search, plus toggles 'Entire home or apartment' and 'I'm travelling for work'; Offers (seasonal deals, admin-managed); Browse by property type; Explore Tanzania (Dar es Salaam, Zanzibar, Arusha, Moshi with **live** property counts); Trip planner by vibe (Beach, Safari, City, Culture → pre-filtered search); Unique stays; Deals for the weekend (was/now price); Homes guests love; 'Sign in, save money' rewards banner; long footer (help, legal, Swahili/English)."

**Step 5 — Search results (slide 78).** "Build `/search` with the same search bar (edit search), filters on the left (budget per night with ~TZS, popular filters, property type, review score, facilities, free cancellation, breakfast) moving into a 'Refine search' sheet on phones; sort with 'Recommended' explained in a tooltip and paid boosts labelled 'Ad'; result cards with photo, name, location + distance from centre, ★ score, perks, USD/night + ~TZS and total for the stay; 'Show on map' switching to a map with price pins. Empty state with 'clear filters'."

**Step 6 — Property page (slides 44–54, 79).** "Build `/stays/:slug` in guest reading order: 1 Header (name, property number, type, address, map pin, quality rating 1–5, review score, status, Save, Share) · 2 Photo grid 1 + 4, last tile '+ all photos', gallery tagged by space · tab bar Overview · Rooms & prices · Facilities · House rules · Reviews · 3 Descriptions (property, neighbourhood, host; max 2,000 chars each) and property facts · 4 Units table = the engine: each row is room type × rate plan with sleeps, beds, size, price, cancellation, meals, quantity select, live availability, and 'I'll reserve' · 5 Facilities answered Yes only, by category · 6 Price and booking with city tax shown separately · 7 House rules (check-in/out, children, payment, pets, parties, smoking) · 8 Trust (quality rating, reviews by category, highlights, certifications). Sticky booking card on desktop / bottom bar on mobile with 'You won't be charged yet' beside Reserve. Hosts get 'Preview as guest' with an edit control per block."

**Step 7 — Checkout + nTZS (slides 60–71, 80).** "Build the 3-step checkout with the booking summary always visible: Step 1 Your selection (stay, dates, guests, room + rate, pass type Night / Week −10% / Month −20%, full breakdown, cancellation terms) → Step 2 Your details (name, email, +255 phone, country, who it's for, sign in optional with member price shown, arrival time, bed preference, requests, add-ons: airport taxi, car rental) → Step 3 Pay (nTZS via M-Pesa / Airtel Money / Mixx / HaloPesa or card; total in TZS and USD; one 'Complete booking' button). Then the Approve payment screen: 'Check your phone — we sent an M-Pesa prompt to +255… Enter your PIN to pay 660,000 TZS', live steps Payment requested → Waiting for approval → Converting to nTZS, into escrow → Issuing your StayToken pass, a 14-minute countdown, 'I've approved it', 'Resend prompt or change method'. Design every failure: timed out, prompt declined, dates taken meanwhile, each with retry. Then Booked: 'You're booked, {name}', StayToken Night Pass with QR, check-in/out times, paid via, funds in escrow until check-in, free cancellation until…, booking ref `BK-XXXX-A3`, Transfer pass, Cancel booking, Add to calendar, Message the host; pass sent by WhatsApp + SMS + email."

**Step 8 — Guest account (slide 81).** "Build My trips (upcoming / past / cancelled, change dates, cancel with the policy preview), Saved lists (heart, share), Messages (one thread per booking), Reviews (prompt after checkout, category scores, liked/disliked), Rewards (member prices after N stays — name TBD), Payment methods (held by provider, never by us), Profile & security, Preferences (USD/TZS, English/Swahili)."

**Step 9 — Host onboarding (slides 6–42).** "Build `/host/onboarding` as a resumable wizard with a progress bar (Basic information → Property setup → Photos → Pricing and calendar → Legal information → Review and complete), auto-save per field. Screens in order: property category (Apartment ★Quick start / Homes / Hotel, B&Bs and more / Alternative places) → one or multiple apartments → confirm 'You're listing: one apartment where guests can book the entire place' → address with Places autocomplete (TZ only) + draggable pin + street, apt/floor, city, postcode validation (reject '0255' as a postcode, warn when address looks like a name) → sleeping arrangements (bedrooms + beds, living room, other spaces, max guests, exclude infants tick) → bathrooms, children allowed, cots, size m² → 17 amenities in 4 groups → breakfast yes/no, parking free/paid/no → languages (Swahili first) → house rules (check-in from/until, check-out from/until, smoking, parties, pets yes/on request/no) → property name (uniqueness check, no address) → host profile topics → photos (min 5 to continue, 10 to go live; drag-drop, JPG/PNG ≤47 MB, compress, set cover, reorder, tag by room, alt text, per-tile error + retry) → booking mode (instant recommended / request) → price per night with market range (low/median/high for the area, USD + ~TZS) and live earnings (guest price − 8% = earnings) → launch deal 20% (opt-out) with strikethrough preview → cancellation window 1/5/14/30 + 24h protection → group-size pricing → child pricing → non-refundable plan (10%) → weekly rate (15%) → availability (first date, 30+ night stays, max 45/60/75/90) → payouts (nTZS wallet, or Selcom bank / mobile money) → partner verification: individual (name, DOB, NIDA/passport, address, phone) or business (legal name, BRELA no., TIN, address, trading-as, owners ≥25% with DOB, 'add another') → review and submit to admin moderation. States for each: default, selected, error, loading."

**Step 10 — Host extranet (slides 43, 57, 58, 72, 73, 82, 83).** "Build the host panel with sections Today · Reservations · Calendar & rates · Listings · Inbox · Reviews · Payouts · Insights, property switcher in the top bar for multi-property managers. Today: arrivals, departures, unread, payout due, calendar strip, next-7-days list, to-do (e.g. add exterior photo). Reservations: rows with property ID/name/address, guest, guests, check-in/out, total, paid via, commission, status (OK/cancelled/no-show), reservation no., booked-on; filters by booking/check-in/check-out date; print/download; 10/30/50 per page. Calendar & rates: room types × dates grid, edit price and rooms to sell inline, close dates, min stay, bulk multi-select. Inbox: guest↔host threads tied to a booking with booking side-panel, request cards (early check-in, free cancellation) with Approve/Decline, saved replies, safety banner, platform notices. Reviews: average /10, count, trend, reply rate, filters, category scores, reply publicly, report, flag <8, recurring issues. Payouts: per-property table (payments status, payout method, timing, account), statements, commission invoices, Selcom/nTZS history. Insights: occupancy, ADR, views, conversion vs area."

**Step 11 — Admin console (slides 55, 56, 84, 85).** "Build the admin console: queues for Host KYC (Approve — Grant claim / Reject), Listing moderation (Approve & Publish / Deny, issues property number on approve), Payouts (auto on booking; Release Funds manual override), Damage claims (Approve — Settle hold / Dismiss), Bookings & disputes, Reviews moderation, Homepage & deals editor, Support desk, Analytics (bookings, GMV, take rate, top areas), Settings (commission %, FX rate, city tax, policy templates), Audit log. 'View as host / guest' inspect modes. Enforce the role table in C6 on every screen and API call."

**Step 12 — Notifications, i18n, QA, launch.** "Wire email/SMS/WhatsApp templates (confirmation, StayPass, pre-arrival with key collection, review invite, payout sent, KYC result). Translate all UI to Swahili. Lighthouse ≥90 mobile; WCAG AA; 44 px targets. Load-test 50 concurrent bookings on one unit — zero double bookings. Pilot with Masaki Comfort II first."

---

## Part C — Acceptance checklist

C1. Search bar identical on home, results and property page. C2. Every price shows USD + ~TZS (green). C3. One red button per screen. C4. Booking impossible without availability on every night; 14-min hold visible. C5. Guest page shows each row in the "Who sees what" table (slide 54); host sees and edits the same blocks.
C6. Admin roles:
| Role | Can | Cannot |
|---|---|---|
| Super admin | Everything incl. roles and commission | Skip audit log |
| Operations | Approve listings, manage bookings, rebook | Change payouts or fees |
| Finance | Reconcile collections, run payouts, refunds | Edit listings or reviews |
| Trust & safety | KYC, suspend users, moderate reviews | Move money |
| Support agent | View bookings, reply, request refunds | Approve refunds alone |
| Content editor | Offers, destinations, vibes, banners | See guest personal data |

C7. Failure states designed: payment timeout, prompt declined, dates taken, upload too big, name taken.

### Open decisions to confirm before production
- Commission: slides say single-digit, admin preview shows 12%, plan of record is **8%** — build uses 8%.
- Collections: slide 80 names DPO; slides 63–71 name nTZS via Neda. Build uses nTZS first, DPO as card fallback.
- Minimum photos: 5 to continue onboarding (slide 24) vs 10 to go live (slide 47) — build uses both.
- Masaki Comfort II: check-in ends 17:00 but keys available to 18:00; key-collection text mentions a damage policy that isn't set.
- Rewards programme name and threshold; city tax handling with TRA; Selcom payout timing.
