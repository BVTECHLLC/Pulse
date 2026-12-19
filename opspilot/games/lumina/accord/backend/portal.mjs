// Server-side only. The gateway signs single-use requests, never browser tokens.
import {createPublicKey,verify} from 'node:crypto';

const identifier = value => typeof value === 'string' && /^[!-~]{1,255}$/.test(value);
const unpack = part => JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.from(part,'base64url')));

export function portalVerifier(env) {
  if ((env.AUTH_MODE ?? 'local') === 'local') {
    if (env.AUTH_MODE === undefined && (env.PORTAL_PUBLIC_KEY || env.PORTAL_ISSUER || env.PORTAL_AUDIENCE))
      throw Error('Explicit mode required');
    return null;
  }
  const {PORTAL_ISSUER:issuer,PORTAL_AUDIENCE:audience,PORTAL_PUBLIC_KEY:pem} = env;
  if (env.AUTH_MODE !== 'portal' || !env.PUBLIC_ORIGIN?.startsWith('https://') ||
      !identifier(issuer) || !identifier(audience) || !pem ||
      !/^-----BEGIN PUBLIC KEY-----[A-Za-z0-9+/=\r\n]+-----END PUBLIC KEY-----\s*$/.test(pem))
    throw Error('Invalid portal configuration');
  const key = createPublicKey(pem);
  if (key.asymmetricKeyType !== 'ed25519') throw Error('Wrong key type');
  return {
    issuer,mode:'portal:'+issuer,
    subject(req,store) {
      const headers = req.headersDistinct['x-vesper-assertion'];
      if (headers?.length !== 1 || headers[0].length>3072 || req.url.includes('?')) return null;
      const parts = headers[0].split('.');
      if (parts.length!==3 || parts.some(x=>!/^[A-Za-z0-9_-]+$/.test(x))) return null;
      const [h,p,s] = parts;
      let claims;
      try {
        const sig = Buffer.from(s,'base64url');
        if (sig.length!==64 || sig.toString('base64url')!==s ||
            !verify(null,Buffer.from(h+'.'+p),key,sig)) return null;
        const header = unpack(h);
        if (!header || header.alg!=='EdDSA' || header.typ!=='vw-portal+jwt' || Object.keys(header).length!==2) return null;
        claims = unpack(p);
      } catch { return null; }
      if (!claims || typeof claims !== 'object' || Array.isArray(claims)) return null;
      const {iss,aud,sub,iat,exp,jti,method,path} = claims;
      const now = Date.now(), second = Math.floor(now/1000);
      if (iss!==issuer || aud!==audience || !identifier(sub) || method!==req.method || path!==req.url ||
          !Number.isSafeInteger(iat) || !Number.isSafeInteger(exp) ||
          iat>second+2 || exp<=second || exp<=iat || exp-iat>30 ||
          typeof jti!=='string' || !/^[A-Za-z0-9_-]{22,128}$/.test(jti)) return null;
      // A verified game inbox is never a Portal identity. Both the reserved
      // namespace and the purpose must be present in the signed proof.
      if (sub.startsWith('mail:') || Object.hasOwn(claims,'scope')) {
        if (claims.scope!=='lumina-mail' || !/^mail:[A-Za-z0-9_-]{22,128}$/.test(sub) ||
            method!=='POST' || path!==(env.BASE_PATH || '/arcade/lumina/')+'api/portal') return null;
      }
      return store.consumeNonce(issuer,jti,exp*1000,now) ? sub : null;
    }
  };
}

