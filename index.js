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

const PORT = 3000;
const DATA_DIR = path.join(__dirname, "data");
const SAVE_FILE = path.join(DATA_DIR, "game-state.json");

app.use(express.static(path.join(__dirname, "public")));

let hostDisconnectTimer = null;

const AVAILABLE_GAMES = {
    "five-second-rule": "Christmas 5 Second Rule",
    "family-feud": "Christmas Family Feud",
    "trivia": "Christmas Trivia",
    "charades": "Christmas Charades"
};

function newGame() {
    return {
        status: "lobby",
        id: null,
        name: null,
        round: 0
    };
}

function loadState() {
    try {
        if (fs.existsSync(SAVE_FILE)) {
            const saved = JSON.parse(fs.readFileSync(SAVE_FILE, "utf8"));

            return {
                players: Array.isArray(saved.players) ? saved.players : [],
                hostId: saved.hostId || null,
                game: saved.game || newGame()
            };
        }
    } catch (error) {
        console.error("Could not load saved game:", error);
    }

    return {
        players: [],
        hostId: null,
        game: newGame()
    };
}

const state = loadState();

let players = state.players;
let hostId = state.hostId;
let game = state.game;

// Remove duplicate names from older saved data.
// Keep the oldest profile and its token.
function removeDuplicateNames() {
    const seen = new Map();
    const uniquePlayers = [];

    players.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));

    for (const player of players) {
        const normalisedName = String(player.name || "")
            .trim()
            .toLowerCase();

        if (!normalisedName) {
            continue;
        }

        if (!seen.has(normalisedName)) {
            player.name = String(player.name).trim();
            seen.set(normalisedName, player);
            uniquePlayers.push(player);
        } else {
            const original = seen.get(normalisedName);

            // Preserve the better of the duplicate profiles' statistics.
            original.score = Math.max(
                original.score || 0,
                player.score || 0
            );

            original.wins = Math.max(
                original.wins || 0,
                player.wins || 0
            );

            console.log(
                `Removed duplicate profile "${player.name}". Kept the older profile.`
            );

            if (hostId === player.id) {
                hostId = original.id;
            }
        }
    }

    players = uniquePlayers;

    if (hostId && !players.some(player => player.id === hostId)) {
        hostId = players[0]?.id || null;
    }
}

removeDuplicateNames();

// All previous connections are gone after a server restart.
players.forEach(player => {
    player.online = false;
});

function saveState() {
    try {
        fs.mkdirSync(DATA_DIR, { recursive: true });

        const temporaryFile = SAVE_FILE + ".tmp";

        fs.writeFileSync(
            temporaryFile,
            JSON.stringify({ players, hostId, game }, null, 2)
        );

        fs.renameSync(temporaryFile, SAVE_FILE);
    } catch (error) {
        console.error("Failed to save game:", error);
    }
}

saveState();

function getLocalIP() {
    const interfaces = os.networkInterfaces();

    for (const name of Object.keys(interfaces)) {
        for (const network of interfaces[name] || []) {
            if (network.family === "IPv4" && !network.internal) {
                return network.address;
            }
        }
    }

    return "localhost";
}

function publicPlayer(player) {
    const { token, ...safePlayer } = player;
    return safePlayer;
}

function publicState() {
    return {
        players: players.map(publicPlayer),
        hostId,
        game
    };
}

function broadcastState() {
    io.emit("state:update", publicState());

    io.emit("lobby:update", {
        players: players.map(publicPlayer),
        game,
        hostId
    });
}

function findPlayer(socket) {
    return players.find(player => player.id === socket.data.playerId);
}

function isHost(socket) {
    return Boolean(
        socket.data.playerId &&
        socket.data.playerId === hostId
    );
}

function requireHost(socket) {
    if (!isHost(socket)) {
        socket.emit("action:error", "Only the current host can do that.");
        return false;
    }

    return true;
}

function onlinePlayers() {
    return players.filter(player => player.online);
}

function scheduleHostFailover() {
    if (hostDisconnectTimer || !hostId) return;

    const currentHost = players.find(player => player.id === hostId);

    if (currentHost?.online) return;
    if (onlinePlayers().length === 0) return;

    console.log("Host disconnected. Waiting 60 seconds for reconnection.");

    hostDisconnectTimer = setTimeout(() => {
        hostDisconnectTimer = null;

        const host = players.find(player => player.id === hostId);

        if (host?.online) return;

        const replacement = onlinePlayers()
            .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))[0];

        if (replacement) {
            hostId = replacement.id;

            console.log(
                `Host transferred automatically to ${replacement.name}`
            );

            saveState();
            broadcastState();
        }
    }, 60_000);
}

function cancelHostFailover() {
    if (hostDisconnectTimer) {
        clearTimeout(hostDisconnectTimer);
        hostDisconnectTimer = null;
    }
}

function attachPlayer(socket, player) {
    // A player's persistent identity can only have one active connection.
    for (const connectedSocket of io.sockets.sockets.values()) {
        if (
            connectedSocket.id !== socket.id &&
            connectedSocket.data.playerId === player.id
        ) {
            connectedSocket.data.superseded = true;
            connectedSocket.disconnect(true);
        }
    }

    player.online = true;
    player.lastSeen = Date.now();

    socket.data.playerId = player.id;

    if (player.id === hostId) {
        cancelHostFailover();
    }

    saveState();

    if (player.id !== hostId) {
        scheduleHostFailover();
    }

    socket.emit("player:joined", {
        player: publicPlayer(player),
        token: player.token,
        isHost: player.id === hostId
    });

    broadcastState();
}

app.get("/api/info", async (req, res) => {
    try {
        const ip = getLocalIP();
        const joinUrl = `http://${ip}:${PORT}/join`;
        const qr = await QRCode.toDataURL(joinUrl);

        res.json({ ip, port: PORT, joinUrl, qr });
    } catch (error) {
        res.status(500).json({
            error: "Could not generate QR code."
        });
    }
});

app.get("/join", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "join.html"));
});

app.get("/host", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "join.html"));
});

io.on("connection", socket => {
    console.log("Connected:", socket.id);

    socket.emit("state:update", publicState());

    // Resume an existing persistent player.
    socket.on("player:resume", token => {
        if (typeof token !== "string") return;

        const player = players.find(p => p.token === token);

        if (!player) {
            socket.emit("player:resume-failed");
            return;
        }

        attachPlayer(socket, player);
        console.log(`${player.name} reconnected`);
    });

    // Register a new player.
    socket.on("player:join", input => {
        const name = String(
            typeof input === "string" ? input : input?.name || ""
        ).trim().slice(0, 24);

        if (!name) {
            socket.emit("player:error", "Please enter a name.");
            return;
        }

        // Names are unique, including offline profiles.
        const existing = players.find(
            p => p.name.trim().toLowerCase() === name.toLowerCase()
        );

        if (existing) {
            socket.emit(
                "player:error",
                `"${existing.name}" is already registered. Please choose another name.`
            );
            return;
        }

        const player = {
            id: crypto.randomUUID(),
            token: crypto.randomBytes(32).toString("hex"),
            name,
            avatar: "🎄",
            team: null,
            score: 0,
            wins: 0,
            online: true,
            createdAt: Date.now(),
            lastSeen: Date.now()
        };

        players.push(player);

        // The first player becomes the host.
        if (!hostId) {
            hostId = player.id;
            console.log(`${name} is the first host!`);
        }

        attachPlayer(socket, player);
        console.log(`${name} joined`);
    });

    // Transfer host ownership.
    socket.on("host:transfer", ({ playerId } = {}) => {
        if (!requireHost(socket)) return;

        const target = players.find(p => p.id === playerId);

        if (!target || !target.online) {
            socket.emit("action:error", "That player is not connected.");
            return;
        }

        if (hostId === target.id) return;

        hostId = target.id;
        cancelHostFailover();

        console.log(`Host transferred to ${target.name}`);

        saveState();
        broadcastState();
    });

    // Select and start a game.
    socket.on("host:choose-game", ({ gameId } = {}) => {
        if (!requireHost(socket)) return;

        if (!Object.prototype.hasOwnProperty.call(AVAILABLE_GAMES, gameId)) {
            socket.emit("action:error", "That game is not available.");
            return;
        }

        game = {
            status: "playing",
            id: gameId,
            name: AVAILABLE_GAMES[gameId],
            round: 1
        };

        console.log(`Host selected ${game.name}`);

        saveState();
        broadcastState();
    });

    // Award or deduct points.
    socket.on("host:score", ({ playerId, points } = {}) => {
        if (!requireHost(socket)) return;

        const player = players.find(p => p.id === playerId);

        if (!player || !Number.isInteger(points)) return;
        if (Math.abs(points) > 100) return;

        player.score = Math.max(0, player.score + points);

        saveState();
        broadcastState();
    });

    // Reset everyone's scores without deleting profiles or changing the game.
    socket.on("host:reset-scores", () => {
        if (!requireHost(socket)) return;

        players.forEach(player => {
            player.score = 0;
            player.wins = 0;
        });

        saveState();
        broadcastState();

        console.log("Host reset everyone's scores.");
    });

    // Permanently remove a player and invalidate their saved token.
    socket.on("host:remove-player", ({ playerId } = {}) => {
        if (!requireHost(socket)) return;

        if (!playerId || playerId === hostId) {
            socket.emit("action:error", "You cannot remove the current host.");
            return;
        }

        const target = players.find(p => p.id === playerId);

        if (!target) {
            socket.emit("action:error", "That player could not be found.");
            return;
        }

        const removedName = target.name;

        // Remove from persistent state first. Their token is now invalid.
        players = players.filter(p => p.id !== playerId);

        // Notify and disconnect every active connection for this player.
        for (const connectedSocket of io.sockets.sockets.values()) {
            if (connectedSocket.data.playerId === playerId) {
                connectedSocket.emit("player:removed");
                connectedSocket.data.superseded = true;
                connectedSocket.disconnect(true);
            }
        }

        saveState();
        broadcastState();

        console.log(`Host removed ${removedName} from the party.`);
    });

    socket.on("disconnect", () => {
        const player = findPlayer(socket);

        if (player && !socket.data.superseded) {
            player.online = false;
            player.lastSeen = Date.now();

            saveState();
            broadcastState();

            if (player.id === hostId) {
                scheduleHostFailover();
            }

            console.log(`${player.name} disconnected`);
        }

        console.log("Disconnected:", socket.id);
    });
});

server.listen(PORT, "0.0.0.0", () => {
    console.log("------------------------------------");
    console.log(" CHRISTMAS MINIGAME HUB");
    console.log("------------------------------------");
    console.log(`Host: http://localhost:${PORT}`);
    console.log(`Network: http://${getLocalIP()}:${PORT}`);
    console.log(`Saved state: ${SAVE_FILE}`);
    console.log(`Current players: ${players.length}`);
    console.log(`Current host: ${hostId || "None yet"}`);
    console.log("------------------------------------");
});