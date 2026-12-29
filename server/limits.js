const hits = new Map();
const WINDOW = 10 * 60 * 1000;

export const isBlocked = (ip) => {
  const h = hits.get(ip);
  return Boolean(h && h.until > Date.now() && h.count >= 5);
};

export function recordFailure(ip) {
  const h = hits.get(ip);
  if (!h || h.until <= Date.now())
    hits.set(ip, { count: 1, until: Date.now() + WINDOW });
  else h.count++;
}
