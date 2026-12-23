(() => {
 const socket=io(),$=id=>document.getElementById(id);
 socket.on("state:update",state=>{
  const game=state.game||{};
  if(game.status!=="playing"||game.id!=="how-jolly-are-you"){location.href="/";return;}
  const players=state.players||[],submitted=game.jollySubmitted||[],scores=game.jollyScores||{};
  $("jollyDone").textContent=submitted.length;$("jollyPlayers").textContent=players.length;
  $("jollyStatus").textContent=submitted.length===players.length&&players.length?"Everyone has revealed their jolly score!":"Waiting for "+Math.max(0,players.length-submitted.length)+" more "+(players.length-submitted.length===1?"player":"players")+"…";
  const box=$("jollyScores");box.replaceChildren();
  [...players].sort((a,b)=>(scores[b.id]??-1)-(scores[a.id]??-1)).forEach((p,i)=>{
   const row=document.createElement("div");row.className="score-row";
   const rank=document.createElement("span");rank.className="rank";rank.textContent=String(i+1).padStart(2,"0");
   const name=document.createElement("span");name.className="name";name.textContent=p.avatar+" "+p.name;
   const points=document.createElement("span");points.className="points";points.textContent=submitted.includes(p.id)?scores[p.id]+" jolly pts":"Not yet";
   row.append(rank,name,points);box.append(row);
  });
 });
})();