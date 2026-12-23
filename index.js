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
  "family-feud": { name: "Christmas Family Feud", tagline: "Survey says… your family knows absolutely everything.", duration: 30, questions: [] },
  "how-jolly-are-you": { name: "How Jolly Are You?", tagline: "A festive little test of your Christmas spirit.", duration: 0, questions: [] },
  trivia: { name: "Christmas Trivia", tagline: "A little festive knowledge goes a long way.", duration: 15, questions: [
    "In the song, what did my true love give to me on the fifth day of Christmas?",
    "Which reindeer is famous for having a glowing red nose?",
    "What is the name of the snowman in the classic Christmas song?",
    "Which country is widely associated with the modern Christmas tree tradition?",
    "What is the first name of the boy in Home Alone?"
  ]}
};

const JOLLY_QUESTIONS = [{"points":1,"items":["You are wearing red or green today.","You have said “Merry Christmas” today.","You have been to a Christmas event.","You have eaten a candy cane this month.","You have played Christmas music today.","You have put up Christmas lights.","You have decorated a Christmas tree this year."]},{"points":2,"items":["You are wearing a Christmas accessory.","You have wrapped a present this month.","You have had hot cocoa this month.","You have hung up stockings this year.","You have a real Christmas tree.","You have an advent calendar this year.","You have watched a Christmas movie this week."]},{"points":3,"items":["You have baked cookies this month.","You love winter the best.","You love eggnog.","You have sent out holiday cards this year.","You have a photo of a Christmas tree.","You have attended a Christmas party.","You have a Christmas angel as your profile photo."]},{"points":5,"items":["You have dressed up as Santa or an elf.","You have visited a holiday market this year.","You know all the words to Jingle Bells.","You have made a list for Santa!","You have hosted a holiday party.","You have been on a Christmas train.","You have fulfilled a Christmas wish."]},{"points":10,"items":["You put the Christmas spirit in.","You are found on the reindeer's list.","You have enjoyed a Christmas meal this year.","You have dressed up in your holiday best.","You are a Christmas cookie connoisseur."]}];\n\nconst FEUD_BOARDS = [
{question:"Name something people forget to buy for Christmas lunch.",answers:[["Ice",24],["Prawns",18],["Dessert",14],["Drinks",12],["Bread",9],["Salad",7],["Sauces",6],["Crackers",4],["Batteries",3],["Serviettes",3]]},
{question:"Name a food that divides the family at Christmas.",answers:[["Pavlova",22],["Fruit cake",17],["Christmas pudding",15],["Ham",12],["Seafood",10],["Brussels sprouts",7],["Turkey",6],["Mince pies",4],["Potato salad",4],["Ambrosia",3]]},
{question:"Name something you might find in a Christmas cracker.",answers:[["Bad joke",25],["Paper hat",22],["Small toy",16],["Trivia",10],["Mini puzzle",8],["Keyring",6],["Whistle",5],["Notepad",3],["Plastic ring",3],["Confetti",2]]},
{question:"Name a reason someone arrives late to Christmas lunch.",answers:[["Traffic",24],["Getting ready",19],["Forgot something",14],["Kids weren't ready",12],["Stopped for ice",9],["Wrong address",7],["Pet escaped",5],["Work",4],["Car trouble",3],["Lost track of time",3]]},
{question:"Name something Australians do on Christmas Day.",answers:[["Eat a big lunch",23],["Swim",18],["Open presents",16],["Have a BBQ",12],["Go to the beach",10],["Watch cricket",7],["See family",5],["Play games",4],["Have a nap",3],["Eat pavlova",2]]},
{question:"Name something that melts on an Australian Christmas Day.",answers:[["Ice",24],["Ice cream",20],["Chocolate",16],["Cheese",10],["Pavlova",8],["Make-up",6],["Candles",5],["The kids",4],["Patience",4],["Chocolate Santa",3]]},
{question:"Name something you hear at Christmas lunch.",answers:[["Merry Christmas",22],["Kids shouting",18],["Grace",14],["The cricket",12],["Bad cracker joke",10],["Plates clattering",8],["Carols",6],["Where's the gravy?",4],["Dad snoring",3],["Laughter",3]]},
{question:"Name a present people pretend to like.",answers:[["Socks",22],["Perfume",17],["Novelty mug",14],["Gift card",12],["Chocolate",10],["Calendar",7],["Clothes",6],["Fruit cake",5],["Book",4],["Ornament",3]]},
{question:"Name something that causes Christmas Day arguments.",answers:[["Politics",22],["Cooking",17],["Air-con",14],["Where to sit",12],["Kids fighting",10],["Schedule",8],["Gift expectations",6],["Music",4],["Game rules",4],["Last prawn",3]]},
{question:"Name something Santa might need for an Australian summer.",answers:[["Sunscreen",22],["Thongs",18],["Sunglasses",15],["Fan",12],["Shorts",10],["Cold drink",8],["Surfboard",5],["Hat",4],["Insect repellent",3],["Beach towel",3]]}
];
function newGame() {
  return { status: "lobby", id: null, name: null, phase: "lobby", round: 0, activePlayerId: null, question: null, questionIndex: null, questionStartedAt: null, duration: 5, turnOrder: [], turnIndex: -1, usedQuestions: [], lastResult: null, revealedAnswers: [], feudQuestionNumber: 0 };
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
  return { jollyQuestions: JOLLY_QUESTIONS, players: players.map(publicPlayer), hostId, game: { ...game, feudAnswers: game.id === "family-feud" ? (FEUD_BOARDS[game.feudQuestionNumber || 0]?.answers || []).map(([text, points]) => ({text, points})) : [] }, games: Object.entries(GAMES).map(([id, value]) => ({ id, name: value.name, tagline: value.tagline, duration: value.duration })) };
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
  game.phase = "reading";
  game.lastResult = null;
  nextQuestion();
  game.questionStartedAt = null;
  game.duration = GAMES[game.id].duration;
  saveState(); broadcast();
}
function startSelectedGame(gameId) {
  clearTurnTimers();
  game = { ...newGame(), status: "playing", id: gameId, name: GAMES[gameId].name, phase: "question", round: 0, turnOrder: onlinePlayers().map(p => p.id), turnIndex: -1, duration: GAMES[gameId].duration };
  if (gameId === "how-jolly-are-you") {\n    game.phase = "jolly"; game.jollySubmitted = []; game.jollyScores = {}; game.activePlayerId = null; game.question = "How Jolly Are You?"; saveState(); broadcast(); return;\n  }\n  if (gameId === "family-feud") {
    game.feudQuestionNumber = 0; game.revealedAnswers = [];
    const first = onlinePlayers()[0];
    if (first) { game.activePlayerId=first.id; game.turnIndex=game.turnOrder.indexOf(first.id); game.round=1; game.phase="reading"; game.question=FEUD_BOARDS[0].question; game.duration=30; saveState(); broadcast(); }
    else startTurn();
  } else startTurn();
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
  socket.on("player:edit-profile", ({ name, avatar } = {}) => {
    const player = findPlayer(socket);
    if (!player) return socket.emit("action:error", "Reconnect before editing your profile.");
    const nextName = String(name || "").trim().slice(0, 24);
    const allowedAvatars = ["🎄","🎅","🤶","🦌","⛄","❄️","🎁","🔔","⭐","🍪","🧦","🛷","🐧","🐨","🦘","🍉","🦩","🐶","🐱","🦊","🐻","🐸","🦄","👑"];
    if (!nextName) return socket.emit("action:error", "Your name cannot be empty.");
    if (players.some(p => p.id !== player.id && p.name.trim().toLowerCase() === nextName.toLowerCase())) return socket.emit("action:error", '"' + nextName + '" is already taken. Try another name.');
    if (typeof avatar !== "string" || !allowedAvatars.includes(avatar)) return socket.emit("action:error", "Choose one of the available avatars.");
    player.name = nextName; player.avatar = avatar;
    saveState(); broadcast(); socket.emit("profile:saved");
  });
  socket.on("player:jolly-submit", ({ answers } = {}) => {\n    if (game.status !== "playing" || game.id !== "how-jolly-are-you") return;\n    const player = findPlayer(socket); if (!player) return socket.emit("action:error", "Reconnect before submitting.");\n    game.jollySubmitted = game.jollySubmitted || []; if (game.jollySubmitted.includes(player.id)) return socket.emit("action:error", "You have already submitted your jolly score.");\n    if (!Array.isArray(answers) || answers.length !== JOLLY_QUESTIONS.reduce((n, group) => n + group.items.length, 0) || answers.some(value => typeof value !== "boolean")) return socket.emit("action:error", "Please answer every statement before submitting.");\n    let total = 0, cursor = 0; for (const group of JOLLY_QUESTIONS) for (const item of group.items) { if (answers[cursor++]) total += group.points; }\n    game.jollySubmitted.push(player.id); game.jollyScores = game.jollyScores || {}; game.jollyScores[player.id] = total; player.score += total;\n    saveState(); broadcast(); socket.emit("jolly:submitted", { points: total });\n  });\n  socket.on("host:transfer", ({ playerId } = {}) => {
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
  socket.on("host:start-timer", () => {
    if (!requireHost(socket) || game.id !== "five-second-rule" || !["reading","judging"].includes(game.phase)) return;
    clearTurnTimers(); game.phase="question"; game.questionStartedAt=Date.now(); game.duration=GAMES[game.id].duration;
    saveState(); broadcast();
    turnTimer=setTimeout(()=>{if(game.status==="playing"&&game.phase==="question"){game.phase="judging";game.questionStartedAt=null;saveState();broadcast();}},game.duration*1000);
  });
  socket.on("host:reset-timer", () => {
    if (!requireHost(socket) || game.id !== "five-second-rule" || !["reading","question","judging"].includes(game.phase)) return;
    clearTurnTimers(); game.phase="question"; game.questionStartedAt=Date.now(); game.duration=GAMES[game.id].duration;
    saveState(); broadcast();
    turnTimer=setTimeout(()=>{if(game.status==="playing"&&game.phase==="question"){game.phase="judging";game.questionStartedAt=null;saveState();broadcast();}},game.duration*1000);
  });
  socket.on("host:feud-reveal", ({answerIndex}={}) => {
    if(!requireHost(socket)||game.id!=="family-feud"||!Number.isInteger(answerIndex))return;
    const answers=FEUD_BOARDS[game.feudQuestionNumber||0].answers;
    if(answerIndex<0||answerIndex>=10||game.revealedAnswers.includes(answerIndex))return;
    game.revealedAnswers.push(answerIndex);const player=players.find(p=>p.id===game.activePlayerId);
    if(player)player.score+=answers[answerIndex][1];saveState();broadcast();
  });
  socket.on("host:feud-pass", () => {
    if(!requireHost(socket)||game.id!=="family-feud")return;clearTurnTimers();
    const order=game.turnOrder||[];let found=null;
    for(let step=1;step<=order.length;step++){const index=(game.turnIndex+step)%order.length;const candidate=players.find(p=>p.id===order[index]&&p.online);if(candidate){game.turnIndex=index;found=candidate;break;}}
    game.activePlayerId=found?.id||null;game.phase=found?"reading":"paused";game.questionStartedAt=null;if(found)game.round++;saveState();broadcast();
  });
  socket.on("host:feud-next-question", () => {
    if(!requireHost(socket)||game.id!=="family-feud")return;clearTurnTimers();const next=(game.feudQuestionNumber||0)+1;
    if(next>=10){game.phase="complete";game.activePlayerId=null;game.questionStartedAt=null;saveState();broadcast();return;}
    game.feudQuestionNumber=next;game.revealedAnswers=[];game.question=FEUD_BOARDS[next].question;game.phase="reading";game.questionStartedAt=null;
    const order=game.turnOrder||[];let nextPlayer=null;
    for(let step=1;step<=order.length;step++){const index=(game.turnIndex+step)%order.length;const candidate=players.find(p=>p.id===order[index]&&p.online);if(candidate){game.turnIndex=index;nextPlayer=candidate;break;}}
    game.activePlayerId=nextPlayer?.id||null;
    saveState();broadcast();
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
  socket.on("host:next-turn", () => { if (requireHost(socket) && game.status === "playing" && game.id !== "family-feud") startTurn(); });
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
