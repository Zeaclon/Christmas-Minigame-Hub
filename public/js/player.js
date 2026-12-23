(() => {
  const socket = io();
  const $ = id => document.getElementById(id);
  const TOKEN_KEY = "christmasLiveToken";
  const TEXT_SIZE_KEY = "christmasLiveTextSize";
  const textSizeOptions = ["normal", "large", "extra"];
  function applyTextSize(size) {
    const selected = textSizeOptions.includes(size) ? size : "normal";
    document.documentElement.dataset.textSize = selected;
    document.querySelectorAll("[data-text-size]").forEach(button => {
      const active = button.dataset.textSize === selected;
      button.classList.toggle("selected", active);
      button.setAttribute("aria-pressed", String(active));
    });
    try { localStorage.setItem(TEXT_SIZE_KEY, selected); } catch {}
  }
  document.querySelector(".text-size-control")?.addEventListener("click", event => {
    const button = event.target.closest("[data-text-size]");
    if (button) applyTextSize(button.dataset.textSize);
  });
  let savedTextSize = "normal";
  try { savedTextSize = localStorage.getItem(TEXT_SIZE_KEY) || "normal"; } catch {}
  applyTextSize(savedTextSize);
  let me = null, state = null, timerInterval = null, scatterTimerInterval = null, previousActivePlayerId = null;
  socket.on("connect", () => { const token=localStorage.getItem(TOKEN_KEY); if(token) socket.emit("player:resume",token); });
  socket.on("player:resume-failed", () => { localStorage.removeItem(TOKEN_KEY); me=null; showJoin(); });
  let selectedAvatar = "🎄";
  $("editProfileButton").addEventListener("click", () => {
    if (!me) return;
    selectedAvatar = me.avatar || "🎄"; $("profileNameInput").value = me.name; $("profileMessage").textContent = "";
    $("profileEditor").classList.remove("hidden"); $("editProfileButton").setAttribute("aria-expanded", "true"); renderAvatarChoices();
  });
  $("avatarPicker").addEventListener("click", event => {
    const choice = event.target.closest("[data-avatar]"); if (!choice) return;
    selectedAvatar = choice.dataset.avatar; renderAvatarChoices();
  });
  $("saveProfileButton").addEventListener("click", () => {
    $("profileMessage").textContent = ""; socket.emit("player:edit-profile", { name: $("profileNameInput").value.trim(), avatar: selectedAvatar });
  });
  $("cancelProfileButton").addEventListener("click", closeProfileEditor);
  socket.on("profile:saved", closeProfileEditor);
  function closeProfileEditor() { $("profileEditor").classList.add("hidden"); $("editProfileButton").setAttribute("aria-expanded", "false"); }
  function renderAvatarChoices() {
    document.querySelectorAll(".avatar-option").forEach(button => {
      const selected = button.dataset.avatar === selectedAvatar; button.classList.toggle("selected", selected); button.setAttribute("aria-pressed", String(selected));
    });
  }
  $("submitScatterButton").addEventListener("click", () => {
    const answers=[...document.querySelectorAll("[data-scatter-answer]")].map(input=>input.value.trim());
    socket.emit("player:scatter-submit",{answers});
  });
  socket.on("scatter:submitted", () => { $("scatterPhoneMessage").textContent="Answers submitted! Sit tight for the reveal."; });
  $("submitJollyButton").addEventListener("click", () => {
    const answers=[...document.querySelectorAll("[data-jolly-answer]")].map(input=>input.checked);
    socket.emit("player:jolly-submit",{answers});
  });
  socket.on("jolly:submitted", data => { $("jollyMessage").textContent="You scored "+data.points+" jolly points!"; });
  $("joinForm").addEventListener("submit", event => {
    event.preventDefault();
    socket.emit("player:join", {name:$("nameInput").value.trim()});
  });
  socket.on("player:joined", data => {
    me=data.player; if(data.token)localStorage.setItem(TOKEN_KEY,data.token);
    $("message").textContent=""; $("joinCard").classList.add("hidden"); $("dashboard").classList.remove("hidden");
  });
  socket.on("player:removed", () => { localStorage.removeItem(TOKEN_KEY); me=null; state=null; alert("The host removed this profile from the party."); showJoin(); });
  socket.on("player:error", message => $("message").textContent=message);
  socket.on("action:error", message => alert(message));
  socket.on("state:update", next => { state=next; render(); });
  function showJoin(){ $("joinCard").classList.remove("hidden"); $("dashboard").classList.add("hidden"); $("nameInput").value=""; }
  function render(){
    if(!state)return;
    const players=state.players||[], game=state.game||{};
    if(me){
      me=players.find(p=>p.id===me.id);
      if(!me){localStorage.removeItem(TOKEN_KEY);showJoin();return;}
      const host=state.hostId===me.id;
      $("playerName").textContent=me.name; $("playerScore").textContent=me.score;
      $("playerRole").textContent=host?"✦ GAME HOST":"PLAYER";
      $("avatar").textContent=me.avatar||"🎄";
      $("playerPresence").textContent=me.online?"You're in the party":"Reconnecting…";
      $("hostPanel").classList.toggle("hidden",!host);
      if(host) window.renderHostControls?.(state, socket);
    }
    renderBoard(players);
    const scatterPanel=$("scatterPlayerPanel");
    if(game.status==="playing" && game.id==="christmas-scattergories" && me){
      $("turnPanel").classList.add("hidden"); $("jollyPanel").classList.add("hidden");
      scatterPanel.classList.remove("hidden"); renderScattergories(state,me);
    } else {
      scatterPanel.classList.add("hidden"); stopScatterCountdown();
    }
    const jollyPanel=$("jollyPanel");
    if(game.status==="playing" && game.id==="how-jolly-are-you" && me){
      $("turnPanel").classList.add("hidden");
      jollyPanel.classList.remove("hidden");
      renderJolly(state,me);
    } else {
      jollyPanel.classList.add("hidden");
      if(game.id!=="christmas-scattergories") $("turnPanel").classList.remove("hidden");
    }
    const active=players.find(p=>p.id===game.activePlayerId);
    const mine=active&&me&&active.id===me.id;
    const panel=$("turnPanel"), timer=$("phoneTimer");
    panel.classList.toggle("active-turn",Boolean(mine&&game.status==="playing"));
    if(mine&&previousActivePlayerId!==game.activePlayerId&&game.status==="playing") { try { navigator.vibrate?.([180,80,180]); } catch {} }
    previousActivePlayerId=game.activePlayerId||null;
    timer.classList.add("hidden");
    if(game.status!=="playing"){
      $("turnTitle").textContent="Take a seat by the tree.";
      $("turnCopy").textContent="The host will choose a game soon.";
    } else if(game.id==="family-feud" && ["reading","question","judging","complete"].includes(game.phase)){
      stopCountdown();$("turnTitle").textContent=game.phase==="complete"?"Family Feud complete!":(mine?"YOU'RE UP — IT'S YOUR TURN!":(active?.name||"The family")+"'s turn");
      $("turnCopy").textContent=game.question||"";

    } else if(game.phase==="reading"){
      stopCountdown();$("turnTitle").textContent=mine?"You're up — get ready!":"It's "+(active?.name||"someone")+"'s turn";
      $("turnCopy").textContent=(game.question||"")+" The host will start the timer when ready.";
    } else if(game.phase==="question"){
      $("turnTitle").textContent=mine?"YOU'RE UP — IT'S YOUR TURN!":"It's "+(active?.name||"someone")+"'s turn";
      $("turnCopy").textContent=game.question||"Get ready…";
      if(mine){
        timer.classList.remove("hidden"); startCountdown(game);
      } else { stopCountdown(); }
    } else if(game.phase==="judging"){
      stopCountdown(); $("turnTitle").textContent=active?.name+" is up for judgement";
      $("turnCopy").textContent=game.question||"Time's up!";
    } else if(game.phase==="result"){
      stopCountdown(); $("turnTitle").textContent=game.lastResult?.correct?"Nice one, "+game.lastResult.playerName+"!":"Good try, "+(game.lastResult?.playerName||"team")+"!";
      $("turnCopy").textContent=game.lastResult?.correct?"Point on the board. Next player coming up!":"No point this time. Next player coming up!";
    } else {
      stopCountdown(); $("turnTitle").textContent="Waiting for players…"; $("turnCopy").textContent="The host will move to the next player when everyone is ready.";
    }
    $("hostGameMessage").textContent=game.name?"Now playing: "+game.name:"";
  }
  function renderScattergories(current, player){
    const game=current.game, categories=current.game.scatterCategories||[], submitted=(game.scatterSubmitted||[]).includes(player.id);
    const fields=$("scatterAnswerFields"), results=$("scatterPersonalResults");
    $("scatterPhoneTitle").textContent=game.phase==="setup"?"Get ready!":game.phase==="reveal"?"Round "+game.round+" results":"Round "+game.round+" — your answers";
    $("scatterPhoneCopy").textContent=game.phase==="setup"?"The host is setting the timer.":game.phase==="reveal"?"Here's how your answers scored.":"Every answer must start with the round letter. You earn one point for each occurrence of that letter.";
    $("scatterPhoneLetter").textContent=game.scatterLetter||""; $("scatterPhoneLetter").classList.toggle("hidden",!game.scatterLetter);
    $("scatterPhoneTimer").classList.toggle("hidden",game.phase!=="question");
    if(game.phase==="question"){
      const update=()=>{const left=Math.max(0,Math.ceil((game.questionStartedAt+game.duration*1000-Date.now())/1000));$("scatterPhoneTimer").textContent=left+" seconds remaining";};
      stopScatterCountdown();update();scatterTimerInterval=setInterval(update,250);
    } else stopScatterCountdown();
    if(game.phase==="question" && fields.dataset.round!==String(game.round)){
      fields.dataset.round=String(game.round);fields.replaceChildren();
      categories.forEach((category,index)=>{
        const label=document.createElement("label");label.className="scatter-input-label";label.textContent=(index+1)+". "+category;
        const input=document.createElement("input");input.type="text";input.maxLength=100;input.autocomplete="off";input.placeholder="Starts with "+game.scatterLetter+"…";input.dataset.scatterAnswer=String(index);
        label.append(input);fields.append(label);
      });
    }
    const inputs=[...fields.querySelectorAll("[data-scatter-answer]")];
    inputs.forEach(input=>input.disabled=submitted||game.phase!=="question");
    $("submitScatterButton").classList.toggle("hidden",game.phase!=="question"||submitted);
    $("scatterPhoneMessage").textContent=submitted&&game.phase==="question"?"Submitted — waiting for everyone else…":game.phase==="setup"?"Waiting for the host to start the first round.":game.phase==="reveal"?"Your score has been added to the leaderboard.":"";
    results.classList.toggle("hidden",game.phase!=="reveal");
    if(game.phase==="reveal"){
      results.replaceChildren();
      const heading=document.createElement("h3");heading.textContent="Your scored answers";results.append(heading);
      const mine=game.scatterResults?.[player.id]||[];
      mine.forEach((item,index)=>{
        const row=document.createElement("div");row.className="scatter-result-row "+(item.scored?"scored":"not-scored");
        const copy=document.createElement("div");copy.className="scatter-result-copy";
        const category=document.createElement("b");category.textContent=item.category;
        const answer=document.createElement("span");answer.textContent=item.answer||"No answer";
        const score=document.createElement("strong");score.textContent=item.scored?"+"+item.points+" pts":"0 pts";
        const status=document.createElement("small");status.textContent=item.scored?"SCORED":"NOT SCORED";
        copy.append(category,answer,status);row.append(copy,score);results.append(row);
      });
      const total=document.createElement("p");total.className="scatter-total";total.textContent="Round total: "+mine.reduce((sum,item)=>sum+item.points,0)+" points";results.append(total);
    }
  }
  function stopScatterCountdown(){if(scatterTimerInterval)clearInterval(scatterTimerInterval);scatterTimerInterval=null;}
  function renderJolly(current, player){
    const host=$("jollyQuestions"), groups=current.jollyQuestions||[], submitted=(current.game.jollySubmitted||[]).includes(player.id);
    if(!host.children.length){ let index=0; groups.forEach(group=>{
      const section=document.createElement("section"); section.className="jolly-group";
      const heading=document.createElement("h3"); heading.textContent=group.points+" "+(group.points===1?"point":"points"); section.append(heading);
      group.items.forEach(item=>{const label=document.createElement("label");label.className="jolly-item";const input=document.createElement("input");input.type="checkbox";input.dataset.jollyAnswer=String(index++);input.addEventListener("change",updateJollyTotal);const text=document.createElement("span");text.textContent=item;label.append(input,text);section.append(label);}); host.append(section);
    }); }
    document.querySelectorAll("[data-jolly-answer]").forEach(input=>input.disabled=submitted);
    $("submitJollyButton").classList.toggle("hidden",submitted);
    $("jollyMessage").textContent=submitted?"Your score has been added. Check the TV leaderboard!":"";
    updateJollyTotal();
  }
  function updateJollyTotal(){
    const groups=[1,2,3,5,10], inputs=[...document.querySelectorAll("[data-jolly-answer]")];let total=0,index=0;
    groups.forEach((points,group)=>{const count=[7,7,7,7,5][group];for(let i=0;i<count;i++){if(inputs[index]?.checked)total+=points;index++;}});
    $("jollyTotal").textContent=total+" points selected";
  }
  function renderBoard(players){
    const sorted=[...players].sort((a,b)=>b.score-a.score), box=$("leaderboard");box.replaceChildren();
    sorted.forEach((p,i)=>{const row=document.createElement("div");row.className="leader-row";const rank=document.createElement("span");rank.className="leader-rank";rank.textContent=String(i+1).padStart(2,"0");const name=document.createElement("span");name.className="leader-name";name.textContent=p.name;const score=document.createElement("span");score.className="leader-score";score.textContent=p.score+" pts";row.append(rank,name,score);box.append(row);});
    if(!sorted.length){const e=document.createElement("div");e.className="leader-empty";e.textContent="No players yet.";box.append(e);}
  }
  function startCountdown(game){
    stopCountdown();
    const update=()=>{
      const remaining=Math.max(0,Math.ceil((game.questionStartedAt+game.duration*1000-Date.now())/1000));
      $("phoneCountdown").textContent=remaining;
      $("phoneTimer").classList.toggle("urgent",remaining<=2);
    };
    update();timerInterval=setInterval(update,150);
  }
  function stopCountdown(){if(timerInterval)clearInterval(timerInterval);timerInterval=null;}
})();