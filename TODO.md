# Aricee takeaway - to-do list (agreed with the owner)

Do these one at a time, in this order. Tick them off here and in HANDOVER.md when finished.

## Next features
1. [ ] **Order bar on the menu page** (Swiggy/Zomato style). After a customer orders, keep a slim bar at the top of the menu page: "Order #44 - Being prepared - about 12 min". Tapping it opens the full order detail. The detail shows: what they ordered (items and options), order time, date, amount (subtotal, discount, GST, total), payment status, and the same 3-step progress bar. Several orders can show; finished ones disappear after a while. Remembered on that phone only (localStorage); no customer login. Do NOT look orders up by phone number without an OTP (privacy). Needs mostly front-end work (tools/customer.template.html), no database change. Show the order date/time and the amounts too.
2. [ ] **Menu navigation like Swiggy/Zomato.** Move the category list from the top chips to a floating "Menu" button at the bottom-left. Tapping it opens a pop-up with all category headings (with item counts); choosing one scrolls to that section. Customer pages only (tools/customer.template.html), both outlets.
3. [ ] **Google review link for takeaway customers.** Needs the Google review link for each outlet (Electronic City and Harlur) from the owner. Suggested places: the order-ready / collected screen and the progress card ("Loved your meal? Rate us on Google"), optionally a small footer link.

## On hold
- [ ] Nightly automatic backup of orders/menu to a PRIVATE GitHub repo (free). Owner creates the private repo; needs one Supabase key added by the owner as a GitHub secret (never in chat). Remind the owner.
- [ ] Re-enable staff attendance safely (attendance app needs a login first; public access was removed on 2026-12-12).
- [ ] Add .gitignore and remove the Supabase project id / owner email from the public HANDOVER.md.
- [ ] Test the ready-notification on a real Android phone and a real iPhone (iPhone needs Home Screen install).

## Older pending items
- Host the main website aricee.in (needs empty public repo ariceeop-coder/aricee-website, then GoDaddy DNS A records + www CNAME).
- Real Swiggy/Zomato/Ownly links on the landing page; verify rating / offer claims; remove the footer note.
- Razorpay: approve takeaway.aricee.in as a website; test a real online payment with GST at both outlets.
- Reprint QR posters pointing at /ecity/ and /harlur/.
- Policies page contact details (legal name, phone, email, outlet addresses).
- Menu-card redesign (waiting for the owner's reference).
- Check 4 paid-but-cancelled orders in Razorpay (#9, #10 Harlur; #44, #47 Aricee).
- Leaked-password protection in Supabase (if the plan has it); GitHub 2FA.
- Refunds feature parked.
