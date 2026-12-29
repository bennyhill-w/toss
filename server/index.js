import express from "express";
import { createServer } from "node:http";
import { Server } from "socket.io";
import {
  createSession,
  removeByLaptop,
  findByCode,
  findBySecret,
  findByLaptop,
  dropPhone,
} from "./sessions.js";
import { isBlocked, recordFailure } from "./limits.js";

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: "http://localhost:5173" },
  maxHttpBufferSize: 64 * 1024,
});

app.get("/health", (req, res) => res.send("ok"));

io.on("connection", (socket) => {
  console.log("connected:", socket.id);

  socket.on("session:create", (reply) => {
    if (typeof reply !== "function") return;
    const { code, secret, expiresAt } = createSession(socket.id);
    reply({ code, secret, expiresAt });
  });

  socket.on("session:join", (data, reply) => {
    if (typeof reply !== "function") return;
    const ip = socket.handshake.address;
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

  socket.on("session:approve", (allow) => {
    const s = findByLaptop(socket.id);
    if (!s || s.status !== "pending" || s.expiresAt <= Date.now()) return;
    if (allow === true) {
      s.status = "paired";
      io.to(s.phone).emit("session:approved");
    } else {
      io.to(s.phone).emit("session:rejected");
      removeByLaptop(socket.id);
    }
  });

  socket.on("disconnect", () => {
    const own = findByLaptop(socket.id);
    if (own?.phone) io.to(own.phone).emit("session:closed");
    removeByLaptop(socket.id);
    const s = dropPhone(socket.id);
    if (s) io.to(s.laptop).emit("phone:left");
  });
});

httpServer.listen(3000, () => console.log("Toss server on 3000"));
