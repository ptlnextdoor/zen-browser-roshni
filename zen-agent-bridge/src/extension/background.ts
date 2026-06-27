declare const browser: any;

type RpcRequest = { id?: string | number; method: string; params?: Record<string, unknown> };
type RpcResponse = { id?: string | number; ok: true; result: unknown } | { id?: string | number; ok: false; error: { code: string; message: string } };

const port = browser.runtime.connectNative('dev.roshni.zen_agent_bridge');
port.postMessage({ hello: 'zen-extension', version: 1 });

port.onMessage.addListener(async (request: RpcRequest) => {
  const response = await dispatch(request).catch((error: unknown): RpcResponse => ({
    id: request.id,
    ok: false,
    error: { code: 'EXTENSION_ERROR', message: String(error) },
  }));
  port.postMessage(response);
});

async function dispatch(request: RpcRequest): Promise<RpcResponse> {
  const params = request.params ?? {};
  switch (request.method) {
    case 'tabs.list': {
      const tabs = await browser.tabs.query({});
      return ok(request.id, tabs.map(compactTab));
    }
    case 'tabs.open': {
      const tab = await browser.tabs.create({ url: String(params.url ?? 'about:blank'), active: params.active !== false });
      return ok(request.id, compactTab(tab));
    }
    case 'tabs.activate': {
      const tab = await browser.tabs.update(Number(params.tabId), { active: true });
      return ok(request.id, compactTab(tab));
    }
    case 'page.snapshot':
      return ok(request.id, await runInTab(params, snapshotScript, params));
    case 'page.find':
      return ok(request.id, await runInTab(params, findScript, params));
    case 'page.click':
      return ok(request.id, await runInTab(params, clickScript, params));
    case 'page.type':
      return ok(request.id, await runInTab(params, typeScript, params));
    case 'page.extract':
      return ok(request.id, await runInTab(params, extractScript, params));
    default:
      return err(request.id, 'UNKNOWN_METHOD', `Unknown bridge method ${request.method}`);
  }
}

function compactTab(tab: any) {
  return { handle: `tab:${tab.id}`, id: tab.id, url: tab.url, title: tab.title, active: tab.active, pinned: tab.pinned, status: tab.status, windowId: tab.windowId };
}

async function runInTab(params: Record<string, unknown>, func: (...args: any[]) => unknown, arg: unknown): Promise<unknown> {
  const tabId = Number(params.tabId ?? (await browser.tabs.query({ active: true, currentWindow: true }))[0]?.id);
  const code = `${pageHelperSource()}\n(${func.toString()})(${JSON.stringify(arg)})`;
  if (browser.tabs?.executeScript) {
    const [result] = await browser.tabs.executeScript(tabId, { code });
    return result;
  }
  const [{ result }] = await browser.scripting.executeScript({ target: { tabId }, func: (source: string) => globalThis.eval(source), args: [code] });
  return result;
}

function pageHelperSource(): string {
  return `${resolveHandle.toString()}\n${accessibleName.toString()}\n${trim.toString()}\n${actionHints.toString()}`;
}

function ok(id: RpcRequest['id'], result: unknown): RpcResponse { return { id, ok: true, result }; }
function err(id: RpcRequest['id'], code: string, message: string): RpcResponse { return { id, ok: false, error: { code, message } }; }

function snapshotScript(raw: any) {
  const selector = 'a,button,input,textarea,select,[role],[tabindex],summary';
  const maxItems = Number(raw.maxItems ?? 80);
  const elements = Array.from(document.querySelectorAll(selector));
  const nodes = elements
    .filter((el: any) => el.offsetParent !== null || el === document.activeElement)
    .slice(0, maxItems)
    .map((el: any, index) => ({ handle: `el:${index}`, role: el.getAttribute('role') || el.tagName.toLowerCase(), name: accessibleName(el), value: el.value ?? null, disabled: Boolean(el.disabled), checked: Boolean(el.checked), href: el.href || null, text: trim(el.innerText || el.textContent || ''), actions: actionHints(el) }));
  (window as any).__zenAgentHandles = nodes.map((n: any) => elements[Number(n.handle.split(':')[1])]);
  return { url: location.href, title: document.title, activeElement: document.activeElement ? accessibleName(document.activeElement as any) : null, nodes };
}
function findScript(raw: any) {
  const query = String(raw.name ?? raw.text ?? '').toLowerCase();
  const role = raw.role ? String(raw.role).toLowerCase() : null;
  return snapshotScript({ maxItems: raw.maxItems ?? 200 }).nodes.filter((n: any) => (!role || n.role.toLowerCase() === role) && (!query || `${n.name} ${n.text}`.toLowerCase().includes(query)));
}
function clickScript(raw: any) { const el = resolveHandle(raw.handle); if (!el) throw new Error(`Unknown element handle ${raw.handle}`); (el as HTMLElement).click(); return { clicked: raw.handle }; }
function typeScript(raw: any) { const el = resolveHandle(raw.handle) as HTMLInputElement | HTMLTextAreaElement | null; if (!el) throw new Error(`Unknown element handle ${raw.handle}`); el.focus(); el.value = String(raw.text ?? ''); el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: String(raw.text ?? '') })); el.dispatchEvent(new Event('change', { bubbles: true })); return { typed: raw.handle, chars: String(raw.text ?? '').length }; }
function extractScript(raw: any) { return { title: document.title, headings: Array.from(document.querySelectorAll('h1,h2,h3')).slice(0, Number(raw.maxItems ?? 50)).map((h: any) => ({ level: h.tagName, text: trim(h.innerText) })), links: Array.from(document.links).slice(0, Number(raw.maxItems ?? 50)).map((a: any) => ({ text: trim(a.innerText), href: a.href })) }; }
function resolveHandle(handle: string) { const index = Number(String(handle).split(':')[1]); return (window as any).__zenAgentHandles?.[index] ?? null; }
function accessibleName(el: any) { return trim(el.getAttribute('aria-label') || el.labels?.[0]?.innerText || el.alt || el.placeholder || el.innerText || el.textContent || el.value || ''); }
function trim(s: string) { return String(s).replace(/\s+/g, ' ').trim().slice(0, 240); }
function actionHints(el: any) { const tag = el.tagName?.toLowerCase(); return [tag === 'input' || tag === 'textarea' ? 'type' : null, tag === 'select' ? 'select' : null, ['a', 'button', 'summary'].includes(tag) || el.onclick ? 'click' : null].filter(Boolean); }
