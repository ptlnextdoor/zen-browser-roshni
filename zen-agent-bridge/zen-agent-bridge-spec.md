# Zen Browser Agent Control Spec

Goal: let Roshni control Zen Browser with full fidelity, without moving the user cursor, requiring a visible window, relying on screenshots, or dumping whole pages into model context. The browser should expose a compact, structured, permissioned control plane: the agent receives handles, state deltas, and semantic summaries, then acts through browser-native APIs.

Working name: **Zen Agent Bridge**.

## 0. North Star

Build a local automation interface that gives Roshni everything a human can do in the GUI, plus browser-native powers humans do not have:

- Operate tabs, windows, pages, browser chrome, menus, downloads, profiles, permissions, storage, devtools, and extension surfaces.
- Interact with DOM, accessibility tree, layout tree, selection, forms, media, canvas, file inputs, drag/drop, clipboard, and keyboard/mouse events.
- Run headless/background or visible, with no cursor movement.
- Return compact structured state instead of screenshots/OCR/HTML dumps.
- Support human approval gates for sensitive operations.
- Make common tasks one or two tool calls, not twenty brittle UI steps.

## 1. Non-goals

- Do not build a remote-control screenshot/VNC clone.
- Do not require OCR for normal operation.
- Do not require DevTools to be open.
- Do not expose unsafe system-wide browser control to arbitrary local processes.
- Do not bypass website security, auth, paywalls, CAPTCHAs, or user consent.

## 2. Architecture

### 2.1 Components

1. **Browser privileged integration**
   - A Zen-native privileged module or signed privileged extension.
   - Needed because normal WebExtensions cannot fully control browser chrome, profiles, dialogs, downloads, permissions, or all tab/window state.

2. **Local control server**
   - Localhost Unix socket preferred on macOS/Linux, named pipe on Windows.
   - Exposes JSON-RPC, gRPC, or MCP-compatible tool protocol.
   - Authenticated with per-session capability tokens.

3. **Page agent runtime**
   - Injected isolated-world script per frame.
   - Maintains DOM/accessibility indexes, element handles, event listeners, mutation observers, and semantic snapshots.

4. **Browser chrome agent runtime**
   - Controls Zen UI: tabs, URL bar, sidebar, settings, menus, downloads UI, permission prompts, context menus, popovers, extension panels.

5. **Event bus**
   - Streams compact deltas: navigation, DOM mutations, network events, console errors, dialogs, downloads, permission requests, active element changes.

6. **Policy/approval layer**
   - Classifies risky actions and requires explicit user approval when needed.
   - Blocks or pauses on payments, purchases, account deletion, message sending, email sending, irreversible submissions, file deletion, permission grants, password reveal/export, etc.

## 3. Core principle: handle-first, not text-first

The agent should almost never receive full screenshots or full HTML.

Instead:

- Browser returns stable handles: `tab:12`, `frame:main`, `el:9f3a`, `download:7`, `request:abc`.
- Agent asks targeted questions:
  - `findElements({ role: "button", name: "Continue" })`
  - `getElementState(el)`
  - `click(el)`
  - `waitFor({ text: "Success" })`
- Browser returns compact facts:
  - role, accessible name, value, checked/disabled/visible state, bounding box, validation state, nearby labels, form owner, ARIA attributes.
- Browser streams diffs, not repeated full snapshots.

## 4. Required capabilities

### 4.1 Browser lifecycle

- Launch Zen visible.
- Launch Zen headless/background.
- Attach to existing Zen profile/session.
- List profiles.
- Open profile.
- Create temporary isolated profile.
- Close browser.
- Restart browser.
- Detect crashes.
- Restore previous session.
- Get browser version/build/channel.
- Get installed integration version.

### 4.2 Windows and tabs

- List windows.
- Create/close/focus/minimize/maximize windows without user cursor.
- List tabs with URL, title, loading state, pinned state, mute state, container identity, discard state.
- Open/close/duplicate/move/pin/unpin/mute/unmute tabs.
- Group tabs if Zen supports grouping/workspaces.
- Switch active tab.
- Navigate current or target tab.
- Reload, hard reload, stop loading.
- Go back/forward.
- Read and control tab history.
- Detect crashed/hung tabs.
- Capture tab favicon and metadata as handles or small hashes, not images by default.

### 4.3 Zen-specific UI/chrome

Need privileged browser-chrome control, not just page DOM.

- Control URL/search bar.
- Read current omnibox suggestions structurally.
- Select omnibox suggestion by index/meaning.
- Control sidebar/panels.
- Open/close Zen workspaces/spaces.
- Switch workspaces/spaces.
- Manage split views if Zen has split tab UI.
- Open browser settings pages.
- Toggle toolbar/sidebar controls.
- Invoke browser menu commands by stable command IDs.
- Inspect visible chrome UI as an accessibility/semantic tree.
- Click/press chrome controls by handle.
- Handle browser context menus structurally.
- Handle permission prompts structurally.
- Handle auth/password/save-card prompts structurally with approval gates.

### 4.4 Page DOM control

- Query DOM by CSS/XPath.
- Query DOM by accessible role/name.
- Query text semantically without dumping page.
- Return stable element handles.
- Get element attributes/properties.
- Get computed styles for target elements.
- Get layout/bounding boxes.
- Get visibility/intersection/occlusion state.
- Get accessible name, role, description, value.
- Get form association and label relationships.
- Get validation state and errors.
- Click, double-click, right-click by element handle.
- Focus/blur.
- Type text into focused element or target handle.
- Set input value natively with proper events.
- Clear input.
- Select options.
- Toggle checkbox/radio/switch.
- Submit forms.
- Scroll element/page.
- Scroll into view.
- Drag/drop by handles or coordinates.
- Hover.
- Fire keyboard chords.
- Fire pointer/touch events.
- Work inside shadow DOM.
- Work inside iframes, including nested frames.
- Detect cross-origin frame boundaries and expose safe handles.

### 4.5 Accessibility tree

This is the primary zero-token UI representation.

- Return compact AX tree for page or chrome.
- Query AX tree by role/name/state.
- Include stable node IDs.
- Include relationships: labelledBy, describedBy, controls, owns, activeDescendant.
- Include interactive state: focusable, focused, disabled, expanded, selected, checked, pressed, invalid, required.
- Include position/order for disambiguation.
- Include a semantic `actionHints` list per node, e.g. click, type, select, expand.
- Stream AX diffs on mutation/focus/navigation.

### 4.6 Visual/layout without screenshots

Screenshots only as last resort. Need structured visual data:

- Viewport size/device scale factor.
- Element bounding boxes.
- Paint order / z-index / occlusion info.
- Visible text runs with coordinates.
- Layout regions and landmarks.
- Hit-test at coordinate.
- Get element at point.
- Get all clickable regions.
- Detect modals/popovers/toasts/tooltips.
- Detect offscreen/clipped/covered elements.
- Return color/font/spacing for specific elements.
- Optional tiny cropped image only for canvas/image-heavy tasks, never full screenshot by default.

### 4.7 Reading page content efficiently

- Extract main article content.
- Extract selected text.
- Extract headings outline.
- Extract links table.
- Extract forms table.
- Extract buttons/actions table.
- Extract tables as structured rows/columns.
- Extract lists/cards with repeated pattern detection.
- Extract metadata/OpenGraph/schema.org/JSON-LD.
- Summarize page locally with deterministic heuristics before involving model.
- Return changed content since last read.
- Provide token-budgeted snapshots: `maxItems`, `maxChars`, `includeOnlyInteractive`, `includeRegion`.

### 4.8 Network control and observability

- Subscribe to requests/responses.
- Get request/response headers.
- Get response body for allowed MIME types and size limits.
- Search network logs.
- Export HAR.
- Block/allow URL patterns.
- Override headers.
- Set user agent.
- Set geolocation/timezone/locale.
- Throttle network/offline mode.
- Inspect WebSocket messages.
- Inspect EventSource streams.
- Wait for network idle.
- Wait for specific request/response.
- Detect failed requests and status codes.

### 4.9 Console, errors, and performance

- Stream console logs/errors/warnings.
- Capture uncaught exceptions and stack traces.
- Capture page crashes/hangs.
- Read performance navigation timing.
- Read Core Web Vitals.
- Read long tasks.
- Collect coverage.
- Profile CPU for bounded windows.
- Capture memory metrics.
- Detect layout shifts.

### 4.10 Storage/session/auth

- Inspect cookies by domain with redaction controls.
- Add/update/delete cookies with policy checks.
- Inspect localStorage/sessionStorage/IndexedDB/Cache API.
- Clear site data.
- Snapshot/restore site state.
- Export/import auth state for test profiles.
- Detect login state heuristically.
- Do not reveal passwords or secrets by default.
- Approval required for password manager access, passkeys, payment methods, saved cards, exports.

### 4.11 Downloads/files

- List downloads.
- Start downloads.
- Track progress.
- Pause/resume/cancel downloads.
- Set download directory per session.
- Open/reveal downloaded file only with permission if needed.
- Upload files through file inputs using explicit file paths.
- Drag/drop local files into page.
- Intercept file chooser events and satisfy them by path.
- Approval gates for uploading sensitive-looking files.

### 4.12 Dialogs/prompts/popups

- Detect JS alert/confirm/prompt.
- Accept/dismiss/respond.
- Detect browser permission prompts.
- Detect HTTP basic auth prompts.
- Detect file pickers.
- Detect beforeunload prompts.
- Detect native save/open dialogs when browser cannot intercept.
- Represent dialogs as structured handles with available actions.

### 4.13 Clipboard

- Read/write browser clipboard through page APIs when allowed.
- Read/write system clipboard only with explicit user approval.
- Simulate paste into a target element without touching system clipboard.
- Preserve clipboard if a temporary clipboard operation is unavoidable.

### 4.14 Media/canvas/images

- Query `<canvas>` dimensions and metadata.
- Read canvas pixel data only when allowed by origin/CORS/security.
- Take element-level screenshot/crop only on explicit request or fallback.
- OCR fallback only for image-only/canvas-only content.
- Inspect image alt text, dimensions, natural size, source URL.
- Control media playback.
- Read currentTime/duration/mute/volume/playbackRate.
- Mock camera/microphone inputs in test profiles.
- Approval required for real camera/mic access.

### 4.15 DevTools-grade powers

- JavaScript evaluation in page context.
- Isolated-world evaluation.
- Add/remove init scripts.
- Inspect JS objects by handle.
- Heap snapshots/profile support optional.
- CSS inspection and live style injection.
- DOM mutation by command.
- Service worker inspection.
- Extension background inspection if allowed.

### 4.16 Extensions

- List installed extensions.
- Enable/disable extension in temporary profile.
- Inspect extension pages/panels if allowed.
- Interact with extension popups by chrome handles.
- No access to extension secrets without approval.

### 4.17 Bookmarks/history/password manager

- Read/search bookmarks.
- Add/edit/remove bookmarks with approval for destructive edits.
- Search history.
- Open history items.
- Clear history only with explicit approval.
- Password manager actions require explicit approval and strong redaction.

### 4.18 Forms and task automation helpers

High-level helpers reduce agent calls:

- `fillForm(formHandle, values)` maps labels/placeholders/ARIA names to inputs.
- `submitForm(formHandle)`.
- `chooseBestAction(goal)` can return candidate buttons/links locally.
- `waitForOutcome({ successText, urlPattern, networkPattern })`.
- `completeLogin({ username, passwordRef })` with secret refs, not raw secret text.
- `extractTable(tableHandle)`.
- `paginateUntil(condition)`.
- `downloadMatchingLink(pattern)`.

### 4.19 Background/headless operation

- Run without visible window.
- Run with existing user profile if user approves.
- Run with isolated automation profile by default.
- Keep sessions alive across tool calls.
- Persist tab handles.
- Recover after browser restart.
- Optional visible mirroring/debug window.

### 4.20 Human takeover and co-browsing

- Agent can pause and hand control to user.
- User can take over visible browser without breaking handles.
- Agent observes state changes made by user via event stream.
- Agent can resume from current state.
- Clear visual indicator when agent is controlling browser.

## 5. Protocol surface

Suggested RPC methods.

### 5.1 Session

- `session.create({ profile, headless, permissions, policy }) -> sessionId`
- `session.attach({ browserInstance }) -> sessionId`
- `session.close(sessionId)`
- `session.status(sessionId)`
- `session.subscribe(events)`

### 5.2 Browser/window/tab

- `browser.listWindows()`
- `browser.createWindow(opts)`
- `browser.closeWindow(windowId)`
- `tabs.list()`
- `tabs.open({ url, active, container })`
- `tabs.close(tabId)`
- `tabs.activate(tabId)`
- `tabs.navigate(tabId, url)`
- `tabs.reload(tabId, hard)`
- `tabs.history(tabId)`

### 5.3 Frames/pages

- `page.getState(tabId)` compact title/url/load/frame summary.
- `page.waitForLoad(tabId, state)`
- `page.frames(tabId)`
- `page.eval(frameId, script, args, world)`
- `page.addInitScript(tabId, script)`

### 5.4 Query/read

- `ax.snapshot(target, opts)`
- `ax.find(target, query)`
- `dom.find(frameId, query)`
- `dom.get(handle, fields)`
- `dom.getText(handle, opts)`
- `dom.getComputedStyle(handle, props)`
- `content.extract(tabId, mode, opts)`
- `layout.query(tabId, opts)`

### 5.5 Actions

- `action.click(handle, opts)`
- `action.type(handle, text, opts)`
- `action.setValue(handle, value, opts)`
- `action.press(keys)`
- `action.select(handle, values)`
- `action.scroll(target, opts)`
- `action.drag(source, target, opts)`
- `action.hover(handle)`
- `action.focus(handle)`
- `action.invoke(handle, actionName)`

### 5.6 Events/waiting

- `wait.forElement(query, opts)`
- `wait.forText(text, opts)`
- `wait.forUrl(pattern)`
- `wait.forNetworkIdle(opts)`
- `wait.forDownload(opts)`
- `wait.forDialog(opts)`
- `events.next(filter, timeout)`

### 5.7 Network/devtools

- `network.subscribe(tabId, filters)`
- `network.getRequest(requestId)`
- `network.getResponseBody(requestId, opts)`
- `network.setInterception(rules)`
- `console.subscribe(tabId)`
- `performance.metrics(tabId)`

### 5.8 Storage

- `storage.cookies.get(domain, opts)`
- `storage.cookies.set(cookie)`
- `storage.localStorage.get(origin, keyPattern)`
- `storage.indexedDB.list(origin)`
- `storage.clear(origin, types)`

### 5.9 Files/downloads

- `downloads.list()`
- `downloads.wait(query)`
- `downloads.cancel(downloadId)`
- `files.setInput(fileInputHandle, paths)`
- `files.handleChooser(paths)`

### 5.10 Chrome UI

- `chrome.snapshot(opts)`
- `chrome.find(query)`
- `chrome.invoke(commandId, args)`
- `chrome.click(handle)`
- `chrome.setOmnibox(text)`
- `chrome.selectOmniboxSuggestion(index)`
- `chrome.handlePrompt(promptId, action, data)`

## 6. Data model

### 6.1 Element handle

```json
{
  "handle": "el:9f3a",
  "target": "page",
  "tabId": "tab:12",
  "frameId": "frame:main",
  "role": "button",
  "name": "Continue",
  "state": {
    "visible": true,
    "enabled": true,
    "focused": false
  },
  "bounds": { "x": 812, "y": 642, "w": 120, "h": 40 },
  "actions": ["click", "focus"]
}
```

### 6.2 Compact page snapshot

```json
{
  "tabId": "tab:12",
  "url": "https://example.com/signup",
  "title": "Sign up",
  "loadState": "network-idle",
  "focused": "el:email",
  "landmarks": [
    { "handle": "el:main", "role": "main", "name": "" }
  ],
  "interactive": [
    { "handle": "el:email", "role": "textbox", "name": "Email", "value": "" },
    { "handle": "el:submit", "role": "button", "name": "Create account", "enabled": true }
  ],
  "alerts": [],
  "modals": []
}
```

### 6.3 Event delta

```json
{
  "type": "dom.mutation",
  "tabId": "tab:12",
  "frameId": "frame:main",
  "changes": [
    { "op": "added", "handle": "el:error", "role": "alert", "name": "Email is required" }
  ]
}
```

## 7. Zero-token browser-use strategy

“Zero-token” means the browser does local indexing and returns only the minimum state needed.

Required mechanisms:

1. Stable handles for every browser/page object.
2. Query APIs instead of snapshots.
3. Delta streams instead of repeated reads.
4. Local semantic extraction for common page structures.
5. Local wait/assert helpers.
6. Local form filling and action selection helpers.
7. Token budgets on every method.
8. Never return full HTML, full screenshots, or full accessibility trees unless explicitly requested.
9. Default responses should be machine-actionable facts, not prose.

## 8. Safety and permission model

### 8.1 Local access security

- Bind control server to localhost or Unix socket only.
- Require per-session unguessable token.
- Token scoped to exact capabilities.
- User-visible indicator when active.
- Audit log of commands.
- Emergency stop.
- Expiring sessions.

### 8.2 Capability scopes

Examples:

- `tabs.read`
- `tabs.write`
- `page.read`
- `page.act`
- `network.read`
- `storage.read`
- `storage.write`
- `downloads.write`
- `files.upload`
- `clipboard.read`
- `clipboard.write`
- `chrome.act`
- `secrets.use`
- `destructive.confirmed`

### 8.3 Approval gates

Require explicit user approval for:

- Purchases or payments.
- Submitting orders.
- Sending emails/messages/posts.
- Deleting accounts/data/files.
- Changing passwords/security settings.
- Granting camera/mic/location permissions.
- Uploading potentially sensitive files.
- Revealing/exporting passwords, cookies, tokens, cards.
- Clearing history/profile data.
- Installing/enabling extensions.
- Any action classified as irreversible or externally visible.

## 9. Reliability requirements

- Every action returns success/failure plus postcondition evidence.
- Built-in retry only for safe idempotent actions.
- Element handles must survive minor DOM mutations when possible.
- If a handle is stale, return a requery hint.
- Actions should wait for stability before clicking/typing.
- Detect overlays and blocked clicks before acting.
- Timeout errors include current compact state.
- Deterministic selectors generated for debugging.
- Full event log export for repro.

## 10. Testing requirements

- Unit tests for protocol handlers.
- Integration tests against local HTML fixture pages.
- Cross-origin iframe tests.
- Shadow DOM tests.
- Dialog tests.
- File upload/download tests.
- Permission prompt tests.
- Browser chrome tests.
- Headless and visible mode tests.
- Stress test with heavy DOM mutation.
- Accessibility query conformance tests.
- Security tests for token/capability enforcement.
- Golden tests for compact snapshots.

## 11. Implementation notes for Zen/Firefox

Zen is Firefox-based, so the clean implementation likely combines:

1. Existing Firefox remote debugging / WebDriver BiDi where possible.
2. A privileged browser extension or internal module for browser chrome and Zen-specific UI.
3. A native messaging host or local socket bridge for Roshni/MCP integration.
4. Injected frame scripts for DOM/AX indexing.

Normal WebExtensions alone are not enough for “control everything.” They are fine for page-level actions but insufficient for full browser chrome, native prompts, profiles, password manager, and some privileged APIs.

## 12. MVP cut

Minimum version worth building:

1. Local authenticated socket.
2. Launch/attach to Zen.
3. Tabs/windows control.
4. Navigate/reload/back/forward.
5. DOM + AX querying by role/name/text/CSS.
6. Element actions: click/type/fill/select/scroll/press.
7. Dialog handling.
8. Download/file upload handling.
9. Console/network events.
10. Compact page snapshot and event deltas.
11. Headless/background mode.
12. Safety approval gates.

This alone replaces 80% of screenshot/OCR browser use.

## 13. Phase plan

### Phase 1: Page control bridge

- Local socket.
- Tab attach/navigate.
- Injected page runtime.
- AX/DOM querying.
- Basic actions.
- Wait helpers.
- Compact snapshots.

### Phase 2: Observability

- Console stream.
- Network stream.
- Downloads.
- Dialogs.
- Storage read/write.
- Performance metrics.

### Phase 3: Browser chrome control

- Zen UI/chrome semantic tree.
- Omnibox control.
- Menus/context menus.
- Permission prompts.
- Workspaces/split views/sidebar.

### Phase 4: Zero-token optimization

- Delta protocol.
- Local semantic extractors.
- Local form filler.
- Local action planner for common flows.
- Token budgets everywhere.

### Phase 5: Safety, polish, and public API

- Capability permissions.
- Audit logs.
- Human approval UX.
- Emergency stop.
- MCP adapter.
- Docs and examples.

## 14. Acceptance criteria

The system is successful when Roshni can:

- Log into a normal website with supplied credentials without screenshots.
- Fill and submit a multi-step form without moving the cursor.
- Handle popups, permission prompts, file uploads, and downloads.
- Debug a failing web page using console/network/performance data.
- Operate Zen tabs, workspaces, sidebars, and browser chrome.
- Run the same task headless and visible.
- Use less than 5% of the token budget compared to screenshot/OCR workflows.
- Pause for user approval on sensitive operations.
- Recover from navigation, DOM mutations, stale handles, and tab crashes.

## 15. The one-line product requirement

Give Roshni a first-class browser API: structured state in, safe native actions out, no screenshots unless explicitly requested.

---

## 16. Differentiators: make it better than existing browser automation

Existing browser tools mostly expose low-level mechanics: click this, type that, query DOM, take screenshot, inspect network. Zen Agent Bridge should go one layer higher: the browser should maintain a semantic operating model of the page and execute small plans locally. The model should only be consulted for judgment, ambiguity, and goals.

### 16.1 Browser-resident task VM

Add a tiny task execution runtime inside the bridge.

Instead of the model doing this:

1. snapshot page
2. find email field
3. click
4. type
5. snapshot
6. find password field
7. click
8. type
9. snapshot
10. find submit
11. click

The model sends:

```json
{
  "task": "login",
  "site": "current",
  "credentials": {
    "username": { "secretRef": "github.username" },
    "password": { "secretRef": "github.password" }
  },
  "success": {
    "urlNotContains": "/login",
    "visibleAny": ["Dashboard", "Account", "Sign out"]
  }
}
```

The browser locally resolves the fields, acts, waits, retries safe alternatives, and returns only the result.

Required primitives:

- `task.login`
- `task.search`
- `task.fillForm`
- `task.checkoutUntilPaymentGate`
- `task.downloadFile`
- `task.uploadFile`
- `task.extractTable`
- `task.paginateAndExtract`
- `task.findSetting`
- `task.changeSetting`
- `task.testUserFlow`
- `task.collectBugEvidence`

### 16.2 Page affordance graph

Maintain a local graph of what the user can do on the page.

Nodes:

- buttons
- links
- inputs
- forms
- menus
- tabs
- accordions
- dialogs
- tables
- list items
- cards
- repeated components
- browser chrome actions

Edges:

- opens
- submits
- filters
- sorts
- navigates
- expands
- controls
- labels
- describes
- belongsToForm
- causesNetworkRequest
- causesDialog
- changesRegion

Example query:

```json
{
  "method": "affordances.find",
  "params": {
    "intent": "continue signup",
    "risk": "safe"
  }
}
```

Return:

```json
{
  "candidates": [
    {
      "handle": "el:createAccount",
      "label": "Create account",
      "confidence": 0.94,
      "expectedEffect": "submit signup form",
      "risk": "external_account_creation",
      "requiresApproval": true
    }
  ]
}
```

This is much more efficient than asking the model to inspect a giant page representation.

### 16.3 Intent-to-action compiler

Let the browser compile common user intents into concrete actions locally.

Examples:

- “accept cookies” -> find cookie banner, prefer reject/manage-minimal when possible, click appropriate control.
- “close modal” -> find active modal/popover, try close button, Escape, backdrop, in safe order.
- “go to pricing” -> use nav links, buttons, footer links, internal search if necessary.
- “sort table by date” -> identify table header controls and activate date column.
- “download invoice” -> find invoice row/action, monitor download, return file handle.

API:

```json
intent.perform({
  "goal": "close any blocking modal",
  "constraints": { "safeOnly": true },
  "returnTrace": "compact"
})
```

### 16.4 Local assertions and postcondition checks

Every action should be paired with a local postcondition so the model does not need to re-read the page.

Example:

```json
action.click(el, {
  "expect": {
    "oneOf": [
      { "urlMatches": "/dashboard" },
      { "visibleText": "Welcome" },
      { "networkResponse": { "urlContains": "/login", "status": 200 } }
    ]
  }
})
```

Return only:

```json
{
  "ok": true,
  "matched": { "visibleText": "Welcome" },
  "newStateSummary": "Logged-in dashboard visible with 4 primary actions."
}
```

### 16.5 Self-healing selectors

Element handles should not just be DOM node IDs. Store multiple locator strategies:

- accessibility role/name
- label relationship
- CSS selector
- XPath
- nearby text
- form position
- bounding region
- stable attributes
- text embedding/local semantic label
- event listener signatures
- visual region fingerprint

If a handle goes stale, the browser should re-identify the target locally and report confidence.

API:

```json
handles.resolve("el:submit", { "allowHealing": true })
```

### 16.6 Semantic page memory

Maintain per-origin local memory of UI patterns, never raw secrets.

Examples:

- Login form structure for github.com.
- Where the “new issue” button usually is.
- Which cookie choice is privacy-preserving.
- Stable routes for settings/billing/downloads.
- Previously successful selectors.

This makes repeat visits dramatically cheaper.

API:

- `siteModel.get(origin)`
- `siteModel.updateFromTrace(trace)`
- `siteModel.forget(origin)`
- `siteModel.explain(origin)`

### 16.7 Site skills generated from traces

After a successful interaction, the bridge can compile a reusable deterministic site skill.

Example:

- `github.createIssue(repo, title, body)`
- `vercel.openDeployment(project)`
- `stripe.downloadInvoice(month)`

The skill should include:

- preconditions
- selectors
- fallback selectors
- network assertions
- postconditions
- approval gates
- fixture tests
- version/last verified date

This turns repeated browser work into near-zero-token procedure calls.

### 16.8 Local semantic compression

The bridge should compress state before sending it to the model.

Compression modes:

- `interactiveOnly`: only controls and forms.
- `changedOnly`: only deltas since last snapshot.
- `goalRelevant`: only nodes relevant to a provided goal.
- `errorsOnly`: validation errors, alerts, failed requests, console errors.
- `outlineOnly`: headings, landmarks, primary actions.
- `formSchema`: labels, input types, required/invalid state.
- `tableSchema`: columns, row count, pagination/sort controls.
- `commerceState`: cart summary, price, payment gate status.
- `authState`: login/logout/account indicators.

API:

```json
page.summarize({
  "goal": "find the billing invoice download button",
  "mode": "goalRelevant",
  "maxItems": 12,
  "maxChars": 1000
})
```

### 16.9 Local embeddings and retrieval

Use local embeddings or lightweight text similarity inside the browser bridge for matching UI labels and page regions.

The model should not need to receive every button to choose between:

- “Continue”
- “Next”
- “Proceed”
- “Create account”
- “Save and continue”

The bridge can rank them locally against the goal and return top candidates only.

Requirements:

- Optional local embedding model.
- No remote embedding calls by default.
- Per-page index over visible text, accessible names, labels, headings, routes, and metadata.
- Query returns compact candidates with confidence and evidence.

### 16.10 State diff as first-class primitive

The bridge should always know what changed after an action.

API:

```json
state.diff({
  "before": "snapshot:123",
  "after": "current",
  "focus": ["visibleText", "interactive", "url", "network", "errors"]
})
```

Return:

```json
{
  "urlChanged": false,
  "added": [
    { "role": "alert", "name": "Password is required" }
  ],
  "removed": [],
  "network": [
    { "method": "POST", "url": "/login", "status": 400 }
  ],
  "interpretation": "Form submission failed because password is missing."
}
```

### 16.11 Action simulation before acting

Before risky or ambiguous clicks, the bridge should estimate likely effects.

Signals:

- form action/method
- link target
- button type
- event listeners
- network route patterns
- text labels
- ARIA/menu relationship
- browser history/navigation prediction

API:

```json
action.preview(handle)
```

Return:

```json
{
  "expectedEffect": "submit payment form",
  "risk": "payment",
  "requiresApproval": true,
  "evidence": ["button text: Pay now", "form contains card fields"]
}
```

### 16.12 Reversible browsing transactions

For safe automation, support transactions where possible.

- Snapshot cookies/storage/history position before action.
- Execute action.
- If failed or undesired, roll back local browser state when safe.
- Never claim rollback for external side effects.

API:

```json
transaction.run({
  "steps": [...],
  "rollback": "localStateOnly",
  "stopBeforeExternalSideEffect": true
})
```

### 16.13 Shadow mode / observe-human-learn

Let the bridge observe a human completing a task once, then synthesize a reusable automation trace.

Requirements:

- Record semantic actions, not raw coordinates.
- Capture preconditions/postconditions.
- Generalize selectors.
- Redact typed secrets.
- Produce a replayable script.
- Ask user before saving a reusable skill.

This is a huge unlock: the user can show Zen once, then Roshni can do it forever.

### 16.14 Deterministic mini-agents in the browser

Implement small deterministic agents that do not call the model:

- modal closer
- cookie banner resolver
- form mapper
- pagination walker
- table extractor
- menu navigator
- download watcher
- login detector
- checkout/payment gate detector
- accessibility validator
- broken-link checker
- console/network error collector

The LLM becomes the supervisor, not the click monkey. exactly how it should be.

### 16.15 Goal-level API

The best API is not browser automation, it is goal execution.

Examples:

```json
goal.execute({
  "goal": "Find and download the latest invoice",
  "constraints": {
    "doNotPurchase": true,
    "doNotChangeSettings": true,
    "requireApprovalForExternalActions": true
  },
  "return": "downloadHandle"
})
```

```json
goal.execute({
  "goal": "Check whether this page has broken checkout flow",
  "constraints": {
    "stopBeforePayment": true,
    "testModeOnly": true
  },
  "return": "bugReport"
})
```

The bridge performs local exploration, uses compact page summaries only when ambiguous, and returns a trace plus outcome.

### 16.16 Browser-native bug report generation

For QA, the bridge should produce a complete bug report without the model manually inspecting everything.

Collect:

- repro steps as semantic actions
- URL history
- console errors
- failed requests
- DOM/AX diff at failure
- screenshots only if explicitly enabled
- relevant HTML snippets only around failing elements
- environment info
- performance timings

API:

```json
qa.runFlow({ steps, assertions }) -> bugReportHandle
```

### 16.17 Declarative extraction instead of scraping dumps

Let Roshni define the schema and let the browser do extraction locally.

```json
extract.structured({
  "schema": {
    "products": [
      {
        "name": "string",
        "price": "money",
        "rating": "number?",
        "url": "url"
      }
    ]
  },
  "source": "visibleRepeatedCards",
  "pagination": "auto"
})
```

Return just the JSON. No giant page dump.

### 16.18 Policy-aware automation

The bridge should classify action risk locally before the model acts.

Risk classes:

- `safe_read`
- `safe_local_change`
- `navigation`
- `form_submit_no_external_side_effect`
- `account_creation`
- `message_send`
- `purchase_or_payment`
- `security_sensitive`
- `destructive`
- `secret_exposure`

Every candidate action should include a risk class and approval requirement.

### 16.19 Handle-level provenance

Every returned fact should be explainable without sending huge context.

Example:

```json
{
  "fact": "User appears logged in",
  "confidence": 0.91,
  "evidence": [
    { "type": "visibleText", "value": "Account" },
    { "type": "button", "value": "Sign out" },
    { "type": "cookie", "value": "session present", "redacted": true }
  ]
}
```

This lets the model trust compact summaries.

### 16.20 Cross-browser protocol compatibility

Even though this is for Zen, design the protocol so adapters can support:

- Firefox/Zen privileged bridge
- Chrome DevTools Protocol
- WebDriver BiDi
- Playwright
- Safari WebKit remote automation

Zen can be the best implementation, but the Roshni-side API should be browser-independent.

### 16.21 Built-in benchmark suite

To prove “better than everything else,” benchmark against Playwright, Selenium, browser-use, and screenshot/OCR agents.

Metrics:

- tokens per task
- tool calls per task
- wall-clock time
- success rate
- recovery rate after DOM change
- flaky failure rate
- sensitive-action false positive/negative rate
- screenshot/OCR usage count
- average bytes returned to model

Canonical tasks:

- login
- search and filter
- fill multi-step form
- extract table across pagination
- download latest invoice
- upload file
- debug failed checkout before payment
- handle modal/cookie banner
- operate browser settings/chrome
- recover from changed selectors

Target:

- 10x fewer tokens than screenshot/OCR browser use.
- 3x fewer tool calls than Playwright-style automation.
- Higher success rate on changed UIs due to AX + semantic healing.
- Zero screenshots for normal forms/navigation/extraction.

## 17. Ultimate product shape

The endgame is not “Roshni controls Zen.”

The endgame is:

> Zen becomes an agent-native browser with a semantic operating system for the web.

The bridge exposes the web as typed, queryable, safe, evented state. Roshni gives goals and judgment. Zen handles mechanics, observation, retries, waiting, compression, and evidence.

That is how this becomes strictly better than normal browser automation, not just a cleaner version of it.


## Profile/data sharing with real Zen

A Roshni-controlled Zen fork should be able to reuse the user’s real Zen context when the user wants that: credentials, cookies, bookmarks, history, extensions, and preferences. The design must preserve profile integrity and user consent.

### Non-negotiable safety rule

Do not run two browser processes against the same live Zen/Firefox profile directory. Profiles contain SQLite databases and lock files. Shared live access can corrupt `places.sqlite`, `cookies.sqlite`, session state, extension storage, and credential metadata.

### Supported modes

1. **Existing-profile mode**
   - Launch Roshni Zen against the selected real Zen profile only if the profile is not locked.
   - Require explicit approval because this grants browser-level access to logged-in accounts.

2. **Clone-profile mode**
   - Copy the selected Zen profile into a Roshni-managed profile directory.
   - Preserve cookies, bookmarks, history, preferences, and encrypted login stores where compatible.
   - Default recommendation for “make it feel like my browser.”

3. **Sync-from-profile mode**
   - When real Zen is closed, import bookmarks/history/cookies into the Roshni profile.
   - Avoid writes back to the real profile unless the user opts into bidirectional sync.

4. **Ephemeral session import**
   - Copy only enough cookie/session state for one task run.
   - Delete the temporary profile after the task completes.

5. **Companion-extension mode**
   - If the user installs the bridge extension in their real Zen, use browser APIs to export bookmarks or open controlled tabs without raw profile copying.
   - This is the safest long-term route for live browser data because the real browser remains the sole owner of its profile.

### Data handling

- Bookmarks/history: use `places.sqlite` snapshots or browser-native APIs.
- Cookies/session: copy/import only when the source profile is closed, unless using a live companion extension.
- Passwords: never silently extract. Whole-profile clone may include `logins.json` and `key4.db`, but only with explicit consent and no plaintext export.
- Extensions: clone carefully. Extension storage can contain tokens.
- Preferences: clone allowlisted settings first; avoid carrying over unstable machine-specific paths.

### User experience

Roshni should expose a profile picker:

- Clean isolated profile
- Clone my Zen profile
- Use existing Zen profile when closed
- Temporary logged-in session
- Connect to my running Zen via companion extension

The default should be isolated or clone, not unsafe live sharing.
