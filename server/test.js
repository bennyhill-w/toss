import { io } from "socket.io-client";
const url = "http://localhost:3000";
const laptop = io(url);
const phone = io(url);

laptop.emit("session:create", ({ code }) => {
  phone.emit("session:join", { code: "000000" }, console.log);
  phone.emit("session:join", { code }, console.log);
});
laptop.on("session:request", () =>
  laptop.emit("session:approve", true, console.log),
);
phone.on("session:approved", () => {
  console.log("PAIRED");
  laptop.close();
  phone.close();
});
