(() => {
  const socket=io(), $=id=>document.getElementById(id), gameId=document.body.dataset.game;
  let countdown=null, latest=null;
  const copy={
    "five-second-rule":"Name three things before the five-second countdown reaches zero.",
    "family-feud":"Think like the family. The host will award the point for a top answer.",
    "trivia":"Say your answer out loud. The host will decide if it's correct.",
    "charades":"Act it out for the room. No words, just big Christmas energy."
  };
  socket.on("state:update",state=>{
    latest=state;const game=state.game||{};
    if(game.status!=="playing"||!game.id){location.href="/";return;}
    if(game.id!==gameId){location.href="/games/"+game.id;return;}
    const players=state.players||[],active=players.find(p=>p.id===game.activePlayerId);
    $("roundLabel").textContent=gameId==="family-feud"?"QUESTION "+String((game.feudQuestionNumber||0)+1).padStart(2,"0")+" / "+(game.feudTotal||46):"ROUND "+String(game.round||0).padStart(2,"0");
    $("activeName").textContent=active?active.name:"Waiting for a player…";
    $("questionText").textContent=game.question||"Get ready…";
    if(gameId==="family-feud"){renderFeudBoard(game); const category=document.getElementById("gameInstruction"); if(category)category.textContent=game.feudCategory||"Christmas Family Feud";}
    $("gameInstruction").textContent=gameId==="family-feud"?"The host controls the board and advances the question when ready.":(copy[gameId]||"Play along and have fun.");
    const ring=$("timerRing"),phase=$("phaseMessage");
    ring.classList.toggle("hidden",gameId==="family-feud"||!["question","judging"].includes(game.phase));
    phase.className="phase-message";
    if(game.phase==="question"){
      phase.textContent=gameId==="family-feud"?"TIME TO GUESS!":"GO! GO! GO!";
      startTimer(game);
    }else{
      stopTimer();
      if(game.phase==="judging")phase.textContent="TIME'S UP — HOST, MAKE THE CALL!";
      else if(game.phase==="result"){
        const result=game.lastResult;
        phase.textContent=result?(result.correct?"✦ POINT AWARDED!":"SO CLOSE!"):"NEXT PLAYER UP";
        phase.classList.add(result&&result.correct?"result-good":"result-bad");
      }else if(game.phase==="paused")phase.textContent="WAITING FOR THE NEXT PLAYER…";
    }
    renderScores(players);
  });
  function renderFeudBoard(game){
    const board=document.getElementById("feudBoard");if(!board)return;board.replaceChildren();
    const revealed=game.revealedAnswers||[],answers=game.feudAnswers||[];
    for(let i=0;i<answers.length;i++){const row=document.createElement("div");row.className="feud-answer"+(revealed.includes(i)?" revealed":"");
      const n=document.createElement("span");n.className="feud-number";n.textContent=String(i+1).padStart(2,"0");
      const a=document.createElement("span");a.className="feud-answer-text";a.textContent=revealed.includes(i)&&answers[i]?answers[i].text:"";
      const pts=document.createElement("b");pts.className="feud-points";pts.textContent=revealed.includes(i)&&answers[i]?answers[i].points:"";
      row.append(n,a,pts);board.append(row);}
  }
  function startTimer(game){
    stopTimer();
    const update=()=>{
      const left=Math.max(0,Math.ceil((game.questionStartedAt+game.duration*1000-Date.now())/1000));
      $("timerValue").textContent=left;
      $("timerRing").classList.toggle("urgent",left<=2);
    };
    update();countdown=setInterval(update,100);
  }
  function stopTimer(){if(countdown)clearInterval(countdown);countdown=null;}
  function renderScores(players){
    const box=$("scoreboardRows");box.replaceChildren();
    [...players].sort((a,b)=>b.score-a.score).forEach((p,i)=>{
      const row=document.createElement("div");row.className="score-row";
      const rank=document.createElement("span");rank.className="rank";rank.textContent=String(i+1).padStart(2,"0");
      const name=document.createElement("span");name.className="name";name.textContent=p.name;
      const points=document.createElement("span");points.className="points";points.textContent=p.score+" pts";
      row.append(rank,name,points);box.append(row);
    });
    if(!players.length){const empty=document.createElement("div");empty.className="leader-empty";empty.textContent="Waiting for players…";box.append(empty);}
  }
  window.addEventListener("beforeunload",stopTimer);
})();