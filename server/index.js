import express from "express";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { createSession, removeByLaptop } from "./sessions.js";

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: "http://localhost:5173" },
  maxHttpBufferSize: 64 * 1024,
});

app.get("/health", (req, res) => res.send("ok"));

io.on("connection", (socket) => {
  console.log("connected:", socket.id);
  socket.on("disconnect", () => console.log("left:", socket.id));
  
});

httpServer.listen(3000, () => console.log("Toss server on 3000"));