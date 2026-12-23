(() => {
  const $ = id => document.getElementById(id);
  let socketRef = null;
  window.renderHostControls = (state, socket) => {
    socketRef=socket;
    const players=state.players||[], game=state.game||{};
    $("onlineCount").textContent=players.filter(p=>p.online).length+" online";
    const box=$("hostPlayers");box.replaceChildren();
    players.forEach(player=>{
      const row=document.createElement("div");row.className="host-player-row";
      const info=document.createElement("div");info.className="host-player-info";
      const name=document.createElement("b");name.textContent=(player.id===state.hostId?"♛ ":"")+player.name;
      const details=document.createElement("small");details.textContent=(player.online?"Online":"Offline")+" · "+player.score+" pts";
      info.append(name,details);row.append(info);
      const actions=document.createElement("div");actions.className="host-player-actions";
      const plus=document.createElement("button");plus.textContent="+1";plus.onclick=()=>socket.emit("host:score",{playerId:player.id,points:1});
      const minus=document.createElement("button");minus.textContent="−1";minus.onclick=()=>socket.emit("host:score",{playerId:player.id,points:-1});
      actions.append(plus,minus);
      if(player.id!==state.hostId){
        const remove=document.createElement("button");remove.className="remove";remove.textContent="Remove";
        remove.onclick=()=>{if(confirm("Remove "+player.name+" from the party? Their saved profile will be deleted."))socket.emit("host:remove-player",{playerId:player.id});};
        actions.append(remove);
      }
      row.append(actions);box.append(row);
    });
    const picker=$("gameSelection"), judging=$("judgementPanel");
    $("hostGameMessage").textContent=game.name?"Now playing: "+game.name:"Choose a game to get started.";
    judging.classList.toggle("hidden",game.phase!=="judging");
    $("judgementTitle").textContent=game.activePlayerId?(players.find(p=>p.id===game.activePlayerId)?.name||"Player")+" — did they get three?":"Did they get it?";
    $("returnLobbyButton").classList.toggle("hidden",game.status!=="playing");
  };
  $("chooseGameButton").onclick=()=>$("gameSelection").classList.toggle("hidden");
  $("cancelGameButton").onclick=()=>$("gameSelection").classList.add("hidden");
  document.querySelectorAll("[data-game]").forEach(button=>button.addEventListener("click",()=>{
    const id=button.dataset.game;
    if(confirm("Start "+button.querySelector("b").textContent+" on the TV?")){
      socketRef?.emit("host:choose-game",{gameId:id});$("gameSelection").classList.add("hidden");
    }
  }));
  $("correctButton").onclick=()=>socketRef?.emit("host:judge",{correct:true});
  $("incorrectButton").onclick=()=>socketRef?.emit("host:judge",{correct:false});
  $("resetScoresButton").onclick=()=>{if(confirm("Reset everyone's points to zero? Player profiles will stay."))socketRef?.emit("host:reset-scores");};
  $("returnLobbyButton").onclick=()=>{if(confirm("End this game and return the TV to the lobby?"))socketRef?.emit("host:return-lobby");};
})();