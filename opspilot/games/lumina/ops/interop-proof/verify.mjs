// Feeds a minted assertion to the realm's REAL verifier (staged portal.mjs).
// Usage: node verify.mjs <token> <METHOD> <path>
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const PORTAL = '/home/user/Pulse/opspilot/games/lumina/realm/portal.mjs';
const { portalVerifier } = await import(pathToFileURL(PORTAL).href);

const env = {
  AUTH_MODE: 'portal',
  PUBLIC_ORIGIN: 'https://portal.bvtech.org',
  PORTAL_ISSUER: 'bvtech-portal-staging',
  PORTAL_AUDIENCE: 'lumina-staging',
  PORTAL_PUBLIC_KEY: readFileSync(process.env.PUBKEY || 'gw_public.pem', 'utf8'),
};

const v = portalVerifier(env);
const [token, method = 'GET', url = '/arcade/lumina/ws'] = process.argv.slice(2);
const req = { method, url, headersDistinct: { 'x-vesper-assertion': [token] } };
const store = { consumeNonce: () => true };      // nonce store (true = first use)
const sub = v.subject(req, store);
console.log('subject ->', JSON.stringify(sub));
process.exit(sub ? 0 : 2);
