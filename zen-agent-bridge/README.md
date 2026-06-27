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

## Quickstart

```bash
cd zen-agent-bridge
npm install
npm run build
npm run install:host
npm run doctor
```

Then load `dist/extension/manifest.json` temporarily in Zen/Firefox developer extension tooling:

1. Open Zen/Firefox extension debugging.
2. Load the temporary add-on from `zen-agent-bridge/dist/extension/manifest.json`.
3. Start or restart the browser so the extension connects to the native host.
4. Run `zen-agent-bridge-client browser.version`.

For a real fork build, copy the compiled extension bundle into Zen’s distribution/extension path via a patch in `patches/`.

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

## MCP server

The MCP wrapper exposes each bridge method as a tool named with a `zen_` prefix, plus profile and doctor tools.

```bash
npm run mcp
# or after package linking/install:
zen-agent-bridge-mcp
```

Examples:

- `zen_browser_version`
- `zen_tabs_list`
- `zen_page_snapshot`
- `roshni_profiles_list`
- `roshni_profiles_clone`
- `roshni_doctor`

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


## Profile modes

Goal: if the user already uses normal Zen, Roshni Zen should feel like the same browser: logged-in sessions, bookmarks, history, extensions where safe, and familiar profile state.

Important rule: **do not attach two running browser processes to the same live Firefox/Zen profile directory**. Firefox-family profiles use locks plus SQLite stores (`places.sqlite`, `cookies.sqlite`, `favicons.sqlite`, `permissions.sqlite`, `logins.json`, `key4.db`). Concurrent access can corrupt state or create confusing login/session bugs.

Current supported foundation:

```bash
zen-agent-bridge-client profiles.list
zen-agent-bridge-client profiles.clone '{"profileId":"zen:Profile0:/path/from/list"}'
zen-agent-bridge-client profiles.clone '{"sourcePath":"/path/to/profile","targetDir":"/tmp/roshni-profile"}'
```

Discovery reads Firefox-style `profiles.ini` locations for Zen and Firefox on macOS, Linux, and Windows. Clone mode refuses profiles with conservative lock indicators (`parent.lock`, `.parentlock`, `lock`) unless `allowLocked` is explicitly set.

Clone mode copies only allowlisted profile files/directories into `~/.roshni/zen-agent-bridge/profiles` by default. It skips locks, caches, temp files, crash/telemetry folders, and SQLite sidecar files.

Passwords are never extracted. Encrypted login stores (`logins.json`, `key4.db`, and legacy equivalents) are copied only when requested:

```bash
zen-agent-bridge-client profiles.clone '{"profileId":"...","includeEncryptedLogins":true}'
```

Use that only with user consent. The clone writes `roshni-profile-clone.json` documenting whether encrypted login stores were copied.

Planned profile modes remain:

- `use-existing-profile`: only when the profile is not locked, with explicit user approval.
- `clone-profile`: current foundation.
- `sync-from-profile`: import selected stores while Zen is closed.
- `ephemeral-session-import`: temporary cookies/session copy for one automation run.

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
