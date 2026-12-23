(() => {
  const socket = io();
  const $ = id => document.getElementById(id);
  fetch("/api/info").then(r => r.json()).then(info => {
    if ($("qr")) $("qr").src = info.qr;
    if ($("joinUrl")) $("joinUrl").textContent = info.joinUrl;
  }).catch(() => { if ($("joinUrl")) $("joinUrl").textContent = "Open /join on your phone"; });
  socket.on("state:update", state => {
    const game = state.game || {};
    if (game.status === "playing" && game.id) {
      const target = "/games/" + game.id;
      if (location.pathname !== target) location.href = target;
      return;
    }
    if (location.pathname !== "/") location.href = "/";
    const players = state.players || [];
    $("count").textContent = String(players.length).padStart(2, "0");
    const list = $("players"); list.replaceChildren();
    if (!players.length) {
      const empty = document.createElement("div"); empty.className = "empty-state";
      empty.textContent = "The first guest gets to pick the music… and the first game."; list.append(empty);
    }
    players.sort((a,b) => (a.createdAt || 0) - (b.createdAt || 0)).forEach(player => {
      const row = document.createElement("div"); row.className = "guest-row";
      const avatar = document.createElement("span"); avatar.className = "guest-avatar"; avatar.textContent = player.avatar || "🎄";
      const name = document.createElement("span"); name.className = "guest-name"; name.textContent = player.name;
      const online = document.createElement("span"); online.className = "guest-state"; online.textContent = player.online ? "HERE" : "AWAY";
      const points = document.createElement("span"); points.className = "guest-points"; points.textContent = player.score + " pts";
      row.append(avatar,name,online,points); list.append(row);
    });
    const board = $("leaderboard"); board.replaceChildren();
    [...players].sort((a,b) => b.score-a.score).forEach((player,index) => {
      const row = document.createElement("div"); row.className = "leader-row";
      const rank = document.createElement("span"); rank.className = "leader-rank"; rank.textContent = String(index+1).padStart(2,"0");
      const name = document.createElement("span"); name.className = "leader-name"; name.textContent = player.name;
      const score = document.createElement("span"); score.className = "leader-score"; score.textContent = player.score + " pts";
      row.append(rank,name,score); board.append(row);
    });
    if (!players.length) { const empty=document.createElement("div");empty.className="leader-empty";empty.textContent="Scores will appear here.";board.append(empty); }
  });
})();