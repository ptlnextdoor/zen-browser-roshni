#!/usr/bin/env node
import { callBridge } from './client.js';

const [method, rawParams = '{}'] = process.argv.slice(2);
if (!method) {
  console.error('usage: zen-agent-bridge-client <method> [json-params]');
  process.exit(2);
}
const params = JSON.parse(rawParams);
const response = await callBridge(method, params);
console.log(JSON.stringify(response, null, 2));
process.exit(response.ok ? 0 : 1);
