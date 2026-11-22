<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Architecture

- Shared role/section/key allowlists drive admin views and server checks; inventory RLS includes operational managers while credit customer selection stays separate from platform user administration.

- New checkout commissions use saved rates on base YER totals and immutable per-line currency/rate snapshots; reports never reprice history.
- Arabic PDFs use browser-shaped text images in pdfmake with a licensed font and prepared blobs; this preserves RTL numbers and mobile download activation.

- Scope dual identity through semantic CSS variables on designated panels and portal roots; storefront colors are fixed independently of stored white-label colors so existing records remain untouched.
- Bank receipt examples use nullable owned-asset slots, never empty image URLs; navigation screenshots are not presented as valid payment receipts.
- Product sales modes and source currency are additive; SAR wholesale prices convert at checkout under stock locks, explicit unit factors override legacy price-ratio stock, and the SAR page verifies exact owner roles server-side.

- White-label values use validated store_settings and a React Query provider; role/key allowlists guard atomic saves in server handlers and database triggers to prevent hidden-field writes.
- New orders capture immutable store/payment contexts, channel, beneficiary, currency, payable amount and rate; internal financials remain YER while receipt review may accept captured SAR amounts.

- Orders are created through a service-only transactional database RPC called by authenticated server functions; prices derive from base product prices, fractional stock is locked, financials are isolated, and expired reservations are released atomically to prevent tampering and double-selling.
- Roles live in public.user_roles; platform_owner is a legacy platform-admin alias, store_owner manages store finances and settings, and store_manager is operational only; server role checks and RLS enforce all privileges.
- The merchant phone in `store_settings` (`is_public = false`) is server-only; customer-facing UI must never show store contact details — support is "منصة تكسيب" only.
- WhatsApp sends use approved templates through the linked gateway; persist provider IDs and signed callbacks, reconcile in database transactions, and retry deferred callbacks on subsequent deliveries. Ambiguous sends require operator review, never blind retries.
- WhatsApp positional parameters use captured payment context, never current settings; only audited owner confirmation marks uploaded evidence paid.
- One managed signed five-minute maintenance callback reconciles deferred statuses, expires reservations, and attempts at most one safe pending send with bounded provider timeouts; unresolved sends are excluded to prevent duplicate delivery.
- Uploaded receipts remain pending manual review until official bank evidence is connected; client fields and images must never be treated as proof of PAID settlement.
- All-zero bank account settings are placeholders and must be rejected as payment destinations on the server.
- Receipt insertion locks the order and atomically updates submission state in a database trigger; canonical bank references have a global unique index, including direct Data API writes.
- Receipt images stay private; server-side extraction and SHA-256 checks gate submission, and only role-authorized transactional review advances an order to processing because image analysis does not establish settlement.
- The first-visit guide reads its store-specific localStorage key only after hydration and stores acknowledgement on every dismissal to avoid SSR mismatches.

- Credit ordering locks the credit account and writes append-only ledger entries; platform-approved limits and idempotent repayment references prevent overdrafts and duplicate credits.
- Earned commission is immutable after receipt validation or credit acceptance, distinct from settlement and retained on cancellation.
- Sitemap inventory derives from explicit route staticData decisions; public SEO settings use a session-free publishable client and never expose private contact settings.
- Product price choices live in products.price_options (label + base price); the order RPC derives stock units as option price / product base price. Product photos use a private bucket with long-lived signed URLs because the workspace blocks public buckets.
- Order/profile phone columns have no authenticated SELECT grant; only verified platform roles receive order phones from the server, while bot sends read them privately through the service client.
- Customer display numbers use an immutable profile sequence, distinct from auth UUIDs; invoice generation uses a collision-checking sequence so historical invoices are never renamed.

- New-client reset requires platform verification in both the server function and service-only RPC; a typed phrase guards deletion while owner accounts and settings are kept.
- Merchant WhatsApp recipients come from store settings first; legacy keys apply only when settings are empty, so each client sets its own number.
