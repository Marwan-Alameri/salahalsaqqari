# Requested work

- [x] Enforce platform/store-owner/manager sections, restricted settings writes and direct-access denial; 112 tests and rollback-only database permission checks passed. Platform session verified in browser; owner/manager presentation checked through role simulation without altering accounts or business records.

- [x] Add mode-aware YER/SAR/Haseb choices and immutable payment snapshots with owner-controlled cross-currency acceptance; SAR remains disabled until a real destination is configured.
- [x] Add redacted reference receipts and channel-aware extraction checks; pending submission cannot earn commission, direct approval is blocked, and audited owner confirmation records paid status. Rollback-only SAR submission/review tests passed.
- [x] Align WhatsApp parameters with captured rate/channel and verified approved template shapes; 94 tests passed, owner settings and three reference images checked on desktop/mobile. Real fresh transfer acceptance and recipient delivery remain unverified: no live payment or notification was created.

- [x] Add configurable wholesale threshold/rates and retail commission with immutable per-line financial snapshots; rollback-only SAR/credit/ledger and historical preservation checks passed.
- [x] Add approved financial report filters and Arabic downloadable PDFs, including combined and individual credit statements; corrected Arabic word/number order during five-page visual PDF inspection.
- [x] Verify commission boundaries, saved/reloaded/restored settings, four authenticated downloads and mobile layout; 74 tests passed. Populated live report/customer-account flows remain unavailable because no approved sales or credit accounts exist; multipage PDF formatting checked with local-only sample rows, without creating live business records.

- [x] Add store wholesale/retail switches, product unit options, reliable edit navigation, category grouping and name search; saved/reloaded switches and both modes checked.
- [x] Add owner-only Saudi-riyal page and SAR-source product conversion with server-derived YER checkout; all 19 existing products remain retail/YER, historical totals unchanged.
- [x] Verify pricing, filtering, owner page and signed-out denial; 55 regression tests and rollback-only transactional conversion/stock tests pass. Real SAR-product purchase through the UI remains unexercised because no SAR products exist; no customer checkout or WhatsApp send was created.

- [x] Apply scoped dual branding, store-logo favicon and divided Haseb/bank guidance; authenticated panels and mobile layouts checked, 44 tests pass, zero observed 404s. YER/SAR example slots await supplied transfer images; no business records changed.

- [x] Add validated white-label settings, strict owner-only writes, public-safe reads, dynamic theme/currency/guides/notifications and immutable order branding; owner save/reload verified, 44 tests pass. SAR remains display-only; no products, users or historical orders changed.

- [x] Verify connected target, grant requested platform owner, align branding/payment account, restore guide images, and verify admin/catalog (19 products, settings save/read verified).
- [x] List other accounts and deletion impacts: zero other accounts; no users deleted. Any future deletion requires a fresh list and explicit confirmation.

- [x] Audit current migrated store identity, RPC access, all 14 tables' RLS, both private buckets and all five test files (29/29).
- [x] Add merchant-editable SAR exchange rate and create store-specific WhatsApp templates with correct parameters (Meta PENDING).
- [x] Configure five-minute signed recovery/expiry callback; signed local requests and webhook deduplication verified.
- [x] Verify authenticated settings round-trip for the requested owner.
- [ ] Verify new customer checkout end to end (not exercised during identity/admin alignment; existing owner has one order).
- [ ] Verify scheduled production execution and real WhatsApp callback/delivery (blocked: publication, Incoming messages destination confirmation, Meta template approval).
- [x] Restore four receipt guide images from the original preview into current-project assets; all four render successfully.
- [ ] Replace missing water-product photo with the real item photo (blocked: user-supplied photo; invalid 404 URL removed, product retained with default icon).

- [x] Restrict customer phone visibility to platform admins, add stable sequential customer numbers and start new invoices at HLM-1 without changing existing invoices; privacy and numbering tests passed.
- [x] Make the collapsed warning button draggable and verify restoring the bar on desktop and mobile.

- [x] Link order statuses, irreversible earned commission and customer-page refresh.
- [x] Add owner-requested, platform-approved credit limits and append-only statements; rollback tests and owner proposal UI verified.
- [x] Separate platform, store-owner and operational-manager permissions.
- [x] Add Arabic SEO, automatic sitemap, search verification setting and request publication.
- [ ] Send receipt image through WhatsApp (blocked on approved image template and sample media upload required by Meta; text alerts and private dashboard receipt remain available).
- [ ] Complete search verification and structured opening hours (blocked on user verification code and actual hours).
- [ ] Verify newly published deployment (publication requested; completion not confirmed).

- [x] Add first-visit Taksib guide with four receipt instruction images and support link.
- [x] Apply customer-funded fixed 1% pricing and isolate order financials.
- [x] Add approved-credit checkout, transactional fractional stock reservations and 30-minute expiry.
- [x] Add server receipt extraction, image fingerprint uniqueness, recipient/amount/time checks and manual settlement review.
- [x] Verify supplied receipt extraction privately, checkout/rejection/cancellation in UI, and transactional review rules with rollback tests.
- [ ] Verify a matching fresh paid receipt through customer upload and merchant approval (blocked on a real new bank transfer; historical receipt predates new orders).

- [x] Grant platform-owner access to the registered account and verify the saved role.
- [x] Link the owner's WhatsApp Business connection.
- [x] Confirm and save payment destination details; keep the zero bank account unavailable for transfers.
- [ ] Obtain official bank verification documentation and access (blocked on user/provider).
- [ ] Implement atomic receipt verification using trusted bank evidence; never treat user-entered fields or screenshots as proof of settlement.
- [x] Implement WhatsApp sending, durable signed callbacks, reconciliation and recovery; create store-specific templates.
- [ ] Verify real WhatsApp delivery and callback destination (three text templates now APPROVED; Incoming messages destination and recipient delivery unverified).
- [x] Verify owner dashboard, payment settings and local signed/unsigned callback persistence.
- [ ] Verify official-bank receipt acceptance and live WhatsApp delivery (blocked on bank documentation and approved templates).
- [x] Users & roles screen for platform admins; customer dropdown in credit accounts.
- [x] Silent 5-second refresh for dashboard, orders, credit and store products.
- [x] Red "pay after ordering" warning bar and "تعليمات الشراء" button.
- [x] Product photo upload from phone, offers shown first, fixed price or weight/amount choice lists.
