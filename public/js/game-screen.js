(() => {
  const socket=io(), $=id=>document.getElementById(id), gameId=document.body.dataset.game;
  let countdown=null, latest=null, audioContext=null, soundEnabled=false, lastSoundPhase=null, lastSoundStart=null, lastTick=null;
  const copy={
    "five-second-rule":"Name three things before the five-second countdown reaches zero.",
    "family-feud":"Think like the family. The host will award the point for a top answer.",
    "trivia":"Say your answer out loud. The host will decide if it's correct.",
  };
  const soundButton=document.createElement("button");
  soundButton.type="button";soundButton.className="game-sound-toggle";soundButton.textContent="🔊 ENABLE TV SOUND";soundButton.setAttribute("aria-pressed","false");
  document.querySelector(".game-top")?.append(soundButton);
  const soundHint=document.createElement("div");soundHint.className="game-sound-hint";soundHint.textContent="The host can enable sound from their phone. If this TV blocks remote audio, select this button once with the TV remote.";document.querySelector(".game-top")?.append(soundHint);
  function enableSound(){
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio){soundButton.textContent="TV audio unavailable";soundHint.textContent="This TV browser does not support Web Audio.";return;}
    audioContext=audioContext||new Audio();
    audioContext.resume().then(()=>{soundEnabled=true;soundButton.textContent="🔊 TV SOUND ON";soundButton.setAttribute("aria-pressed","true");soundHint.textContent="Timer sounds are enabled on this TV.";playTone(660,.16);}).catch(()=>{soundButton.textContent="Tap to enable TV sound";});
  }
  soundButton.addEventListener("click",enableSound);
  socket.on("tv:sound-enable",()=>{enableSound();});
  function playTone(frequency,duration,delay=0){if(!soundEnabled||!audioContext||audioContext.state!=="running")return;const oscillator=audioContext.createOscillator(),gain=audioContext.createGain();oscillator.type="sine";oscillator.frequency.value=frequency;gain.gain.setValueAtTime(.0001,audioContext.currentTime+delay);gain.gain.exponentialRampToValueAtTime(.2,audioContext.currentTime+delay+.02);gain.gain.exponentialRampToValueAtTime(.0001,audioContext.currentTime+delay+duration);oscillator.connect(gain);gain.connect(audioContext.destination);oscillator.start(audioContext.currentTime+delay);oscillator.stop(audioContext.currentTime+delay+duration+.03);}
  function playCue(kind){if(kind==="start"){playTone(523,.18);playTone(659,.18,.18);playTone(784,.28,.36);}else if(kind==="tick"){playTone(988,.12);}else if(kind==="end"){playTone(784,.22);playTone(659,.22,.22);playTone(523,.38,.44);}}
  socket.on("state:update",state=>{
    latest=state;const game=state.game||{};
    if(game.phase!==lastSoundPhase||game.questionStartedAt!==lastSoundStart){
      if(game.phase==="question"&&game.questionStartedAt&&game.questionStartedAt!==lastSoundStart){playCue("start");lastTick=null;}
      if(game.phase==="judging"&&lastSoundPhase==="question")playCue("end");
      lastSoundPhase=game.phase;lastSoundStart=game.questionStartedAt;
    }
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
      if(left<=3&&left>0&&left!==lastTick){lastTick=left;playCue("tick");}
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