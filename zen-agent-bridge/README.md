# Zen Agent Bridge

A zero-token-ish browser-control bridge for Zen Browser, Codex, JCode, and Roshni.

The design is intentionally **overlay-first**, not a permanent source fork. Keep Zen upstream as the source of truth, replay the bridge patches, and let CI open a PR whenever upstream moves. Tiny fork, tiny maintenance burden. revolutionary concept, apparently.

## What exists now

- Native messaging host that connects a Zen/Firefox-compatible WebExtension to a local Unix socket.
- Local JSON-RPC client for Codex/JCode/Roshni tools.
- Handle-first page APIs:
  - `browser.version`
  - `tabs.list`
  - `tabs.open`
  - `tabs.activate`
  - `page.snapshot`
  - `page.find`
  - `page.click`
  - `page.type`
  - `page.extract`
  - `events.poll`
- Fork-level GitHub Actions workflow for zero-maintenance rebasing on Zen upstream `dev`.
- Tests for core bridge forwarding behavior.

## Architecture

```mermaid
flowchart LR
  Codex[Codex / JCode / Roshni] -->|JSON-RPC over Unix socket| Host[Native Host]
  Host -->|Native Messaging stdio| Ext[Zen Agent Bridge Extension]
  Ext -->|browser.tabs + scripting| Page[Page DOM / AX-ish snapshot]
  Upstream[Zen upstream dev] -->|scheduled rebase| Overlay[Patch overlay fork]
  Overlay -->|CI test + PR| Fork[Maintained Zen fork]
```

The WebExtension path gives us installable page-level control now. A future privileged Zen patch can expose browser chrome, profiles, permissions, downloads, and Zen-specific split/workspace controls through the same protocol.

## Install locally

```bash
cd zen-agent-bridge
npm install
npm run build
npm run install:host
```

Then load `dist/extension/manifest.json` temporarily in Zen/Firefox developer extension tooling. For a real fork build, copy the compiled extension bundle into Zen’s distribution/extension path via a patch in `patches/`.

## Use from Codex or JCode

```bash
zen-agent-bridge-client browser.version
zen-agent-bridge-client tabs.list
zen-agent-bridge-client tabs.open '{"url":"https://example.com"}'
zen-agent-bridge-client page.snapshot '{"maxItems":40}'
zen-agent-bridge-client page.find '{"role":"button","name":"Continue"}'
zen-agent-bridge-client page.click '{"handle":"el:3"}'
zen-agent-bridge-client page.type '{"handle":"el:4","text":"hello"}'
```

Responses are compact JSON facts and handles, not screenshots or full DOM dumps.

## Zero-maintenance fork strategy

1. Fork Zen upstream normally.
2. Add this project as `zen-agent-bridge/` in the fork.
3. Keep all changes as patches in `zen-agent-bridge/patches/*.patch` where possible.
4. Add upstream once:

```bash
git remote add upstream https://github.com/zen-browser/desktop.git
```

5. Sync manually from the fork root:

```bash
bash zen-agent-bridge/scripts/sync-fork-branch.sh
```

6. Or let the fork-level `.github/workflows/sync-roshni-bridge.yml` run every six hours. It checks out `roshni/bridge`, rebases it on `zen-browser/desktop@dev`, runs `npm ci && npm run check` in this bridge, then force-with-lease pushes the rebased overlay branch.


## Profile/data sharing with real Zen

Goal: if the user already uses normal Zen, Roshni Zen should feel like the same browser: logged-in sessions, bookmarks, history, extensions where safe, and familiar profile state.

Important rule: **do not attach two running browser processes to the same live Firefox/Zen profile directory**. Firefox-family profiles use locks plus SQLite stores (`places.sqlite`, `cookies.sqlite`, `favicons.sqlite`, `permissions.sqlite`, `logins.json`, `key4.db`). Concurrent access can corrupt state or create confusing login/session bugs.

Preferred implementation path:

1. **Profile discovery**
   - Detect existing Zen profiles from `~/Library/Application Support/zen/profiles.ini` on macOS, plus Linux/Windows equivalents later.
   - Show profile names/paths and whether the profile is currently locked/running.

2. **Safe modes**
   - `use-existing-profile`: only allowed when that profile is not currently locked, with explicit user approval.
   - `clone-profile`: copy selected profile data into a dedicated Roshni-controlled profile.
   - `sync-from-profile`: periodically import bookmarks/cookies/history from real Zen when Zen is closed.
   - `ephemeral-session-import`: copy only cookies/session data for a temporary automation run, then discard.

3. **Data classes**
   - Bookmarks/history: `places.sqlite` import or native browser export/import when available.
   - Cookies/sessions: copy/import only while source profile is closed, or use browser-native APIs if a companion extension is installed in real Zen.
   - Passwords: never scrape or export secrets silently. If supported, copy encrypted `logins.json` + `key4.db` only as part of whole-profile clone with explicit approval; prefer letting Zen decrypt in-process after the user unlocks/uses the profile.
   - Extensions/preferences: clone conservatively; extensions may contain tokens and per-profile state.

4. **Roshni UX**
   - Roshni should expose a profile picker: “Use my existing Zen profile,” “Clone my Zen profile,” “Temporary logged-in session,” or “Clean isolated profile.”
   - Default should be isolated/clone, not live sharing.
   - Every credential-bearing operation needs clear consent and an audit trail.

This gives the zero-token browser the thing that actually matters, existing auth and user context, without turning the user’s main profile into a sacrifice to the SQLite gods.

## Security model

- Socket is created with `0600` permissions.
- Native messaging is restricted to extension id `zen-agent-bridge@roshni.dev`.
- Sensitive browser powers should stay behind approval gates before privileged patching lands.
- This does not bypass CAPTCHAs, auth, paywalls, payment confirmations, or user consent.

## Next patch lane

The next high-value privileged Zen patches are:

1. Bundle the extension and native host manifest in dev builds.
2. Expose Zen chrome semantic tree: tabs/sidebar/workspaces/split views.
3. Add permission/download/dialog events to the bridge event stream.
4. Implement a signed capability token handshake for external clients.
5. Add MCP server wrapper so agents can discover these methods as tools.

The long-form product/spec document remains in [`zen-agent-bridge-spec.md`](./zen-agent-bridge-spec.md).
