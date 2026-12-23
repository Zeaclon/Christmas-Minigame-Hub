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
        if(player.online){
          const makeHost=document.createElement("button");makeHost.className="make-host";makeHost.textContent="Make host";
          makeHost.onclick=()=>{if(confirm("Transfer host controls to "+player.name+"?"))socket.emit("host:transfer",{playerId:player.id});};
          actions.append(makeHost);
        }
        const remove=document.createElement("button");remove.className="remove";remove.textContent="Remove";
        remove.onclick=()=>{if(confirm("Remove "+player.name+" from the party? Their saved profile will be deleted."))socket.emit("host:remove-player",{playerId:player.id});};
        actions.append(remove);
      }
      row.append(actions);box.append(row);
    });
    const picker=$("gameSelection"), judging=$("judgementPanel");
    $("hostGameMessage").textContent=game.name?"Now playing: "+game.name:"Choose a game to get started.";
    const scatterPanel=$("scatterHostControls");
    if(scatterPanel) {
      scatterPanel.classList.toggle("hidden",game.id!=="christmas-scattergories"||game.phase==="complete");
      const active=game.phase==="question";
      $("scatterStartButton").textContent=game.phase==="setup"?"▶ Start first round":"▶ Start next round";
      $("scatterStartButton").disabled=active;
      $("scatterRevealButton").disabled=!active;
      $("scatterHostStatus").textContent=game.phase==="question"?(game.scatterSubmitted?.length||0)+" of "+players.length+" players submitted. Letter: "+game.scatterLetter:game.phase==="reveal"?"Round complete — start another round when ready.":"Set the timer, then start when everyone is ready.";
    }
    const feudPanel=$("feudHostControls"); if(feudPanel)feudPanel.classList.toggle("hidden",game.id!=="family-feud"||game.phase==="complete");
    const fivePanel=$("fiveSecondHostControls"); if(fivePanel)fivePanel.classList.toggle("hidden",game.id!=="five-second-rule"||!["reading","question","judging"].includes(game.phase));
    judging.classList.toggle("hidden",game.phase!=="judging"||game.id==="family-feud");
    $("judgementTitle").textContent=game.activePlayerId?(players.find(p=>p.id===game.activePlayerId)?.name||"Player")+" — did they get three?":"Did they get it?";
    if(game.id==="family-feud")renderFeudControls(game);
    if(game.id==="five-second-rule"){
      $("fiveStartTimerButton").disabled=game.phase==="question";
      $("fiveResetTimerButton").disabled=game.phase==="reading";
    }
    $("skipCurrentPlayerButton").classList.toggle("hidden",game.status!=="playing"||!game.activePlayerId);
    $("returnLobbyButton").classList.toggle("hidden",game.status!=="playing");
  };
  function renderFeudControls(game){
    const box=$("feudAnswerControls");if(!box)return;box.replaceChildren();const revealed=game.revealedAnswers||[];
    for(let i=0;i<(game.feudAnswers||[]).length;i++){const b=document.createElement("button");b.className="feud-reveal-button";const answer=game.feudAnswers?.[i];b.textContent=(i+1)+". "+(answer?answer.text+" — "+answer.points+" pts":"Answer")+" "+(revealed.includes(i)?"✓ SCORED":"· Reveal & award");b.disabled=revealed.includes(i);b.onclick=()=>socketRef?.emit("host:feud-reveal",{answerIndex:i});box.append(b);}
    $("feudPassButton").disabled=game.phase==="complete";
    $("feudNextQuestionButton").textContent=(game.feudQuestionNumber||0)>=9?"Finish Family Feud":"Next question →";
  }
  $("enableTvSoundButton").onclick=()=>{socketRef?.emit("host:enable-tv-sound");$("tvSoundStatus").textContent="Sound request sent to the TV. If the TV browser blocks remote audio, select the on-screen enable prompt once with the TV remote.";};
  $("scatterStartButton").onclick=()=>socketRef?.emit("host:scatter-start",{seconds:Number($("scatterSecondsInput").value)});
  $("scatterRevealButton").onclick=()=>socketRef?.emit("host:scatter-reveal-now");
  $("fiveStartTimerButton").onclick=()=>socketRef?.emit("host:start-timer");
  $("fiveResetTimerButton").onclick=()=>socketRef?.emit("host:reset-timer");
  $("feudPassButton").onclick=()=>socketRef?.emit("host:feud-pass");
  $("skipCurrentPlayerButton").onclick=()=>{if(confirm("Skip this player and move to the next person?"))socketRef?.emit("host:skip-player");};
  $("feudNextQuestionButton").onclick=()=>socketRef?.emit("host:feud-next-question");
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