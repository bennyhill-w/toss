import { randomInt, randomBytes, randomUUID } from "node:crypto";

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const TTL = 5 * 60 * 1000;
const sessions = new Map();

const makeCode = () =>
  Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join(
    "",
  );

export function findByCode(code) {
  for (const s of sessions.values()) {
    if (s.code === code && s.status === "waiting" && s.expiresAt > Date.now())
      return s;
  }
}

export function removeByLaptop(laptopId) {
  for (const [id, s] of sessions) {
    if (s.laptop === laptopId) sessions.delete(id);
  }
}

export function createSession(laptopId) {
  removeByLaptop(laptopId); // one session per laptop connection

  let code;
  do code = makeCode();
  while (findByCode(code));

  const session = {
    id: randomUUID(),
    code,
    secret: randomBytes(32).toString("base64url"),
    laptop: laptopId,
    phone: null,
    status: "waiting",
    expiresAt: Date.now() + TTL,
  };
  sessions.set(session.id, session);
  return session;
}

const open = (s) => s.status === "waiting" && s.expiresAt > Date.now();

export const findBySecret = (secret) =>
  [...sessions.values()].find((s) => s.secret === secret && open(s));

export const findByLaptop = (id) =>
  [...sessions.values()].find((s) => s.laptop === id);

export const findByPhone = (id) =>
  [...sessions.values()].find((s) => s.phone === id);

export function dropPhone(id) {
  for (const s of sessions.values()) {
    if (s.phone !== id) continue;
    s.phone = null;
    if (s.status === "pending") s.status = "waiting";
    return s;
  }
}
