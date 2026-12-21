# HANDOVER – Aricee takeaway system (read this first in a new session)

> Open to-do list: see TODO.md (order bar on menu page, Swiggy-style menu pop-up, Google review link, on-hold items).

## What this is
Free takeaway ordering + billing for **Aricee – The Indian Kitchen** (Electronic City Ph1, brand `Aricee`) and **Harlur** outlet (brand `Harlur`, menu = Aricee price +₹10).
Repo `ariceeop-coder/aricee-takeaway` (branch main, GitHub Pages). Supabase project id `dgaurjpzgwyhwilhjowq`. Owner login: owner@aricee.com (abhimonsaji@gmail.com was demoted to staff/Aricee on 2026-11-30).
Owner rules: in-place updates (no new files/migrations of approach), strong security ("no leaks"), he enters Razorpay keys himself (never ask for them in chat), plain-language replies.

## Layout
- `index.html` = outlet picker page (hand-written). `ecity/index.html`, `harlur/index.html` – customer pages, GENERATED: edit `tools/customer.template.html` then `python3 tools/build_v2.py`.
- `ecity/staff.html`, `harlur/staff.html` – billing pages, edited in place (keep both in sync; ecity copy loads ../menu-extras.js). Root `staff.html` is the SINGLE staff login: it signs in, then sends staff@ to ecity/staff.html, staff.harlur@ to harlur/staff.html, owner gets a choice (owner console / either billing page). Links: takeaway.aricee.in/ecity/ , /harlur/ ; main website (aricee.in) is a separate repo ariceeop-coder/aricee-website.
- `owner.html` – owner-only console (Sales, Orders, Refunds, Menu & prices, Offers & promo codes, Backup). Role check via `profiles.role='owner'`, others signed out.
- `menu-extras.js` – hours, groups, info, `payments.online` flag, optional `business` {legalName, outlets[], phone, email} for policies page.
- `policies.html` – terms/privacy/refunds (contact details still missing).
- `supabase/functions/*` – edge functions (create-order, check-coupon, verify-payment, razorpay-webhook, refund-order, shared pricing/coupons/extras). Deployed via Supabase MCP `deploy_edge_function` with FLATTENED files (imports './pricing.ts' etc., repo sources use '../_shared/').
- Shell cannot reach Supabase/Razorpay; use Supabase MCP tools (apply_migration, execute_sql, deploy_edge_function, get_advisors).

## Database (live)
Tables: orders (payment_*, customer_name/phone, coupon_*, refunded_amount, client_ip), bills, menu_items (brand, description, photo, food_type, hidden_outlets text[]), outlet_settings (per brand: happy hour on/start/end/pct, student on/pct, manual_discount_enabled), coupons (code, kind percent|flat, value, outlets[], starts_at, ends_at, max_uses, per_phone_limit, min_order, active), profiles, username_map, order_counters.
RLS helpers: `my_outlet()` ('ALL' for owner), `my_role()`. Writes to menu_items/coupons/outlet_settings = owner only. Orders/bills scoped by outlet. Logins: owner owner@aricee.com; staff@aricee.com (Aricee); staff.harlur@aricee.com (Harlur). Staff pages sign out a login not allowed for that outlet.

## Status
DONE & live: Razorpay online payments (live), refunds flow, security fixes, outlet-restricted staff login, customer name+phone capture, LAUNCH coupon (10%, Harlur), Harlur offers removed, backup, policies page.
BUILT, check git log to see if pushed: owner console, settings-driven Happy Hour/student/manual discount, coupons from DB, sold-out toggles, edge functions (deployed already).

## Remaining steps (in order)
1. Verify DB rules by role (simulate JWT claims in execute_sql): owner can write menu_items/coupons/outlet_settings; both staff logins cannot.
2. Phone-width visual check of owner.html (Playwright, stub supabase; test script pattern: route `**/supabase.js` to a stub).
3. Re-test customer + staff pages (Harlur no HH by default, coupon apply via check-coupon, sold-out button, settings loaded).
4. Update SETUP.sql + README with new schema (outlet_settings, coupons, menu fields, orders columns, policies).
5. Commit + push everything (a Stop hook requires clean tree). Then give owner link https://ariceeop-coder.github.io/aricee-takeaway/owner.html.

## Waiting on the owner
Menu-card redesign reference; go-ahead for custom-domain move (then: Pages custom domain/CNAME, CORS in 4 functions, Razorpay domain approval, new QR posters, policies URL); policies contact details; check 4 paid-but-cancelled orders in Razorpay (#9,#10 Harlur; #44,#47 Aricee); GitHub 2FA; leaked-password protection (advisor still shows off); attendance app index.html (Netlify, tables staff_attendance/attendance publicly readable); OTP for counter orders (deferred).

## Pending in a NEW chat (as of 2026-12-01)
- Main website aricee.in: built Figma landing page is ready (zip given to the owner: aricee-website.zip = built site at root + CNAME `aricee.in` + .nojekyll + source/ React project). Sandbox cannot create GitHub repos: owner must create PUBLIC repo `ariceeop-coder/aricee-website` (empty), then attach it (add_repo) and push the zip contents to main, enable Pages (branch main, root). Landing buttons already link to takeaway.aricee.in/ecity/ and /harlur/.
- GoDaddy DNS for aricee.in: delete parked A @, add A @ -> 185.199.108.153, .109.153, .110.153, .111.153; CNAME www -> ariceeop-coder.github.io. `takeaway` CNAME already set (ariceeop-coder.github.io) and working.
- Landing page TODO: real Swiggy/Zomato/Ownly store links; verify "4.8 Rating"/"Free delivery on first order" claims; remove footer note "Offers and ratings shown as supplied in the design".
- Razorpay: add takeaway.aricee.in as approved website; reprint QR posters (point straight to /ecity/ and /harlur/); old EC QR lands on outlet picker.
- GST: DONE 2026-12-03. 5% added ON TOP (CGST 2.5 + SGST 2.5), both outlets, controlled per outlet in owner console (outlet_settings.gst_enabled/gst_pct/gstin). Same rounding formula in pricing.ts gstSplit, customer template gstAmt(), staff cartTotals/gstOf. Orders have gst_amt. Staff device GST settings removed.
- Counter-bill customer name/phone done; owner refunds page parked by owner ("check later").

- New-order sound: staff Settings has sound picker (phone ring = sounds/phone-ring.mp3 default, plus synthesized doorbell/bell/etc), volume, repeat (default: ring until accepted). Per-device setting.


## Harlur menu update (Dec 2026, from the Zomato file)
- Only Harlur changed. Ecity menu, prices, options and photos are untouched.
- DB: `menu_items.outlets text[]` (NULL = all outlets). Removed at Harlur only: n9 n12 n15 n18 n25 n26 (Super Light bowls) and m102 (Thums Up). Harlur-only new items h1-h14 (prices stored without the +10).
- Harlur's own customisation groups live in `menu-extras.js` under `outletOverrides.Harlur` (groups, itemGroups, info): Sides, Salad choice, Gravy incl. Spinach/Garlic Dal, Salad packing, Rice for wraps. Customer page and both staff pages merge them by outlet; they also hide items whose `outlets` excludes the outlet.
- Server: `_shared/extras.ts` has `xFor(brand)`; `pricing.ts` validates with it and rejects items not sold at that outlet. create-order v23 and check-coupon v3 are deployed from the generated extras.ts (regenerate with tools/build_extras_ts.js).
- Choices Sides, Salad, Gravy and Rice are required single choices; Sundal/Chutney/Extras unchanged. Duet Bowls, Fresh Salads, Lite Bites and drinks have no options (as before).
- New-item prices are my suggestions; the owner can change them in the owner Menu tab. New items have no photo yet.

## Dec 13 changes
- Pay at counter removed from the web ordering pages (both outlets); create-order (v24) forces online payment. Button reads "Pay now". Staff counter billing is unaffected.
- Harlur: Sides, Salad and Gravy are now "choose up to 2" (type multi + max 2, at least 1 required). Choosing a 3rd drops the oldest pick. Server enforces max.
- Customisation order: Extras is always shown last (customer pages and staff billing, both outlets).
- ON HOLD (owner asked to be reminded): nightly backup to a private GitHub repo.
- Pages load menu-extras.js?v=<hash>; run tools/stamp_version.py after editing menu-extras.js (stops browsers keeping an old copy). Deployed create-order lists salad packing before gravy in kitchen-ticket text only; redeploy from repo extras.ts to match (no pricing difference).

## Order tracker + "ready" notifications (Dec 13)
- Order flow: pending (paid, waiting) -> accepted (staff pressed Accept & Print Bill) -> ready (staff pressed "Mark ready & notify" in the new "In the kitchen" list on the Online tab) -> billed (Handed over). Customer pages show a 3-step progress card, estimated wait (owner sets minutes per outlet in Offers tab: outlet_settings.est_wait_min) and the order stays visible if the page is reopened (localStorage, 12h).
- Push: /sw.js (service worker, root), ecity|harlur/manifest.json, icons/. Edge functions save-push (customer saves permission for one order; also returns public key) and notify-order (staff only, sends push). Tables push_subs and push_config (server-only; VAPID keys are generated inside the database by the function the first time, never in code). 
- iPhone: push works only for iOS 16.4+ when the page was added to the Home Screen and the order is placed from that icon (the home-screen app has separate storage from Safari). The page shows instructions for iPhone Safari users.
- Not yet tested against real phones/push services (sandbox cannot reach them): test on an Android phone and an iPhone.
- 'Closed today' switch per outlet in the owner Offers tab (outlet_settings.closed_date = today's India date; reopens by itself next day). Customer pages show a closed banner and create-order (v25) refuses orders.
- Walk-in bills now take their number from the server counter (RPC next_walkin_no), same sequence as online orders; offline falls back to the tablet's local number.
- Manual / missed sale entry (staff History tab): adds a bills row (manual=true, note, pay_mode) back-dated to the chosen date, GST included in the amount; owner Sales shows the count of manual entries.
- Customer review: after an order is marked Handed over (billed) the customer page shows a 1-5 star card + comment (RPC submit_review, table reviews). Owner console has a Reviews tab. Google button appears when a link is pasted in menu-extras.js reviewLinks {Aricee:'',Harlur:''} (currently empty).
