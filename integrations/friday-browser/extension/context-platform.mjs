import {createHash} from './crypto-adapter.mjs';
// The unchanged context module hashes UTF-8 JSON. No Node Buffer polyfill or
// disk API is exposed; only the exact bytes required for this digest are used.
export const Buffer={from:text=>new TextEncoder().encode(text)};
export const digest=bytes=>createHash('sha256').update(new TextDecoder().decode(bytes)).digest('hex');
