import { z } from 'zod';

export const JsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([z.string(), z.number(), z.boolean(), z.null(), z.array(JsonValueSchema), z.record(JsonValueSchema)]),
);
export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export const RpcRequestSchema = z.object({
  id: z.union([z.string(), z.number()]).optional(),
  method: z.string().min(1),
  params: z.record(JsonValueSchema).optional().default({}),
});
export type RpcRequest = z.infer<typeof RpcRequestSchema>;

export type RpcResponse =
  | { id?: string | number; ok: true; result: JsonValue }
  | { id?: string | number; ok: false; error: { code: string; message: string; details?: JsonValue } };

export type BridgeEvent = {
  type: 'tab.updated' | 'dom.delta' | 'console' | 'permission.request' | 'download.updated' | 'approval.required';
  at: string;
  payload: JsonValue;
};

export const ToolNames = [
  'browser.version',
  'tabs.list',
  'tabs.open',
  'tabs.activate',
  'page.snapshot',
  'page.find',
  'page.click',
  'page.type',
  'page.extract',
  'events.poll',
] as const;
export type ToolName = (typeof ToolNames)[number];

export function success(id: RpcRequest['id'], result: JsonValue): RpcResponse {
  return { id, ok: true, result };
}

export function failure(id: RpcRequest['id'], code: string, message: string, details?: JsonValue): RpcResponse {
  return { id, ok: false, error: { code, message, details } };
}
