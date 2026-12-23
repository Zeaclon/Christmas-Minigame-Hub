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
    "Name THREE words that describe Christmas morning.",
    "Name THREE people you might see at Christmas dinner.",
    "Name THREE holiday greetings.",
    "Name THREE things you do on Christmas Day.",
    "Name THREE things you do on Christmas Eve.",
    "Name THREE things Santa might say.",
    "Name THREE Christmas dinner side dishes.",
    "Name THREE things on your Christmas wishlist.",
    "Name THREE holiday desserts.",
    "Name THREE gifts you would not want to receive.",
    "Name THREE places you might go for the holidays.",
    "Name THREE things you need to wrap presents.",
    "Name THREE things you put on a Christmas tree.",
    "Name THREE things you might find in a Nativity scene.",
    "Name THREE types of Christmas ornaments.",
    "Name THREE Christmas foods you always want seconds of.",
    "Name THREE words that rhyme with “merry”.",
    "Name THREE things that make Christmas special."
  ]},
  "family-feud": { name: "Christmas Family Feud", tagline: "Survey says… your family knows absolutely everything.", duration: 30, questions: [] },
  "christmas-scattergories": { name: "Christmas Scattergories", tagline: "One letter. Ten categories. Think fast.", duration: 60, questions: [] },
  "how-jolly-are-you": { name: "How Jolly Are You?", tagline: "A festive little test of your Christmas spirit.", duration: 0, questions: [] },
  trivia: { name: "Christmas Trivia", tagline: "A little festive knowledge goes a long way.", duration: 15, questions: [
    "In the song, what did my true love give to me on the fifth day of Christmas?",
    "Which reindeer is famous for having a glowing red nose?",
    "What is the name of the snowman in the classic Christmas song?",
    "Which country is widely associated with the modern Christmas tree tradition?",
    "What is the first name of the boy in Home Alone?"
  ]}
};

const SCATTER_CATEGORIES = [
  "A Christmas character",
  "A Christmas food",
  "A Christmas song or carol",
  "A Christmas decoration",
  "A Christmas present",
  "Something Santa wears",
  "A place you might visit at Christmas",
  "Something found in a stocking",
  "A Christmas movie",
  "A word that describes Christmas"
];
const SCATTER_LETTERS = "ABCDEFGHIJKLMNOPRSTUVWY".split("");
function scoreScattergories() {
  const results = {};
  for (const player of players) {
    const answers = game.scatterAnswers?.[player.id] || [];
    results[player.id] = SCATTER_CATEGORIES.map((category, index) => {
      const answer = String(answers[index] || "").trim();
      const normalized = answer.toLocaleUpperCase();
      const valid = normalized.startsWith(game.scatterLetter || "");
      const points = valid ? normalized.split(/\s+/).filter(word => word.replace(/^[^A-Z]+/, "").startsWith(game.scatterLetter)).length : 0;
      return { category, answer, scored: valid && points > 0, points };
    });
  }
  game.scatterResults = results;
  for (const player of players) {
    const total = (results[player.id] || []).reduce((sum, item) => sum + item.points, 0);
    player.score += total;
  }
}

const JOLLY_QUESTIONS = [{"points":1,"items":["You are wearing red or green today.","You have said “Merry Christmas” today.","You have been to a Christmas event.","You have eaten a candy cane this month.","You have played Christmas music today.","You have put up Christmas lights.","You have decorated a Christmas tree this year."]},{"points":2,"items":["You are wearing a Christmas accessory.","You have wrapped a present this month.","You have had hot cocoa this month.","You have hung up stockings this year.","You have a real Christmas tree.","You have an advent calendar this year.","You have watched a Christmas movie this week."]},{"points":3,"items":["You have baked cookies this month.","You love winter the best.","You love eggnog.","You have sent out holiday cards this year.","You have a photo of a Christmas tree.","You have attended a Christmas party.","You have a Christmas angel as your profile photo."]},{"points":5,"items":["You have dressed up as Santa or an elf.","You have visited a holiday market this year.","You know all the words to Jingle Bells.","You have made a list for Santa!","You have hosted a holiday party.","You have been on a Christmas train.","You have fulfilled a Christmas wish."]},{"points":10,"items":["You put the Christmas spirit in.","You are found on the reindeer's list.","You have enjoyed a Christmas meal this year.","You have dressed up in your holiday best.","You are a Christmas cookie connoisseur."]}];

const FEUD_BOARDS = [{"category":"Easy Christmas Family Feud Questions for Kids","question":"Name something kids leave out on Christmas Eve for Santa or his reindeer.","answers":[["Cookies",40],["Milk",28],["Carrots",16],["A note",6],["Oats",4]]},{"category":"Easy Christmas Family Feud Questions for Kids","question":"Name something you'd find in a Christmas stocking.","answers":[["Candy",35],["Small toys",22],["An orange",12],["Socks",8],["Coal",7],["Gift cards",6]]},{"category":"Easy Christmas Family Feud Questions for Kids","question":"Name one of Santa's reindeer.","answers":[["Rudolph",40],["Dasher",16],["Blitzen",12],["Comet",10],["Prancer",8],["Dancer",6]]},{"category":"Easy Christmas Family Feud Questions for Kids","question":"Name something kids love to do outdoors over Christmas break.","answers":[["Build a snowman",36],["Sledding",26],["Snowball fight",16],["Ice skating",9],["Snow angels",6]]},{"category":"Easy Christmas Family Feud Questions for Kids","question":"Name a color you see everywhere at Christmas.","answers":[["Red",45],["Green",32],["Gold",9],["White",6],["Silver",4]]},{"category":"Easy Christmas Family Feud Questions for Kids","question":"Name something that goes on top of a Christmas tree.","answers":[["Star",52],["Angel",30],["Bow",6],["Snowflake",4],["Santa hat",3]]},{"category":"Easy Christmas Family Feud Questions for Kids","question":"Name a job Santa's elves do at the North Pole.","answers":[["Make toys",45],["Wrap presents",20],["Feed the reindeer",12],["Check the list",8],["Load the sleigh",6]]},{"category":"Easy Christmas Family Feud Questions for Kids","question":"Name an animal you think of at Christmas.","answers":[["Reindeer",48],["Polar bear",14],["Penguin",10],["Donkey",8],["Puppy",6],["Sheep",4]]},{"category":"Easy Christmas Family Feud Questions for Kids","question":"Name a shape people cut Christmas cookies into.","answers":[["Star",28],["Tree",26],["Gingerbread man",18],["Snowman",12],["Candy cane",8],["Bell",4]]},{"category":"Easy Christmas Family Feud Questions for Kids","question":"Name something kids write in a letter to Santa.","answers":[["Toys they want",40],["That they've been good",22],["A thank-you",12],["Questions about the reindeer",8],["Their age",6],["A drawing",5]]},{"category":"Christmas Traditions Family Feud Questions","question":"Name something families do on Christmas Eve.","answers":[["Open one present",28],["Go to church",22],["Watch a holiday movie",16],["Leave out cookies",12],["Eat a big dinner",9],["Put on new pajamas",6]]},{"category":"Christmas Traditions Family Feud Questions","question":"Name something people hang up to decorate their house for Christmas.","answers":[["Lights",40],["Wreath",22],["Stockings",14],["Garland",9],["Mistletoe",6]]},{"category":"Christmas Traditions Family Feud Questions","question":"Name something you'd see on a Christmas tree besides the lights.","answers":[["Ornaments",42],["Tinsel",20],["Garland",14],["Candy canes",10],["Popcorn strings",6],["Ribbon",4]]},{"category":"Christmas Traditions Family Feud Questions","question":"Name something people give their neighbors at Christmas.","answers":[["Cookies",35],["Cards",25],["Candy",12],["Homemade bread",8],["A poinsettia",6],["An ornament",4]]},{"category":"Christmas Traditions Family Feud Questions","question":"Name something people wait in a long line for during the Christmas season.","answers":[["Photos with Santa",30],["Checkout at the store",28],["The post office",16],["A light display",8],["Ice skating",6],["Returns",5]]},{"category":"Christmas Traditions Family Feud Questions","question":"Name something people do at a Christmas party.","answers":[["Exchange gifts",30],["Eat",24],["Sing carols",14],["Play games",12],["Ugly sweater contest",8],["Dance",5]]},{"category":"Christmas Traditions Family Feud Questions","question":"Name something people do with a Christmas gift they don't like.","answers":[["Fake a smile",35],["Return it",30],["Regift it",16],["Donate it",8],["Say thank you",5]]},{"category":"Christmas Traditions Family Feud Questions","question":"Name a game families play together at Christmas.","answers":[["White elephant",30],["Charades",22],["Monopoly",14],["Uno",12],["Trivia",8],["Pictionary",6]]},{"category":"Christmas Traditions Family Feud Questions","question":"Name something people do on Christmas morning before opening presents.","answers":[["Make coffee",28],["Take pictures",20],["Eat breakfast",18],["Dig through stockings",14],["Wake up Mom and Dad",8],["Read the Nativity story",4]]},{"category":"Christmas Traditions Family Feud Questions","question":"Name a figure you'd find in a Christmas Nativity scene.","answers":[["Baby Jesus",35],["Mary",25],["Joseph",14],["Wise men",10],["Shepherds",6],["Angel",4]]},{"category":"Christmas Food and Treats Family Feud Questions","question":"Name a main dish people serve for Christmas dinner.","answers":[["Ham",40],["Turkey",32],["Prime rib",12],["Lasagna",6],["Goose",4]]},{"category":"Christmas Food and Treats Family Feud Questions","question":"Name a kind of Christmas cookie.","answers":[["Sugar",30],["Gingerbread",26],["Snickerdoodle",12],["Peanut butter blossom",10],["Shortbread",8],["Spritz",6]]},{"category":"Christmas Food and Treats Family Feud Questions","question":"Name a drink people sip on Christmas.","answers":[["Hot chocolate",35],["Eggnog",28],["Coffee",10],["Apple cider",9],["Mulled wine",6],["Peppermint mocha",4]]},{"category":"Christmas Food and Treats Family Feud Questions","question":"Name a Christmas dessert that isn't a cookie.","answers":[["Pie",30],["Fruitcake",18],["Cheesecake",14],["Yule log",12],["Fudge",10],["Bread pudding",5]]},{"category":"Christmas Food and Treats Family Feud Questions","question":"Name a side dish on the table at Christmas dinner.","answers":[["Mashed potatoes",38],["Green bean casserole",18],["Stuffing",14],["Mac and cheese",10],["Rolls",8],["Sweet potatoes",5]]},{"category":"Christmas Food and Treats Family Feud Questions","question":"Name a sweet treat you'd find in a dish on the coffee table at Christmas.","answers":[["Candy canes",35],["Chocolate",22],["M&M's",12],["Peppermint bark",10],["Ribbon candy",8],["Nuts",5]]},{"category":"Christmas Food and Treats Family Feud Questions","question":"Name something you'd stick on a gingerbread house at Christmas.","answers":[["Icing",38],["Gumdrops",22],["Candy canes",14],["Sprinkles",10],["M&M's",6],["Pretzels",4]]},{"category":"Christmas Food and Treats Family Feud Questions","question":"Name a food people eat on Christmas morning.","answers":[["Cinnamon rolls",35],["Pancakes",18],["Eggs",14],["Bacon",10],["Breakfast casserole",8],["Waffles",5]]},{"category":"Christmas Food and Treats Family Feud Questions","question":"Name a topping for hot cocoa on a cold Christmas night.","answers":[["Marshmallows",50],["Whipped cream",30],["Peppermint stick",6],["Sprinkles",4],["Chocolate shavings",3]]},{"category":"Christmas Food and Treats Family Feud Questions","question":"Name a snack people put out at a Christmas party.","answers":[["Chips and dip",25],["Cheese and crackers",22],["Veggie tray",15],["Meatballs",12],["Shrimp cocktail",10],["Pigs in a blanket",6]]},{"category":"Santa and the North Pole Family Feud Questions","question":"Name something Santa wears on Christmas Eve.","answers":[["Red suit",40],["Hat",22],["Black boots",16],["Belt",8],["Glasses",6],["Mittens",4]]},{"category":"Santa and the North Pole Family Feud Questions","question":"Name a way Santa gets into a house that has no chimney.","answers":[["Front door",30],["Magic key",25],["Window",18],["Back door",10],["Garage",8],["Doggy door",4]]},{"category":"Santa and the North Pole Family Feud Questions","question":"Name something Mrs. Claus does at the North Pole.","answers":[["Bakes cookies",40],["Takes care of Santa",18],["Helps the elves",14],["Knits",10],["Feeds the reindeer",8],["Checks the list",4]]},{"category":"Santa and the North Pole Family Feud Questions","question":"Name something that would put a kid on Santa's naughty list.","answers":[["Fighting with siblings",28],["Lying",22],["Not listening",16],["Being rude",12],["Not sharing",8],["Peeking at presents",6]]},{"category":"Santa and the North Pole Family Feud Questions","question":"Name something you'd see if you visited Santa at the North Pole.","answers":[["The workshop",35],["Elves",22],["Reindeer",16],["Snow",10],["Polar bears",8],["Igloos",4]]},{"category":"Santa and the North Pole Family Feud Questions","question":"Name a reason Santa might be running late on Christmas Eve.","answers":[["Bad weather",30],["Too many cookies",22],["Sleigh broke down",14],["A reindeer got sick",12],["Stuck in a chimney",10],["Lost his list",5]]},{"category":"Santa and the North Pole Family Feud Questions","question":"Name something Santa says.","answers":[["Ho ho ho",58],["Merry Christmas",24],["Have you been good?",6],["On, Dasher!",5],["What do you want for Christmas?",3]]},{"category":"Santa and the North Pole Family Feud Questions","question":"Name a place where kids can visit Santa before Christmas.","answers":[["The mall",55],["A department store",12],["A parade",10],["Church",7],["School",5],["A tree farm",3]]},{"category":"Christmas Movies and Songs Family Feud Questions","question":"Name a holiday movie people watch every December.","answers":[["Home Alone",30],["Elf",22],["A Christmas Story",16],["Christmas Vacation",12],["The Grinch",8],["The Polar Express",6]]},{"category":"Christmas Movies and Songs Family Feud Questions","question":"Name a song carolers sing door to door during the holidays.","answers":[["Jingle Bells",35],["Silent Night",18],["Deck the Halls",14],["We Wish You a Merry Christmas",12],["Rudolph the Red-Nosed Reindeer",8],["Joy to the World",5]]},{"category":"Christmas Movies and Songs Family Feud Questions","question":"Name something the Grinch steals from Whoville on Christmas Eve.","answers":[["Presents",40],["The tree",22],["The roast beast",14],["Stockings",10],["Ornaments",6],["Candy canes",4]]},{"category":"Christmas Movies and Songs Family Feud Questions","question":"In the Christmas movie Home Alone, name a trap Kevin sets for the burglars.","answers":[["Paint cans",28],["Hot doorknob",22],["Blowtorch",14],["Falling iron",12],["Ornaments on the floor",8],["Tar and nails",6]]},{"category":"Christmas Movies and Songs Family Feud Questions","question":"Name a famous singer of a Christmas song.","answers":[["Mariah Carey",40],["Bing Crosby",18],["Michael Bublé",12],["Elvis",10],["Nat King Cole",8],["Burl Ives",5]]},{"category":"Christmas Movies and Songs Family Feud Questions","question":"Name something Frosty the Snowman has.","answers":[["Top hat",30],["Corncob pipe",26],["Button nose",16],["Coal eyes",10],["Broom",6],["Scarf",4]]},{"category":"Christmas Movies and Songs Family Feud Questions","question":"Name a gift from the song 'The Twelve Days of Christmas.'","answers":[["Partridge in a pear tree",40],["Five golden rings",20],["Turtle doves",12],["French hens",8],["Calling birds",6],["Drummers drumming",4]]},{"category":"Christmas Movies and Songs Family Feud Questions","question":"Name a character from a Christmas movie or TV special who isn't Santa.","answers":[["The Grinch",30],["Rudolph",20],["Buddy the Elf",15],["Frosty",12],["Kevin McCallister",8],["Charlie Brown",5]]}];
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
  return { jollyQuestions: JOLLY_QUESTIONS, players: players.map(publicPlayer), hostId, game: { ...game, feudCategory: game.id === "family-feud" ? (FEUD_BOARDS[game.feudQuestionNumber || 0]?.category || "") : "", feudTotal: FEUD_BOARDS.length, feudAnswers: game.id === "family-feud" ? (FEUD_BOARDS[game.feudQuestionNumber || 0]?.answers || []).map(([text, points]) => ({text, points})) : [], scatterCategories: game.id === "christmas-scattergories" ? SCATTER_CATEGORIES : [], scatterAnswers: game.id === "christmas-scattergories" && game.phase === "reveal" ? (game.scatterAnswers || {}) : undefined, scatterResults: game.id === "christmas-scattergories" && game.phase === "reveal" ? (game.scatterResults || {}) : undefined }, games: Object.entries(GAMES).map(([id, value]) => ({ id, name: value.name, tagline: value.tagline, duration: value.duration })) };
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
    if (candidate) { game.turnIndex = index; found = candidate; break; }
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
  game = { ...newGame(), status: "playing", id: gameId, name: GAMES[gameId].name, phase: "question", round: 0, turnOrder: players.slice().sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)).map(p => p.id), turnIndex: -1, duration: GAMES[gameId].duration };
  if (gameId === "how-jolly-are-you") {
    game.phase = "jolly"; game.jollySubmitted = []; game.jollyScores = {}; game.activePlayerId = null; game.question = "How Jolly Are You?"; saveState(); broadcast(); return;
  }
  if (gameId === "family-feud") {
    game.feudQuestionNumber = 0; game.revealedAnswers = [];
    const first = players.slice().sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))[0];
    if (first) { game.activePlayerId=first.id; game.turnIndex=game.turnOrder.indexOf(first.id); game.round=1; game.phase="reading"; game.question=FEUD_BOARDS[0].question; game.duration=30; saveState(); broadcast(); }
    else startTurn();
  } else if (gameId === "christmas-scattergories") {
    game.phase = "setup"; game.round = 0; game.duration = 60; game.scatterLetter = null; game.scatterAnswers = {}; game.scatterSubmitted = []; game.scatterResults = {}; game.question = "Get ready for Christmas Scattergories!";
    saveState(); broadcast();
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
  socket.on("player:jolly-submit", ({ answers } = {}) => {
    if (game.status !== "playing" || game.id !== "how-jolly-are-you") return;
    const player = findPlayer(socket); if (!player) return socket.emit("action:error", "Reconnect before submitting.");
    game.jollySubmitted = game.jollySubmitted || []; if (game.jollySubmitted.includes(player.id)) return socket.emit("action:error", "You have already submitted your jolly score.");
    if (!Array.isArray(answers) || answers.length !== JOLLY_QUESTIONS.reduce((n, group) => n + group.items.length, 0) || answers.some(value => typeof value !== "boolean")) return socket.emit("action:error", "Please answer every statement before submitting.");
    let total = 0, cursor = 0; for (const group of JOLLY_QUESTIONS) for (const item of group.items) { if (answers[cursor++]) total += group.points; }
    game.jollySubmitted.push(player.id); game.jollyScores = game.jollyScores || {}; game.jollyScores[player.id] = total; player.score += total;
    saveState(); broadcast(); socket.emit("jolly:submitted", { points: total });
  });
  socket.on("host:enable-tv-sound", () => {
    if (!requireHost(socket)) return;
    io.emit("tv:sound-enable");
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
  socket.on("player:scatter-submit", ({ answers } = {}) => {
    if (game.status !== "playing" || game.id !== "christmas-scattergories" || game.phase !== "question") return;
    const player = findPlayer(socket);
    if (!player) return socket.emit("action:error", "Reconnect before submitting.");
    if (game.scatterSubmitted?.includes(player.id)) return socket.emit("action:error", "Your answers have already been submitted.");
    if (!Array.isArray(answers) || answers.length !== SCATTER_CATEGORIES.length || answers.some(value => typeof value !== "string" || value.length > 100)) return socket.emit("action:error", "Please provide an answer for each category.");
    game.scatterAnswers = game.scatterAnswers || {};
    game.scatterAnswers[player.id] = answers.map(value => value.trim());
    game.scatterSubmitted = game.scatterSubmitted || [];
    game.scatterSubmitted.push(player.id);
    saveState(); broadcast(); socket.emit("scatter:submitted");
  });
  socket.on("host:scatter-start", ({ seconds } = {}) => {
    if (!requireHost(socket) || game.id !== "christmas-scattergories" || !["setup","reveal"].includes(game.phase)) return;
    const duration = Number(seconds);
    if (!Number.isInteger(duration) || duration < 10 || duration > 600) return socket.emit("action:error", "Choose a time between 10 and 600 seconds.");
    clearTurnTimers();
    game.round += 1; game.duration = duration;
    game.scatterLetter = SCATTER_LETTERS[Math.floor(Math.random() * SCATTER_LETTERS.length)];
    game.scatterAnswers = {}; game.scatterSubmitted = []; game.scatterResults = {};
    game.phase = "question"; game.question = "Write an answer for every category that starts with " + game.scatterLetter + ".";
    game.questionStartedAt = Date.now();
    saveState(); broadcast();
    turnTimer = setTimeout(() => {
      if (game.status === "playing" && game.id === "christmas-scattergories" && game.phase === "question") {
        scoreScattergories(); game.phase = "reveal"; game.questionStartedAt = null; saveState(); broadcast();
      }
    }, duration * 1000);
  });
  socket.on("host:scatter-reveal-now", () => {
    if (!requireHost(socket) || game.id !== "christmas-scattergories" || game.phase !== "question") return;
    clearTurnTimers(); scoreScattergories(); game.phase = "reveal"; game.questionStartedAt = null; saveState(); broadcast();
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
    if(answerIndex<0||answerIndex>=FEUD_BOARDS[game.feudQuestionNumber||0].answers.length||game.revealedAnswers.includes(answerIndex))return;
    game.revealedAnswers.push(answerIndex);const player=players.find(p=>p.id===game.activePlayerId);
    if(player)player.score+=answers[answerIndex][1];saveState();broadcast();
  });
  function advanceFeudPlayer() {
    const order=game.turnOrder||[];let found=null;
    for(let step=1;step<=order.length;step++){const index=(game.turnIndex+step)%order.length;const candidate=players.find(p=>p.id===order[index]);if(candidate){game.turnIndex=index;found=candidate;break;}}
    game.activePlayerId=found?.id||null;game.phase=found?"reading":"paused";game.questionStartedAt=null;if(found)game.round++;saveState();broadcast();
  }
  socket.on("host:feud-pass", () => {
    if(!requireHost(socket)||game.id!=="family-feud")return;clearTurnTimers();advanceFeudPlayer();
  });
  socket.on("host:feud-next-question", () => {
    if(!requireHost(socket)||game.id!=="family-feud")return;clearTurnTimers();const next=(game.feudQuestionNumber||0)+1;
    if(next>=FEUD_BOARDS.length){game.phase="complete";game.activePlayerId=null;game.questionStartedAt=null;saveState();broadcast();return;}
    game.feudQuestionNumber=next;game.revealedAnswers=[];game.question=FEUD_BOARDS[next].question;game.phase="reading";game.questionStartedAt=null;
    const order=game.turnOrder||[];let nextPlayer=null;
    for(let step=1;step<=order.length;step++){const index=(game.turnIndex+step)%order.length;const candidate=players.find(p=>p.id===order[index]);if(candidate){game.turnIndex=index;nextPlayer=candidate;break;}}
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
  socket.on("host:next-turn", () => { if (!requireHost(socket) || game.status !== "playing") return; clearTurnTimers(); if (game.id === "family-feud") advanceFeudPlayer(); else startTurn(); });
  socket.on("host:skip-player", () => { if (!requireHost(socket) || game.status !== "playing" || !game.activePlayerId) return; clearTurnTimers(); if (game.id === "family-feud") advanceFeudPlayer(); else startTurn(); });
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
        // Players remain in the room and keep their turn even if their phone disconnects.
        // The host can explicitly skip them when the group is ready.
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
