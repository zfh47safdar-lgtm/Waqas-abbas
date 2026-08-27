(() => {
"use strict";

const KEY="mr_zealous_data_v1";
const $=s=>document.querySelector(s);
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const esc=s=>String(s??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[m]));
let state=load();
let currentGroupId=null, currentTab="teams", currentMatchId=null;
let deferredInstall=null;
function defaultState(){return {groups:[],matches:[]}}
function load(){try{return JSON.parse(localStorage.getItem(KEY))||defaultState()}catch{return defaultState()}}
function save(){localStorage.setItem(KEY,JSON.stringify(state))}
function toast(msg){const t=$("#toast");t.textContent=msg;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),2200)}
function fmtDate(ts){return new Date(ts).toLocaleString([], {dateStyle:"medium",timeStyle:"short"})}
function getGroup(id){return state.groups.find(g=>g.id===id)}
function getTeam(gid,tid){const g=getGroup(gid);return g?.teams.find(t=>t.id===tid)}
function totalTeams(){return state.groups.reduce((n,g)=>n+(g.teams?.length||0),0)}
function oversText(balls){return `${Math.floor(balls/6)}.${balls%6}`}

// Only count a completed match for teams that actually played in that match.
function pointsForTeam(gid,tid){
  const rows={played:0,wins:0,losses:0,tie:0,points:0,rs:0,rc:0,of:0,ob:0,runs:0,wickets:0};
  state.matches.filter(m=>m.groupId===gid&&m.status==="completed").forEach(m=>{
    const participated=m.teamAId===tid||m.teamBId===tid;
    if(!participated)return;
    const batting=m.innings.find(i=>i.batTeamId===tid);
    const bowling=m.innings.find(i=>i.bowlTeamId===tid);
    if(!batting||!bowling)return;
    const teamRuns=batting.runs||0;
    const conceded=bowling.runs||0;
    const faced=batting.balls||0;
    const bowled=bowling.balls||0;
    rows.played++;
    rows.rs+=teamRuns;
    rows.rc+=conceded;
    rows.of+=faced/6;
    rows.ob+=bowled/6;
    rows.runs+=teamRuns;
    rows.wickets+=bowling.wickets||0;
    if(m.winnerId===tid){rows.wins++;rows.points+=2}
    else if(m.winnerId==="TIE"){rows.tie++;rows.points+=1}
    else rows.losses++;
  });
  rows.nrr=(rows.of?rows.rs/rows.of:0)-(rows.ob?rows.rc/rows.ob:0);
  return rows;
}
function groupRankings(gid){
  const g=getGroup(gid); if(!g)return [];
  return g.teams.map(t=>({team:t,...pointsForTeam(gid,t.id)}))
    .sort((a,b)=>b.points-a.points||b.nrr-a.nrr||b.runs-a.runs);
}
function leaderboards(gid){
  const g=getGroup(gid); const bats=[],bowls=[];
  state.matches.filter(m=>m.groupId===gid&&m.status==="completed").forEach(m=>{
    m.innings.forEach(inn=>{
      const team=getTeam(gid,inn.batTeamId);
      inn.batsmen.forEach(b=>bats.push({name:b.name,team:team?.name||"Team",runs:b.runs,balls:b.balls}));
      const bteam=getTeam(gid,inn.bowlTeamId);
      inn.bowlers.forEach(b=>bowls.push({name:b.name,team:bteam?.name||"Team",wickets:b.wickets,balls:b.balls}));
    })
  });
  const batMap=new Map(), bowlMap=new Map();
  bats.forEach(x=>{const k=x.team+"|"+x.name;const p=batMap.get(k)||{...x,runs:0,balls:0};p.runs+=x.runs;p.balls+=x.balls;batMap.set(k,p)});
  bowls.forEach(x=>{const k=x.team+"|"+x.name;const p=bowlMap.get(k)||{...x,wickets:0,balls:0};p.wickets+=x.wickets;p.balls+=x.balls;bowlMap.set(k,p)});
  return {bats:[...batMap.values()].sort((a,b)=>b.runs-a.runs||a.balls-b.balls),bowls:[...bowlMap.values()].sort((a,b)=>b.wickets-a.wickets||a.balls-b.balls)};
}
function showView(id){document.querySelectorAll(".view").forEach(v=>v.classList.remove("active"));$("#"+id).classList.add("active");window.scrollTo(0,0)}
function renderHome(){
  showView("homeView");
  $("#groupCount").textContent=state.groups.length;
  $("#teamCount").textContent=totalTeams();
  $("#matchCount").textContent=state.matches.length;
  $("#completedCount").textContent=state.matches.filter(m=>m.status==="completed").length;
  const list=$("#groupList");
  if(!state.groups.length){list.innerHTML=`<div class="empty">No groups yet.<br><br><button class="primary" data-action="new-group">Create your first group</button></div>`;return}
  list.innerHTML=state.groups.map(g=>{
    const ms=state.matches.filter(m=>m.groupId===g.id);
    return `<div class="group-card card"><div class="row"><div><h3>${esc(g.name)}</h3><div class="muted tiny">${g.teams.length} team(s) • ${ms.length} match(es)</div></div><span class="badge">${g.teams.length} Teams</span></div><div class="actions"><button class="primary small-btn" data-open-group="${g.id}">Open Group</button><button class="ghost small-btn" data-edit-group="${g.id}">Edit</button><button class="danger small-btn" data-delete-group="${g.id}">Delete</button></div></div>`
  }).join("");
}
function renderGroup(){
  const g=getGroup(currentGroupId); if(!g){renderHome();return}
  showView("groupView");
  $("#groupHeader").innerHTML=`<div class="row card" style="padding:18px"><div><div class="eyebrow">TOURNAMENT GROUP</div><h2>${esc(g.name)}</h2><p>${g.teams.length} teams • ${state.matches.filter(m=>m.groupId===g.id).length} matches</p></div><div class="actions"><button class="secondary small-btn" data-new-match="${g.id}">＋ New Match</button><button class="ghost small-btn" data-action="home">← Home</button></div></div>`;
  document.querySelectorAll(".tab").forEach(t=>t.classList.toggle("active",t.dataset.tab===currentTab));
  const c=$("#groupContent");
  if(currentTab==="teams")renderTeams(c,g);
  if(currentTab==="matches")renderMatches(c,g);
  if(currentTab==="points")renderPoints(c,g);
  if(currentTab==="leaders")renderLeaders(c,g);
}
function renderTeams(c,g){
  c.innerHTML=`<div class="section-head"><h2>Teams</h2><p>Every team has exactly 2 batsmen and exactly 2 bowlers.</p></div><div class="actions"><button class="primary" data-new-team="${g.id}">＋ Add Team</button></div><div class="cards-list" style="margin-top:12px">${g.teams.length?g.teams.map(t=>`<div class="team-card card"><div class="row"><div><h3>${esc(t.name)}</h3><div class="muted tiny">2 batsmen • 2 bowlers</div></div><span class="badge">TEAM</span></div><div class="panel" style="margin-top:12px;margin-bottom:0"><div class="row"><div><b>Batsmen</b><div class="muted tiny">${esc(t.batsmen[0])} • ${esc(t.batsmen[1])}</div></div><div><b>Bowlers</b><div class="muted tiny">${esc(t.bowlers[0])} • ${esc(t.bowlers[1])}</div></div></div></div><div class="actions"><button class="ghost small-btn" data-edit-team="${g.id}|${t.id}">Edit</button><button class="danger small-btn" data-delete-team="${g.id}|${t.id}">Delete</button></div></div>`).join(""):`<div class="empty">No teams in this group yet.</div>`}</div>`;
}
function renderMatches(c,g){
  const ms=state.matches.filter(m=>m.groupId===g.id).sort((a,b)=>b.createdAt-a.createdAt);
  c.innerHTML=`<div class="section-head"><h2>Matches</h2><p>Completed matches are permanently kept and update the tournament tables and leaderboards.</p></div><div class="cards-list">${ms.length?ms.map(m=>matchCard(m,g)).join(""):`<div class="empty">No matches yet. Add at least 2 teams, then start a match.</div>`}</div>`;
}
function matchCard(m,g){
  const a=getTeam(g.id,m.teamAId),b=getTeam(g.id,m.teamBId);const ia=m.innings[0],ib=m.innings[1];
  return `<div class="match-card card"><div class="row"><span class="badge ${m.status==="completed"?"done":"live"}">${m.status==="completed"?"COMPLETED":"LIVE"}</span><span class="muted tiny">${fmtDate(m.createdAt)}</span></div><div class="match-score" style="margin:16px 0"><div><div class="team-name">${esc(a?.name||"Deleted Team")}</div><div class="score">${ia?.runs??0}</div><div class="muted tiny">${oversText(ia?.balls||0)} ov</div></div><div class="versus">VS</div><div><div class="team-name">${esc(b?.name||"Deleted Team")}</div><div class="score">${ib?.runs??0}</div><div class="muted tiny">${oversText(ib?.balls||0)} ov</div></div></div>${m.status==="completed"?`<div class="panel"><b>${m.winnerId==="TIE"?"Match Tied":`Winner: ${esc(getTeam(g.id,m.winnerId)?.name||"Unknown")}`}</b><div class="muted tiny">2 points to winner • NRR updated</div></div>`:""}<div class="actions"><button class="${m.status==="completed"?"secondary":"primary"} small-btn" data-open-match="${m.id}">${m.status==="completed"?"View Summary":"Continue Scoring"}</button><button class="danger small-btn" data-delete-match="${m.id}">Delete Match</button></div></div>`;
}
function renderPoints(c,g){
  const rows=groupRankings(g.id);
  c.innerHTML=`<div class="section-head"><h2>Automatic Points Table</h2><p>Only teams that actually played a completed match receive PLD/W/L. NRR = Runs Scored/Overs Faced − Runs Conceded/Overs Bowled.</p></div><div class="panel table-wrap"><table class="data-table"><thead><tr><th>#</th><th>Team</th><th>PLD</th><th>W</th><th>L</th><th>Pts</th><th>Runs</th><th>NRR</th></tr></thead><tbody>${rows.map((r,i)=>`<tr><td class="rank">${i+1}</td><td><b>${esc(r.team.name)}</b></td><td>${r.played}</td><td>${r.wins}</td><td>${r.losses}</td><td><b>${r.points}</b></td><td>${r.runs}</td><td>${r.nrr.toFixed(3)}</td></tr>`).join("")}</tbody></table></div>`;
}
function renderLeaders(c,g){
  const lb=leaderboards(g.id);
  c.innerHTML=`<div class="section-head"><h2>Leaderboards</h2><p>Totals are automatically accumulated from all completed matches.</p></div><div class="panel table-wrap"><h3>🏏 Most Runs</h3><table class="data-table"><thead><tr><th>#</th><th>Batsman</th><th>Team</th><th>Runs</th><th>Balls</th></tr></thead><tbody>${lb.bats.length?lb.bats.map((x,i)=>`<tr><td class="rank">${i+1}</td><td>${esc(x.name)}</td><td>${esc(x.team)}</td><td><b>${x.runs}</b></td><td>${x.balls}</td></tr>`).join(""):`<tr><td colspan="5">No completed match data yet.</td></tr>`}</tbody></table></div><div class="panel table-wrap"><h3>🎯 Most Wickets</h3><table class="data-table"><thead><tr><th>#</th><th>Bowler</th><th>Team</th><th>Wickets</th><th>Balls</th></tr></thead><tbody>${lb.bowls.length?lb.bowls.map((x,i)=>`<tr><td class="rank">${i+1}</td><td>${esc(x.name)}</td><td>${esc(x.team)}</td><td><b>${x.wickets}</b></td><td>${x.balls}</td></tr>`).join(""):`<tr><td colspan="5">No completed match data yet.</td></tr>`}</tbody></table></div>`;
}
function newGroupForm(id){
  const g=id?getGroup(id):null;
  modal(`<h3>${g?"Edit Group":"New Group"}</h3><form id="groupForm" class="form-grid"><div class="field full"><label>Group name</label><input id="groupName" required maxlength="60" value="${esc(g?.name||"")}"></div><div class="actions field full"><button class="primary">${g?"Save Changes":"Create Group"}</button><button type="button" class="ghost" data-close-modal>Cancel</button></div></form>`);
  $("#groupForm").onsubmit=e=>{e.preventDefault();const name=$("#groupName").value.trim();if(!name)return;if(g)g.name=name;else state.groups.push({id:uid(),name,teams:[]});save();closeModal();renderHome();toast(g?"Group updated":"Group created")};
}
function newTeamForm(gid,tid){
  const g=getGroup(gid),t=tid?getTeam(gid,tid):null;
  modal(`<h3>${t?"Edit Team":"Add Team"}</h3><p class="tiny muted">Exactly 2 batsmen and 2 bowlers are required.</p><form id="teamForm" class="form-grid" style="margin-top:14px"><div class="field full"><label>Team name</label><input id="teamName" required maxlength="60" value="${esc(t?.name||"")}"></div><div class="field"><label>Batsman 1</label><input id="bat1" required value="${esc(t?.batsmen?.[0]||"")}"></div><div class="field"><label>Batsman 2</label><input id="bat2" required value="${esc(t?.batsmen?.[1]||"")}"></div><div class="field"><label>Bowler 1</label><input id="bowl1" required value="${esc(t?.bowlers?.[0]||"")}"></div><div class="field"><label>Bowler 2</label><input id="bowl2" required value="${esc(t?.bowlers?.[1]||"")}"></div><div class="actions field full"><button class="primary">${t?"Save Changes":"Add Team"}</button><button type="button" class="ghost" data-close-modal>Cancel</button></div></form>`);
  $("#teamForm").onsubmit=e=>{e.preventDefault();const vals=["teamName","bat1","bat2","bowl1","bowl2"].map(x=>$("#"+x).value.trim());if(vals.some(x=>!x)){toast("Please fill every field");return}const obj={id:t?.id||uid(),name:vals[0],batsmen:[vals[1],vals[2]],bowlers:[vals[3],vals[4]]};if(t)Object.assign(t,obj);else g.teams.push(obj);save();closeModal();renderGroup();toast(t?"Team updated":"Team added")};
}
function newMatchForm(gid){
  const g=getGroup(gid);if(g.teams.length<2){toast("Add at least 2 teams first");return}
  const opts=g.teams.map(t=>`<option value="${t.id}">${esc(t.name)}</option>`).join("");
  modal(`<h3>Start New Match</h3><p class="tiny muted">3 overs / 18 balls per innings. Both innings always complete all 18 balls.</p><form id="matchForm" class="form-grid" style="margin-top:14px"><div class="field"><label>Team A</label><select id="teamA">${opts}</select></div><div class="field"><label>Team B</label><select id="teamB">${opts}</select></div><div class="field full"><label>Batting first</label><select id="batFirst"><option value="A">Team A</option><option value="B">Team B</option></select></div><div class="actions field full"><button class="primary">Start Match</button><button type="button" class="ghost" data-close-modal>Cancel</button></div></form>`);
  $("#matchForm").onsubmit=e=>{e.preventDefault();const A=$("#teamA").value,B=$("#teamB").value;if(A===B){toast("Select two different teams");return}const first=$("#batFirst").value==="A"?A:B,second=first===A?B:A;const m=makeMatch(gid,first,second);state.matches.push(m);save();closeModal();currentGroupId=gid;currentTab="matches";currentMatchId=m.id;renderMatch();toast("New match started — previous matches remain saved")};
}
function makeInnings(gid,batId,bowlId){
  const bat=getTeam(gid,batId),bowl=getTeam(gid,bowlId);
  return {batTeamId:batId,bowlTeamId:bowlId,runs:0,balls:0,wickets:0,batsmen:bat.batsmen.map(n=>({name:n,runs:0,balls:0,out:false})),bowlers:bowl.bowlers.map(n=>({name:n,balls:0,wickets:0})),ballsLog:[],currentBatsman:0,currentBowler:0};
}
function makeMatch(gid,first,second){return {id:uid(),groupId:gid,teamAId:first,teamBId:second,createdAt:Date.now(),status:"live",currentInnings:0,innings:[makeInnings(gid,first,second),makeInnings(gid,second,first)],history:[]}}
function renderMatch(){
  const m=state.matches.find(x=>x.id===currentMatchId);if(!m){renderHome();return}
  showView("matchView");
  const g=getGroup(m.groupId),a=getTeam(g.id,m.teamAId),b=getTeam(g.id,m.teamBId);
  if(m.status==="completed"){renderSummary(m,g,a,b);return}
  const inn=m.innings[m.currentInnings],bat=getTeam(g.id,inn.batTeamId),bowl=getTeam(g.id,inn.bowlTeamId);
  const target=m.currentInnings===1?m.innings[0].runs+1:null,remaining=18-inn.balls;
  $("#matchContent").innerHTML=`<div class="row" style="margin-bottom:12px"><button class="ghost small-btn" data-action="back-group">← Group</button><span class="badge live">LIVE • Innings ${m.currentInnings+1}/2</span></div>${m.currentInnings===1?`<div class="panel"><div class="row"><b>1st Innings: ${esc(getTeam(g.id,m.innings[0].batTeamId)?.name||"")}</b><b>${m.innings[0].runs}</b></div><div class="muted tiny">Target: ${target} • Balls remaining: ${remaining}</div></div>`:""}<div class="score-panel"><div class="muted tiny">Batting: ${esc(bat.name)} • Bowling: ${esc(bowl.name)}</div><div class="score-main">${inn.runs}</div><div class="score-meta">${oversText(inn.balls)} overs • ${inn.balls}/18 balls • ${inn.wickets} wicket(s) • ${remaining} balls remaining</div>${target?`<div class="accent-text tiny" style="margin-top:8px;font-weight:900">Target ${target} — ${inn.runs>=target?"TARGET REACHED, BUT ALL 18 BALLS CONTINUE":"Need "+(target-inn.runs)+" run(s)"}</div>`:""}</div><div class="live-tools"><div class="panel"><b>Current Batsman</b><select id="batSelect" class="select-like" style="width:100%;margin-top:8px">${inn.batsmen.map((x,i)=>`<option value="${i}" ${i===inn.currentBatsman?"selected":""}>${esc(x.name)} — ${x.runs} (${x.balls})${x.out?" • OUT":""}</option>`).join("")}</select></div><div class="panel"><b>Current Bowler</b><select id="bowlSelect" class="select-like" style="width:100%;margin-top:8px">${inn.bowlers.map((x,i)=>`<option value="${i}" ${i===inn.currentBowler?"selected":""}>${esc(x.name)} — ${x.balls} balls, ${x.wickets} wkts</option>`).join("")}</select></div></div><div class="panel"><div class="row"><b>Over / Balls</b><span class="muted tiny">Ball ${inn.balls+1} of 18</span></div><div class="over-strip">${inn.ballsLog.length?inn.ballsLog.map(x=>`<div class="ball ${x.wicket?"wicket":"runs"}">${x.wicket?"W":x.runs}</div>`).join(""):`<span class="muted tiny">No balls yet</span>`}</div><div class="scoring-grid">${[0,1,2,3,4,5,6].map(r=>`<button class="run-btn" data-score="${r}">${r}</button>`).join("")}<button class="run-btn wicket" data-wicket>Wicket −5</button><button class="run-btn undo" data-undo ${m.history.length?"":"disabled"}>↶ Undo</button><button class="run-btn wide" data-end-over ${inn.balls%6===0&&inn.balls>0?"":"disabled"}>Bowler</button><button class="run-btn" data-share-match>↗ Share</button></div></div><div class="panel"><h3>Batsmen</h3>${inn.batsmen.map(x=>`<div class="bat-row"><div><b>${esc(x.name)}</b> ${x.out?'<span class="danger-text">OUT</span>':""}</div><b>${x.runs}</b><span class="muted">${x.balls} balls</span></div>`).join("")}</div><div class="panel"><h3>Bowlers</h3>${inn.bowlers.map(x=>`<div class="bowl-row"><div><b>${esc(x.name)}</b></div><span class="muted">${x.balls} balls</span><b>${x.wickets} W</b></div>`).join("")}</div>`;
  $("#batSelect").onchange=e=>{inn.currentBatsman=+e.target.value;save();renderMatch()};
  $("#bowlSelect").onchange=e=>{inn.currentBowler=+e.target.value;save();renderMatch()};
}
function pushHistory(m){m.history.push(JSON.stringify({innings:m.innings,currentInnings:m.currentInnings,status:m.status,winnerId:m.winnerId}));if(m.history.length>30)m.history.shift()}
function scoreBall(runs,wicket=false){
  const m=state.matches.find(x=>x.id===currentMatchId);if(!m||m.status==="completed")return;
  const inn=m.innings[m.currentInnings];if(inn.balls>=18){advanceInnings(m);return}
  pushHistory(m);
  const bat=inn.batsmen[inn.currentBatsman],bowl=inn.bowlers[inn.currentBowler];
  inn.runs+=runs+(wicket?-5:0);inn.balls++;bat.runs+=runs;bat.balls++;bowl.balls++;
  if(wicket){inn.wickets++;bowl.wickets++;bat.out=true}
  inn.ballsLog.push({runs,wicket,bat:bat.name,bowler:bowl.name});
  if(wicket||(runs%2===1))inn.currentBatsman=inn.currentBatsman===0?1:0;
  // Automatic bowler rotation after every completed over (6 and 12 balls).
  if(inn.balls%6===0&&inn.balls<18){inn.currentBatsman=inn.currentBatsman===0?1:0;inn.currentBowler=inn.currentBowler===0?1:0;}
  save();
  if(inn.balls>=18)advanceInnings(m);else renderMatch();
}
function rotateBowler(){
  const m=state.matches.find(x=>x.id===currentMatchId);if(!m||m.status==="completed")return;
  const inn=m.innings[m.currentInnings];
  if(inn.balls===0||inn.balls%6!==0||inn.balls>=18)return;
  inn.currentBowler=inn.currentBowler===0?1:0;save();renderMatch();toast(`Bowler changed to ${inn.bowlers[inn.currentBowler].name}`);
}
function advanceInnings(m){if(m.currentInnings===0){m.currentInnings=1;save();toast("1st innings complete — 2nd innings started");renderMatch()}else finishMatch(m)}
function finishMatch(m){m.status="completed";const a=m.innings[0].runs,b=m.innings[1].runs;m.winnerId=a===b?"TIE":(a>b?m.innings[0].batTeamId:m.innings[1].batTeamId);save();renderGroup();currentTab="matches";renderGroup();currentMatchId=m.id;renderMatch();toast("Match completed — summary and table saved")}
function undo(){const m=state.matches.find(x=>x.id===currentMatchId);if(!m||!m.history.length)return;const snap=JSON.parse(m.history.pop());m.innings=snap.innings;m.currentInnings=snap.currentInnings;m.status=snap.status;m.winnerId=snap.winnerId;save();renderMatch();toast("Last ball undone")}
function renderSummary(m,g,a,b){
  const i1=m.innings[0],i2=m.innings[1],winner=m.winnerId==="TIE"?"Match Tied":getTeam(g.id,m.winnerId)?.name||"Unknown";
  $("#matchContent").innerHTML=`<div class="row" style="margin-bottom:12px"><button class="ghost small-btn" data-action="back-group">← Group</button><span class="badge done">COMPLETED</span></div><div class="hero card" style="margin-bottom:12px"><div><div class="eyebrow">COMPLETE MATCH SUMMARY</div><h1 style="font-size:34px">${esc(winner)}</h1><p>${fmtDate(m.createdAt)} • 3 overs each • 18 balls each</p></div><button class="secondary" data-share-match>↗ Share Summary</button></div><div class="match-score card" style="padding:22px;margin-bottom:12px"><div><div class="team-name">${esc(a.name)}</div><div class="score">${i1.runs}</div><div class="muted">${i1.wickets} W • ${oversText(i1.balls)} ov</div></div><div class="versus">VS</div><div><div class="team-name">${esc(b.name)}</div><div class="score">${i2.runs}</div><div class="muted">${i2.wickets} W • ${oversText(i2.balls)} ov</div></div></div>${summaryInnings(i1,g)}${summaryInnings(i2,g)}<div class="actions"><button class="danger" data-delete-match="${m.id}">Delete Match</button><button class="ghost" data-action="back-group">Back to Group</button></div>`;
}
function summaryInnings(i,g){return `<div class="panel"><h3>${esc(getTeam(g.id,i.batTeamId)?.name||"")} — Innings</h3><div class="muted tiny">${i.runs} runs • ${i.balls} balls • ${i.wickets} wickets</div><div style="margin-top:10px">${i.batsmen.map(b=>`<div class="bat-row"><div><b>${esc(b.name)}</b> ${b.out?'<span class="danger-text">OUT</span>':""}</div><b>${b.runs}</b><span class="muted">${b.balls} balls</span></div>`).join("")}</div><h3 style="margin-top:16px">Bowling</h3>${i.bowlers.map(b=>`<div class="bowl-row"><div><b>${esc(b.name)}</b></div><span class="muted">${b.balls} balls</span><b>${b.wickets} W</b></div>`).join("")}</div>`}
function modal(html){$("#modalRoot").innerHTML=`<div class="modal-backdrop"><div class="modal">${html}</div></div>`}
function closeModal(){$("#modalRoot").innerHTML=""}
function confirmBox(title,text,onYes){modal(`<button class="modal-close" data-close-modal>×</button><h3>${title}</h3><p>${text}</p><div class="actions" style="margin-top:18px"><button class="danger" id="confirmYes">Yes, Delete</button><button class="ghost" data-close-modal>Cancel</button></div>`);$("#confirmYes").onclick=()=>{onYes();closeModal()}}
async function shareText(title,text){try{if(navigator.share)await navigator.share({title,text,url:location.href});else{await navigator.clipboard.writeText(text+" "+location.href);toast("Share text + app link copied")}}catch(e){}}
function shareMatch(){const m=state.matches.find(x=>x.id===currentMatchId);if(!m)return;const g=getGroup(m.groupId),a=getTeam(g.id,m.innings[0].batTeamId),b=getTeam(g.id,m.innings[1].batTeamId);const winner=m.winnerId==="TIE"?"Match Tied":getTeam(g.id,m.winnerId)?.name;shareText("Mr Zealous Match Summary",`Mr Zealous • ${a?.name} ${m.innings[0].runs} - ${m.innings[1].runs} ${b?.name} • ${winner}. Open app:`)}
async function shareApp(){shareText("Mr Zealous", "Install/use Mr Zealous Cricket Tournament App:")}
function deleteGroup(id){const g=getGroup(id);confirmBox("Delete Group?",`This will permanently delete "${g.name}" and all matches in this group.`,()=>{state.groups=state.groups.filter(x=>x.id!==id);state.matches=state.matches.filter(x=>x.groupId!==id);save();renderHome();toast("Group deleted")})}
function deleteTeam(gid,tid){const g=getGroup(gid),t=getTeam(gid,tid);const has=state.matches.some(m=>m.groupId===gid&&(m.teamAId===tid||m.teamBId===tid));confirmBox("Delete Team?",`Delete "${t.name}"? ${has?"Past matches will remain, but the team will show as deleted in those records.":""}`,()=>{g.teams=g.teams.filter(x=>x.id!==tid);save();renderGroup();toast("Team deleted")})}
function deleteMatch(id){const m=state.matches.find(x=>x.id===id);if(!m)return;confirmBox("Delete Match?","This permanently removes the match. Points, NRR and leaderboards are recalculated from the remaining completed matches.",()=>{state.matches=state.matches.filter(x=>x.id!==id);save();if(currentMatchId===id){currentMatchId=null;currentTab="matches";renderGroup()}else renderGroup();toast("Match deleted")})}
document.addEventListener("click",e=>{
  const a=e.target.closest("[data-action]");if(a){const act=a.dataset.action;if(act==="new-group")newGroupForm();if(act==="home"){currentGroupId=null;renderHome()}if(act==="back-group"){currentTab="matches";renderGroup()}if(act==="share-app")shareApp()}
  const oe=e.target.closest("[data-open-group]");if(oe){currentGroupId=oe.dataset.openGroup;currentTab="teams";renderGroup()}
  const eg=e.target.closest("[data-edit-group]");if(eg)newGroupForm(eg.dataset.editGroup);
  const dg=e.target.closest("[data-delete-group]");if(dg)deleteGroup(dg.dataset.deleteGroup);
  const nt=e.target.closest("[data-new-team]");if(nt)newTeamForm(nt.dataset.newTeam);
  const et=e.target.closest("[data-edit-team]");if(et){const [g,t]=et.dataset.editTeam.split("|");newTeamForm(g,t)}
  const dt=e.target.closest("[data-delete-team]");if(dt){const [g,t]=dt.dataset.deleteTeam.split("|");deleteTeam(g,t)}
  const nm=e.target.closest("[data-new-match]");if(nm)newMatchForm(nm.dataset.newMatch);
  const om=e.target.closest("[data-open-match]");if(om){currentMatchId=om.dataset.openMatch;renderMatch()}
  const dm=e.target.closest("[data-delete-match]");if(dm)deleteMatch(dm.dataset.deleteMatch);
  const tab=e.target.closest("[data-tab]");if(tab){currentTab=tab.dataset.tab;renderGroup()}
  const sc=e.target.closest("[data-score]");if(sc)scoreBall(+sc.dataset.score,false);
  const wk=e.target.closest("[data-wicket]");if(wk)scoreBall(0,true);
  const un=e.target.closest("[data-undo]");if(un)undo();
  const sh=e.target.closest("[data-share-match]");if(sh)shareMatch();
  const close=e.target.closest("[data-close-modal]");if(close)closeModal();
  const eo=e.target.closest("[data-end-over]");if(eo)rotateBowler();
});
$("#modalRoot").addEventListener("click",e=>{if(e.target.classList.contains("modal-backdrop"))closeModal()});
window.addEventListener("beforeunload",save);
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js").catch(()=>{}));
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferredInstall=e;$("#installBtn").classList.remove("hidden")});
$("#installBtn").onclick=async()=>{if(!deferredInstall)return;deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;$("#installBtn").classList.add("hidden")};
renderHome();
})();
