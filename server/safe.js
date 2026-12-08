// Name blocklist: offensive/crude token names are masked in the UI, brief and recordings.
// Keep in sync with public/app.js (same pattern).
export const BAD = /n[i1!]gg|fagg|retard|kike|chink|spic\b|tranny|rape|nazi|hitler|turd|\bcock\b|\bdick\b|pussy|cunt|shit|fuck|porn|nude|slut|whore|bitch|\bpenis\b|\bass\b|\.ass\b|\barse|\banal\b|\bsex|\btits?\b|\bcum\b|\bhoe\b|\bboob/i;
export const maskName = (s) => (BAD.test(s || '') ? '[name hidden]' : s);
export const maskSym = (s) => (BAD.test(s || '') ? '???' : s);
