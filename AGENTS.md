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

## Project rules
- All UI text comes from `src/i18n/en.json` and `ur.json` via `useT()`; no hardcoded strings. Why: one-tap EN/Urdu switch.
- Layout uses logical Tailwind classes (`ps-`, `ms-`, `start-`, `end-`), never left/right. Why: Urdu mirrors the layout.
- Money is shown only through `formatPKR` in `src/lib/format.ts`. Why: one PKR format everywhere.
- Signed-in screens live in `src/routes/_authenticated/_app/` and read the open business from `useCurrentBusiness()`; every query key includes its business id. Why: businesses are fully separate.
- Brand files live in `public/brand`; colours and fonts are tokens in `src/styles.css`. Why: single design source.
- Balances, cash and badges are computed only by the pure functions in `src/lib/ledger.ts` from `useLedger()` data (`src/lib/ledger-data.ts`). Why: one source of truth that always reconciles.
- List filters, search and page live in the URL through `validateListSearch` (`src/lib/quick-add.ts`). Why: shareable, back-button friendly lists.
- Notebook AI helpers live in server-only `src/server/notebook.ts`; authenticated RPC declarations live in `src/lib/notebook.functions.ts` and import the helpers only inside handlers. UI imports only the client-safe RPC wrappers. Why: keep server-only imports, AI credentials and inference out of client bundles.
- Notebook AI sends only caller-supplied audio/text and the date reference, never ledger/customer queries; outputs are validated drafts, not persisted records. Why: protect business privacy and prevent unreviewed accounting changes.
