// Username checks retained from the Portal moderation module.
const harmful=[
 /f+[\W_]*u+[\W_]*c+[\W_]*k+/i, /s+[\W_]*h+[\W_]*i+[\W_]*t+/i,
 /b+[\W_]*i+[\W_]*t+[\W_]*c+[\W_]*h+/i, /c+[\W_]*u+[\W_]*n+[\W_]*t+/i,
 /n+[\W_]*[i1!]+[\W_]*g+[\W_]*g?[\W_]*[ae3]+[\W_]*r?/i,
 /f+[\W_]*a+[\W_]*g+[\W_]*g?[\W_]*o?[\W_]*t+/i,
 /r+[\W_]*e+[\W_]*t+[\W_]*a+[\W_]*r+[\W_]*d+/i,
 /k+[\W_]*[i1!]+[\W_]*l+[\W_]*l+[\W_]*\s*(?:y+[\W_]*o+[\W_]*u+|u+|y+[\W_]*r+)/i,
 /(?:https?:\/\/|www\.|\.com\b|\.gg\b|discord|telegram|snapchat|instagram|\b@\w+)/i,
 /\b(?:address|phone number|where do you live|what school|send pics|send photos|meet me irl)\b/i,
 /\b(?:sex|porn|nudes|suicide|self harm)\b/i,
 /\b(?:idiot|moron|stupid|hate you|loser|dumbass)\b/i
];
const map=Object.freeze({'0':'o','1':'i','3':'e','4':'a','5':'s','7':'t','@':'a','$':'s','!':'i'});
export function normalizeMessage(input){return String(input||'').normalize('NFKC').replace(/[\u200B-\u200F\uFEFF]/g,'').replace(/[013457@$!]/g,c=>map[c]||c).replace(/(.)\1{3,}/gu,'$1$1').slice(0,240);}
export function safeUsername(name){const n=normalizeMessage(name).toLowerCase().replace(/[^a-z]/g,'');if(n.startsWith('admin')||n.startsWith('moderator')||n.startsWith('support')||n.startsWith('bvtech')||n.startsWith('signal'))return false;return n.length>0&&!/f[v]+ck|sh[i1]t|n[i1]gg?[a4e3]r?|b[i1]tch/i.test(n)&&!harmful.some(rx=>rx.test(n));}
