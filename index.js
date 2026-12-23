const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const os = require("os");
const QRCode = require("qrcode");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.join(__dirname, "data");
const SAVE_FILE = path.join(DATA_DIR, "game-state.json");
app.use(express.static(path.join(__dirname, "public")));

const GAMES = {
  "five-second-rule": { name: "Christmas 5 Second Rule", tagline: "Three answers. Five seconds. No pressure. (Okay, a little.)", duration: 5, questions: [
    "Name THREE things you might find under an Australian Christmas tree.",
    "Name THREE foods you would never leave out in the Aussie summer sun.",
    "Name THREE Christmas movies you could watch every December.",
    "Name THREE things Santa might pack for an Australian beach holiday.",
    "Name THREE flavours of ice cream for Christmas dessert.",
    "Name THREE things that make a Christmas lunch run late.",
    "Name THREE Christmas songs everyone knows the chorus to.",
    "Name THREE things you might see at an Australian backyard barbecue.",
    "Name THREE presents that are difficult to wrap.",
    "Name THREE things reindeer would rather do in summer.",
    "Name THREE toppings you could put on a pavlova.",
    "Name THREE reasons someone might end up on the naughty list.",
    "Name THREE things you would take to the beach on Christmas Day.",
    "Name THREE Christmas foods that are better the next day.",
    "Name THREE things that make a house feel Christmassy.",
    "Name THREE places Santa could hide presents.",
    "Name THREE things you should not put in a Christmas cracker.",
    "Name THREE animals you might spot in an Australian Christmas scene.",
    "Name THREE excuses for sneaking a second dessert.",
    "Name THREE things that melt in the Australian summer.",
    "Name THREE Christmas decorations that use electricity.",
    "Name THREE things you might hear during Christmas lunch.",
    "Name THREE gifts that are hard to buy for someone who has everything.",
    "Name THREE things you would find in Santa's workshop.",
    "Name THREE ways to cool down on Christmas afternoon.",
    "Name THREE things that belong in a Christmas stocking.",
    "Name THREE things that could go wrong while cooking the turkey.",
    "Name THREE Christmas traditions families might have.",
    "Name THREE things you would not want to find in your Christmas pudding.",
    "Name THREE words that describe Christmas morning."
  ]},
  "family-feud": { name: "Christmas Family Feud", tagline: "Survey says… your family knows absolutely everything.", duration: 20, questions: [
    "Name something people forget to buy for Christmas lunch.",
    "Name a food that divides the family at Christmas.",
    "Name something you might find in a Christmas cracker.",
    "Name a reason someone arrives late to Christmas lunch.",
    "Name something Australians do on Christmas Day."
  ]},
  trivia: { name: "Christmas Trivia", tagline: "A little festive knowledge goes a long way.", duration: 15, questions: [
    "In the song, what did my true love give to me on the fifth day of Christmas?",
    "Which reindeer is famous for having a glowing red nose?",
    "What is the name of the snowman in the classic Christmas song?",
    "Which country is widely associated with the modern Christmas tree tradition?",
    "What is the first name of the boy in Home Alone?"
  ]},
  charades: { name: "Christmas Charades", tagline: "Less talking. More dramatic festive acting.", duration: 45, questions: [
    "Act out building a snowman.",
    "Act out Santa getting stuck in a chimney.",
    "Act out opening the present you absolutely did not want.",
    "Act out a reindeer taking flight.",
    "Act out trying to untangle Christmas lights.",
    "Act out eating far too much Christmas lunch."
  ]}
};

function newGame() {
  return { status: "lobby", id: null, name: null, phase: "lobby", round: 0, activePlayerId: null, question: null, questionIndex: null, questionStartedAt: null, duration: 5, turnOrder: [], turnIndex: -1, usedQuestions: [], lastResult: null };
}
function loadState() {
  try {
    if (fs.existsSync(SAVE_FILE)) {
      const saved = JSON.parse(fs.readFileSync(SAVE_FILE, "utf8"));
      return { players: Array.isArray(saved.players) ? saved.players : [], hostId: saved.hostId || null, game: { ...newGame(), ...(saved.game || {}) } };
    }
  } catch (error) { console.error("Could not load saved game:", error); }
  return { players: [], hostId: null, game: newGame() };
}
const state = loadState();
let players = state.players;
let hostId = state.hostId;
let game = state.game;
let turnTimer = null;
let nextTurnTimer = null;
let hostDisconnectTimer = null;

function removeDuplicateNames() {
  const seen = new Map();
  players.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  const unique = [];
  for (const player of players) {
    const key = String(player.name || "").trim().toLowerCase();
    if (!key) continue;
    if (!seen.has(key)) {
      player.name = String(player.name).trim();
      seen.set(key, player);
      unique.push(player);
    } else {
      const original = seen.get(key);
      original.score = Math.max(original.score || 0, player.score || 0);
      original.wins = Math.max(original.wins || 0, player.wins || 0);
      if (hostId === player.id) hostId = original.id;
      console.log("Removed duplicate saved profile:", player.name);
    }
  }
  players = unique;
  if (hostId && !players.some(p => p.id === hostId)) hostId = players[0]?.id || null;
}
removeDuplicateNames();
players.forEach(player => { player.online = false; });
// A process restart cannot resume an in-flight countdown. Pause safely until a player reconnects.
if (game.status === "playing") { game.phase = "paused"; game.activePlayerId = null; game.questionStartedAt = null; }

function saveState() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const temp = SAVE_FILE + ".tmp";
    fs.writeFileSync(temp, JSON.stringify({ players, hostId, game }, null, 2));
    fs.renameSync(temp, SAVE_FILE);
  } catch (error) { console.error("Failed to save game:", error); }
}
saveState();

function localIP() {
  for (const entries of Object.values(os.networkInterfaces())) {
    for (const item of entries || []) if (item.family === "IPv4" && !item.internal) return item.address;
  }
  return "localhost";
}
function publicPlayer(player) {
  const { token, ...safe } = player;
  return safe;
}
function publicState() {
  return { players: players.map(publicPlayer), hostId, game, games: Object.entries(GAMES).map(([id, value]) => ({ id, name: value.name, tagline: value.tagline, duration: value.duration })) };
}
function broadcast() { io.emit("state:update", publicState()); }
function findPlayer(socket) { return players.find(p => p.id === socket.data.playerId); }
function isHost(socket) { return Boolean(socket.data.playerId && socket.data.playerId === hostId); }
function requireHost(socket) {
  if (isHost(socket)) return true;
  socket.emit("action:error", "Only the current host can do that.");
  return false;
}
function onlinePlayers() {
  return players.filter(p => p.online).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
}
function clearTurnTimers() {
  if (turnTimer) clearTimeout(turnTimer);
  if (nextTurnTimer) clearTimeout(nextTurnTimer);
  turnTimer = null;
  nextTurnTimer = null;
}
function nextQuestion() {
  const bank = GAMES[game.id].questions;
  let available = bank.map((_, index) => index).filter(index => !game.usedQuestions.includes(index));
  if (!available.length) { game.usedQuestions = []; available = bank.map((_, index) => index); }
  const index = available[Math.floor(Math.random() * available.length)];
  game.usedQuestions.push(index);
  game.questionIndex = index;
  game.question = bank[index];
}
function startTurn() {
  clearTurnTimers();
  if (game.status !== "playing") return;
  if (!game.turnOrder.length) {
    game.phase = "paused"; game.activePlayerId = null; game.questionStartedAt = null;
    saveState(); broadcast(); return;
  }
  let found = null;
  for (let step = 1; step <= game.turnOrder.length; step++) {
    const index = (game.turnIndex + step) % game.turnOrder.length;
    const candidate = players.find(p => p.id === game.turnOrder[index]);
    if (candidate && candidate.online) { game.turnIndex = index; found = candidate; break; }
  }
  if (!found) {
    game.phase = "paused"; game.activePlayerId = null; game.questionStartedAt = null;
    saveState(); broadcast(); return;
  }
  game.activePlayerId = found.id;
  game.round += 1;
  game.phase = "question";
  game.lastResult = null;
  nextQuestion();
  game.questionStartedAt = Date.now();
  game.duration = GAMES[game.id].duration;
  saveState(); broadcast();
  turnTimer = setTimeout(() => {
    if (game.status !== "playing" || game.phase !== "question") return;
    game.phase = "judging"; game.questionStartedAt = null;
    saveState(); broadcast();
  }, game.duration * 1000);
}
function startSelectedGame(gameId) {
  clearTurnTimers();
  game = { ...newGame(), status: "playing", id: gameId, name: GAMES[gameId].name, phase: "question", round: 0, turnOrder: onlinePlayers().map(p => p.id), turnIndex: -1, duration: GAMES[gameId].duration };
  startTurn();
}
function scheduleHostFailover() {
  if (hostDisconnectTimer || !hostId || !onlinePlayers().length || players.find(p => p.id === hostId)?.online) return;
  hostDisconnectTimer = setTimeout(() => {
    hostDisconnectTimer = null;
    if (players.find(p => p.id === hostId)?.online) return;
    const replacement = onlinePlayers()[0];
    if (replacement) { hostId = replacement.id; saveState(); broadcast(); }
  }, 60000);
}
function attachPlayer(socket, player) {
  for (const other of io.sockets.sockets.values()) {
    if (other.id !== socket.id && other.data.playerId === player.id) { other.data.superseded = true; other.disconnect(true); }
  }
  player.online = true;
  player.lastSeen = Date.now();
  socket.data.playerId = player.id;
  if (player.id === hostId && hostDisconnectTimer) { clearTimeout(hostDisconnectTimer); hostDisconnectTimer = null; }
  socket.emit("player:joined", { player: publicPlayer(player), token: player.token });
  saveState(); broadcast();
  if (game.status === "playing" && game.phase === "paused" && onlinePlayers().length) startTurn();
}

app.get("/api/info", async (req, res) => {
  try {
    const ip = localIP();
    const joinUrl = "http://" + ip + ":" + PORT + "/join";
    res.json({ ip, port: PORT, joinUrl, qr: await QRCode.toDataURL(joinUrl) });
  } catch (error) { res.status(500).json({ error: "Could not generate the join QR code." }); }
});
app.get("/join", (req, res) => res.sendFile(path.join(__dirname, "public", "join.html")));
app.get("/host", (req, res) => res.redirect("/join"));
app.get("/games/:gameId", (req, res) => {
  if (!GAMES[req.params.gameId]) return res.status(404).send("Game not found");
  res.sendFile(path.join(__dirname, "public", "games", req.params.gameId + ".html"));
});

io.on("connection", socket => {
  socket.emit("state:update", publicState());
  socket.on("player:resume", token => {
    if (typeof token !== "string") return;
    const player = players.find(p => p.token === token);
    if (!player) return socket.emit("player:resume-failed");
    attachPlayer(socket, player);
  });
  socket.on("player:join", input => {
    const name = String(typeof input === "string" ? input : input?.name || "").trim().slice(0, 24);
    if (!name) return socket.emit("player:error", "Please enter a name.");
    if (players.some(p => p.name.trim().toLowerCase() === name.toLowerCase())) return socket.emit("player:error", '"' + name + '" is already in the party. Try a different name.');
    const player = { id: crypto.randomUUID(), token: crypto.randomBytes(32).toString("hex"), name, avatar: "🎄", team: null, score: 0, wins: 0, online: true, createdAt: Date.now(), lastSeen: Date.now() };
    players.push(player);
    if (game.status === "playing" && Array.isArray(game.turnOrder)) game.turnOrder.push(player.id);
    if (!hostId) hostId = player.id;
    attachPlayer(socket, player);
  });
  socket.on("host:transfer", ({ playerId } = {}) => {
    if (!requireHost(socket)) return;
    const target = players.find(p => p.id === playerId && p.online);
    if (!target) return socket.emit("action:error", "That player is not connected.");
    hostId = target.id; saveState(); broadcast();
  });
  socket.on("host:choose-game", ({ gameId } = {}) => {
    if (!requireHost(socket)) return;
    if (!GAMES[gameId]) return socket.emit("action:error", "That game is not available.");
    startSelectedGame(gameId);
  });
  socket.on("host:judge", ({ correct } = {}) => {
    if (!requireHost(socket) || game.phase !== "judging") return;
    const player = players.find(p => p.id === game.activePlayerId);
    if (!player) return;
    if (correct) { player.score += 1; player.wins = (player.wins || 0) + 1; }
    game.lastResult = { playerId: player.id, playerName: player.name, correct: Boolean(correct) };
    game.phase = "result";
    saveState(); broadcast();
    nextTurnTimer = setTimeout(startTurn, 1800);
  });
  socket.on("host:next-turn", () => { if (requireHost(socket) && game.status === "playing") startTurn(); });
  socket.on("host:return-lobby", () => {
    if (!requireHost(socket)) return;
    clearTurnTimers(); game = newGame(); saveState(); broadcast();
  });
  socket.on("host:score", ({ playerId, points } = {}) => {
    if (!requireHost(socket)) return;
    const player = players.find(p => p.id === playerId);
    if (!player || !Number.isInteger(points) || Math.abs(points) > 100) return;
    player.score = Math.max(0, player.score + points); saveState(); broadcast();
  });
  socket.on("host:reset-scores", () => {
    if (!requireHost(socket)) return;
    players.forEach(p => { p.score = 0; p.wins = 0; }); saveState(); broadcast();
  });
  socket.on("host:remove-player", ({ playerId } = {}) => {
    if (!requireHost(socket)) return;
    if (!playerId || playerId === hostId) return socket.emit("action:error", "You cannot remove the current host.");
    const target = players.find(p => p.id === playerId);
    if (!target) return socket.emit("action:error", "Player not found.");
    players = players.filter(p => p.id !== playerId);
    game.turnOrder = game.turnOrder.filter(id => id !== playerId);
    if (game.activePlayerId === playerId) { game.activePlayerId = null; game.phase = "paused"; clearTurnTimers(); }
    for (const client of io.sockets.sockets.values()) {
      if (client.data.playerId === playerId) { client.emit("player:removed"); client.data.superseded = true; client.disconnect(true); }
    }
    saveState(); broadcast();
    if (game.status === "playing" && game.phase === "paused" && onlinePlayers().length) startTurn();
  });
  socket.on("disconnect", () => {
    const player = findPlayer(socket);
    if (player && !socket.data.superseded) {
      player.online = false; player.lastSeen = Date.now(); saveState(); broadcast();
      if (player.id === hostId) scheduleHostFailover();
      if (game.status === "playing" && game.activePlayerId === player.id) {
        clearTurnTimers(); game.phase = "paused"; game.activePlayerId = null; saveState(); broadcast();
        if (onlinePlayers().length) nextTurnTimer = setTimeout(startTurn, 700);
      }
    }
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log("------------------------------------");
  console.log(" CHRISTMAS MINIGAME HUB");
  console.log("------------------------------------");
  console.log("Host: http://localhost:" + PORT);
  console.log("Network: http://" + localIP() + ":" + PORT);
  console.log("Saved state: " + SAVE_FILE);
  console.log("Current players: " + players.length);
  console.log("Current host: " + (hostId || "None yet"));
  console.log("------------------------------------");
});
