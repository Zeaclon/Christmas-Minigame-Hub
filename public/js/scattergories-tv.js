(() => {
  const socket=io(), $=id=>document.getElementById(id);
  let countdown=null;
  socket.on("state:update",state=>{
    const game=state.game||{};
    if(game.status!=="playing"||!game.id){location.href="/";return;}
    if(game.id!=="christmas-scattergories"){location.href="/games/"+game.id;return;}
    const players=state.players||[];
    $("scatterRound").textContent=game.round?"ROUND "+String(game.round).padStart(2,"0"):"GET READY";
    $("scatterTvLetter").textContent=game.scatterLetter||"✦";
    $("scatterTvLetter").classList.toggle("active",Boolean(game.scatterLetter));
    $("scatterTvHeading").textContent=game.phase==="setup"?"Waiting for the host to start":game.phase==="question"?"Find an answer for every category!":"Round "+game.round+" — answers revealed!";
    $("scatterTvCopy").textContent=game.phase==="setup"?"The host can choose the timer length before starting.":game.phase==="question"?"Every answer must begin with "+game.scatterLetter+". Each matching letter earns another point.":"Green answers scored. Red answers did not.";
    $("scatterTvSubmissions").textContent=game.phase==="question"?(game.scatterSubmitted?.length||0)+" / "+players.length+" players submitted":"";
    const timer=$("scatterTvTimer");
    if(game.phase==="question"&&game.questionStartedAt){
      const update=()=>{const left=Math.max(0,Math.ceil((game.questionStartedAt+game.duration*1000-Date.now())/1000));timer.textContent=left+"s";timer.classList.toggle("urgent",left<=10);};
      if(countdown)clearInterval(countdown);update();countdown=setInterval(update,250);
    } else {if(countdown)clearInterval(countdown);countdown=null;timer.textContent=game.phase==="reveal"?"ROUND COMPLETE":"";timer.classList.remove("urgent");}
    $("scatterTvResults").classList.toggle("hidden",game.phase!=="reveal");
    if(game.phase==="reveal")renderResults(game,players);
    renderScores(players);
  });
  function renderResults(game,players){
    const box=$("scatterTvResults");box.replaceChildren();
    const heading=document.createElement("h2");heading.textContent="The answers are in";box.append(heading);
    const all=game.scatterResults||{};
    (game.scatterCategories||[]).forEach((category,index)=>{
      const group=document.createElement("section");group.className="scatter-tv-category";
      const title=document.createElement("h3");title.textContent=(index+1)+". "+category;group.append(title);
      players.forEach(player=>{
        const result=all[player.id]?.[index]||{answer:"",scored:false,points:0};
        const row=document.createElement("div");row.className="scatter-tv-answer "+(result.scored?"scored":"not-scored");
        const name=document.createElement("b");name.textContent=(player.avatar||"")+" "+player.name;
        const answer=document.createElement("span");answer.textContent=result.answer||"No answer";
        const points=document.createElement("strong");points.textContent=result.scored?"+"+result.points:"0";
        const status=document.createElement("small");status.textContent=result.scored?"SCORED":"NOT SCORED";
        row.append(name,answer,points,status);group.append(row);
      });
      box.append(group);
    });
  }
  function renderScores(players){
    const box=$("scatterTvScores");box.replaceChildren();
    [...players].sort((a,b)=>b.score-a.score).forEach((player,index)=>{
      const row=document.createElement("div");row.className="score-row";
      const rank=document.createElement("span");rank.className="rank";rank.textContent=String(index+1).padStart(2,"0");
      const name=document.createElement("span");name.className="name";name.textContent=player.name;
      const score=document.createElement("span");score.className="points";score.textContent=player.score+" pts";
      row.append(rank,name,score);box.append(row);
    });
    if(!players.length){const empty=document.createElement("div");empty.className="leader-empty";empty.textContent="Waiting for players…";box.append(empty);}
  }
  window.addEventListener("beforeunload",()=>{if(countdown)clearInterval(countdown);});
})();