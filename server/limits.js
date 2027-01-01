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

const relay = new Map();
let day = "";
let today = 0;

export function allowRelay(ip) {
  const now = Date.now();
  const date = new Date().toISOString().slice(0, 10);
  if (date !== day) {
    day = date;
    today = 0;
  }

  let h = relay.get(ip);
  if (!h || h.until <= now) {
    h = { count: 0, until: now + 60 * 60 * 1000 };
    relay.set(ip, h);
  }
  if (h.count >= 30 || today >= 300) return false;
  h.count++;
  today++;
  return true;
}
