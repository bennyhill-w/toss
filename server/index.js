import express from "express";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { Server } from "socket.io";
import {
  createSession,
  removeByLaptop,
  findByCode,
  findBySecret,
  findByLaptop,
  findByPhone,
  dropPhone,
  issueTokens,
  detach,
  resume,
} from "./sessions.js";
import { allowRelay, isBlocked, recordFailure } from "./limits.js";
import { getIceServers } from "./turn.js";

const app = express();
const dist = fileURLToPath(new URL("../client/dist", import.meta.url));
app.use(express.static(dist));
app.get("/join", (req, res) => res.sendFile(join(dist, "index.html")));

const httpServer = createServer(app);
const io = new Server(httpServer, {
  maxHttpBufferSize: 64 * 1024,
});

app.get("/health", (req, res) => res.send("ok"));

io.on("connection", (socket) => {
  console.log("connected:", socket.id);

  socket.on("session:create", (reply) => {
    if (typeof reply !== "function") return;
    const old = findByLaptop(socket.id);
    if (old?.phone) io.to(old.phone).emit("session:closed");
    const { code, secret, expiresAt } = createSession(socket.id);
    reply({ code, secret, expiresIn: expiresAt - Date.now() });
  });

  socket.on("session:join", (data, reply) => {
    if (typeof reply !== "function") return;
    const ip =
      socket.handshake.headers["cf-connecting-ip"] ?? socket.handshake.address;
    if (isBlocked(ip))
      return reply({ error: "Too many tries. Wait 10 minutes." });

    const s =
      typeof data?.secret === "string"
        ? findBySecret(data.secret)
        : typeof data?.code === "string"
          ? findByCode(data.code.trim().toUpperCase())
          : undefined;

    if (!s) {
      recordFailure(ip);
      return reply({
        error: "That code didn't work. Get the current code from your laptop.",
      });
    }
    s.phone = socket.id;
    s.status = "pending";
    io.to(s.laptop).emit("session:request");
    reply({ ok: true });
  });

  socket.on("session:approve", (allow, reply) => {
    if (typeof reply !== "function") return;
    const s = findByLaptop(socket.id);
    if (!s || s.status !== "pending")
      return reply({ error: "No phone is waiting." });

    const expired = s.expiresAt <= Date.now();
    if (allow !== true || expired) {
      io.to(s.phone).emit(expired ? "session:closed" : "session:rejected");
      removeByLaptop(socket.id);
      return reply({ error: expired ? "Code expired." : "Rejected." });
    }
    s.status = "paired";
    const tokens = issueTokens(s);
    io.to(s.phone).emit("session:approved", tokens.phone);
    reply({ ok: true, token: tokens.laptop });
  });

  socket.on("session:resume", (token, reply) => {
    if (typeof reply !== "function") return;
    const found = typeof token === "string" && resume(token, socket.id);
    if (!found) return reply({ error: "Session ended" });
    const { s, role } = found;
    reply({ ok: true, role });
    if (s.laptop && s.phone) io.to(s.laptop).to(s.phone).emit("peer:ready");
  });

  socket.on("ice:get", async (reply) => {
    if (typeof reply !== "function") return;
    const own = findByLaptop(socket.id);
    const s = own ?? findByPhone(socket.id);
    const allowed = s?.status === "paired" || (own && s.status === "pending");
    if (!allowed) return reply({ error: "Not allowed" });
    const ip =
      socket.handshake.headers["cf-connecting-ip"] ?? socket.handshake.address;
    if (!allowRelay(ip)) return reply({ error: "Relay limit reached" });
    try {
      reply({ iceServers: await getIceServers() });
    } catch (e) {
      console.error(e.message);
      reply({ error: "Relay unavailable" });
    }
  });

  socket.on("signal", (data) => {
    const own = findByLaptop(socket.id);
    const s = own ?? findByPhone(socket.id);
    if (s?.status !== "paired") return;
    io.to(own ? s.phone : s.laptop).emit("signal", data);
  });

  socket.on("disconnect", () => {
    const away = detach(socket.id, (s) => {
      for (const id of [s.laptop, s.phone])
        if (id) io.to(id).emit("session:closed");
    });
    if (away) {
      const other = away.role === "laptop" ? away.s.phone : away.s.laptop;
      if (other) io.to(other).emit("peer:away");
      return;
    }
    const own = findByLaptop(socket.id);
    if (own?.phone) io.to(own.phone).emit("session:closed");
    removeByLaptop(socket.id);
    const s = dropPhone(socket.id);
    if (s) io.to(s.laptop).emit("phone:left");
  });
});

httpServer.listen(process.env.PORT || 3000, () =>
  console.log("Toss server on " + (process.env.PORT || 3000)),
);
