"use strict";
const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
let state, electionTimer=null, seq=0;
function event(message,kind=""){const item=el("div","event "+kind);item.append(el("time","",String(++seq).padStart(3,"0")),el("strong","",message));$("events").prepend(item);while($("events").children.length>35)$("events").lastChild.remove();}
function resetRaft(){clearTimeout(electionTimer);electionTimer=null;seq=0;state={term:1,leader:1,nodes:Array.from({length:5},(_,i)=>({id:i+1,online:true,log:0})),commits:0,electing:false,candidate:null};$("events").replaceChildren();event("Cluster started. Node 1 is leader in term 1.","ok");event("All five nodes are available.");renderRaft();}
function onlineNodes(){return state.nodes.filter(n=>n.online);}
function renderRaft(){
 const online=onlineNodes().length;
 $("term").textContent=state.term;$("commits").textContent=state.commits;$("quorum").textContent=online+"/5";
 $("health").textContent=online<3?"No quorum":state.electing?"Electing":state.leader===null?"No leader":online===5?"Healthy":"Degraded";
 $("health").style.color=online<3?"#ff9ba7":state.electing?"#edbd79":"#57e3c0";
 const holder=$("nodes");holder.replaceChildren();
 for(const n of state.nodes){const role=!n.online?"Offline":state.leader===n.id?"Leader":state.candidate===n.id?"Candidate":"Follower";const b=el("button","node "+role.toLowerCase());b.type="button";b.title=(n.online?"Take offline":"Restore")+" node "+n.id;b.setAttribute("aria-label",b.title+" ("+role+", log length "+n.log+")");b.append(el("i","node-light"),el("b","","Node "+n.id),el("small","",role),el("small","","Log "+n.log));b.addEventListener("click",()=>toggleNode(n.id));holder.append(b);}
 $("crashLeader").disabled=state.leader===null;$("sendWrite").disabled=false;$("restoreAll").disabled=online===5;
 $("raftHint").textContent=online<3?"A majority is unavailable. Writes cannot commit until at least three nodes are online.":state.electing?"The candidate is requesting votes from available nodes.":state.leader===null?"Awaiting election. Restore nodes to regain quorum.":"Leader Node "+state.leader+" is accepting writes. Each committed entry requires at least three replicas.";
}
function finishElection(){
 electionTimer=null;const available=onlineNodes();const candidate=available.find(n=>n.id===state.candidate);
 if(!candidate||available.length<3){state.electing=false;state.candidate=null;event("Election interrupted. No eligible majority.","warn");renderRaft();if(available.length>=3)beginElection();return;}
 const votes=available.filter(n=>candidate.log>=n.log).length;
 if(votes<3){state.electing=false;state.candidate=null;event("Candidate did not receive a majority.","warn");renderRaft();beginElection();return;}
 state.leader=candidate.id;state.electing=false;state.candidate=null;event("Node "+candidate.id+" received "+votes+" votes; elected leader for term "+state.term+".","ok");
 for(const n of available)n.log=candidate.log;
 event("Available followers synchronized with leader log.");renderRaft();
}
function beginElection(){
 if(state.leader!==null||state.electing)return;
 if(onlineNodes().length<3){event("Election blocked: fewer than three nodes online.","warn");renderRaft();return;}
 const candidate=onlineNodes().slice().sort((a,b)=>b.log-a.log||a.id-b.id)[0];
 state.term++;state.electing=true;state.candidate=candidate.id;event("Node "+candidate.id+" requests votes for term "+state.term+".");renderRaft();electionTimer=setTimeout(finishElection,850);
}
function toggleNode(id){
 const n=state.nodes.find(n=>n.id===id);n.online=!n.online;
 if(!n.online){event("Node "+id+" went offline.","warn");if(state.leader===id){state.leader=null;event("Leader heartbeat lost. Election required.","warn");}}
 else {event("Node "+id+" restored.","ok");if(state.leader!==null){const leader=state.nodes.find(n=>n.id===state.leader);n.log=leader.log;event("Node "+id+" synchronized with leader.");}}
 if(state.electing&&(onlineNodes().length<3||state.candidate===id&&!n.online)){clearTimeout(electionTimer);electionTimer=null;state.candidate=null;state.electing=false;event("Election interrupted.","warn");}
 if(state.leader===null&&!state.electing)beginElection();renderRaft();
}
$("crashLeader").addEventListener("click",()=>{if(state.leader!==null)toggleNode(state.leader);});
$("sendWrite").addEventListener("click",()=>{const online=onlineNodes();if(state.leader===null){event("Client write rejected: no elected leader.","warn");return;}if(online.length<3){event("Client write not committed: "+online.length+"/5 nodes available; quorum requires 3.","warn");return;}state.commits++;for(const n of online)n.log=state.commits;event("Write #"+state.commits+" replicated to "+online.length+" nodes and committed.","ok");renderRaft();});
$("restoreAll").addEventListener("click",()=>{for(const n of state.nodes)if(!n.online){n.online=true;event("Node "+n.id+" restored.","ok");}if(state.leader!==null){const log=state.nodes.find(n=>n.id===state.leader).log;for(const n of state.nodes)n.log=log;event("Followers synchronized with leader.");}else if(!state.electing)beginElection();renderRaft();});
$("resetRaft").addEventListener("click",resetRaft);resetRaft();
function tokens(str){return str.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];}
function counts(words){const m=new Map();for(const w of words)m.set(w,(m.get(w)||0)+1);return m;}
function runMap(){const words=tokens($("mapInput").value),n=Number($("workerCount").value),buckets=Array.from({length:n},()=>[]);words.forEach((w,i)=>buckets[Math.min(n-1,Math.floor(i*n/Math.max(1,words.length)))].push(w));const reduced=new Map();$("mapWorkers").replaceChildren();for(let i=0;i<n;i++){const local=counts(buckets[i]);for(const [key,value] of local)reduced.set(key,(reduced.get(key)||0)+value);const card=el("div","worker-result");card.append(el("b","","Worker "+(i+1)+" · "+buckets[i].length+" tokens"),el("p","",[...local].map(([k,v])=>k+":"+v).join(" · ")||"No assigned tokens"));$("mapWorkers").append(card);}
 const sorted=[...reduced].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));$("mapResults").replaceChildren();$("mapTotal").textContent="· "+words.length+" tokens";if(!sorted.length){$("mapResults").append(el("p","","Enter text to produce a result."));return;}for(const [key,value] of sorted){const row=el("div","bar-row");const word=el("span","",key);word.title=key;const track=el("div","bar-track");const fill=el("div","bar-fill");fill.style.width=(value/sorted[0][1]*100)+"%";track.append(fill);row.append(word,track,el("b","",String(value)));$("mapResults").append(row);}}
$("runMap").addEventListener("click",runMap);$("workerCount").addEventListener("change",runMap);runMap();
const corpus=[
 {name:"Interview preparation",text:"I feel nervous about interviews and practice algorithms to gain confidence."},
 {name:"Learning progress",text:"I am proud of my progress studying and learning distributed systems."},
 {name:"Team communication",text:"I felt frustrated during a team project and wanted to communicate more clearly."},
 {name:"Balancing workload",text:"I feel overwhelmed with deadlines and need to organize my work and rest."}
];
const examples=["I feel nervous about interviews, but I am proud of my progress studying algorithms.","I feel overwhelmed by deadlines and want to organize my work.","I felt frustrated during a team project and want to communicate clearly."];
let ix=0;
const stop=new Set("i a an the to and of in is it am my me but with about for feel felt want wanted need more through".split(" "));
function features(t){return counts(tokens(t).filter(x=>!stop.has(x)));}
function cosine(a,b){let dot=0,aa=0,bb=0;for(const [k,v] of a){aa+=v*v;dot+=v*(b.get(k)||0);}for(const v of b.values())bb+=v*v;return aa&&bb?dot/Math.sqrt(aa*bb):0;}
function retrieve(){const f=features($("reflection").value);const ranked=corpus.map(c=>({...c,score:cosine(f,features(c.text))})).filter(c=>c.score>0).sort((a,b)=>b.score-a.score).slice(0,2);$("retrieval").replaceChildren();if(!ranked.length){$("retrieval").append(el("p","","No related synthetic reflection found. Try a different example."));return;}for(const c of ranked){const m=el("div","match");m.append(el("b","",c.name+" · word similarity "+c.score.toFixed(2)),el("p","",c.text));$("retrieval").append(m);}}
$("retrieve").addEventListener("click",retrieve);$("sampleReflection").addEventListener("click",()=>{$("reflection").value=examples[++ix%examples.length];retrieve();});retrieve();
const answers={
 help:"Available commands: about, skills, projects, raft, mapreduce, reflectai, experience, education, resume, contact, clear",
 about:"I'm Joshika Tatineni, an MS Computer Science student at the University at Buffalo on the Systems Track, graduating May 2027. I'm interested in software engineering, backend systems and distributed computing.",
 skills:"Java, C++, Python, Go, C, SQL | Data structures, algorithms, OOP, REST APIs, unit testing, debugging | RPC, concurrency, Raft, MapReduce, leader election, log replication | Spring Boot, PyTorch, Hugging Face, Sentence Transformers, Streamlit | MySQL, SQLite, Git, GitHub, GitLab CI/CD, Ollama | LLM integration, RAG, and semantic retrieval.",
 projects:"Distributed Raft Consensus System; Distributed MapReduce Framework; ReflectAI. Explore the three featured engineering projects and the labs above.",
 raft:"My Raft implementation used randomized election timeouts, voting, heartbeats, log replication and consensus with Go concurrency and RPC. The browser playground demonstrates majority voting and replicated writes, with simplified networking and recovery. Crash a leader to see the next term.",
 mapreduce:"I implemented a Go coordinator–worker architecture for concurrent processing, word count and inverted index. This lab demonstrates splitting input, local counts and reducing key totals.",
 reflectai:"ReflectAI classifies emotions with pretrained RoBERTa, retrieves relevant past reflections using MiniLM embeddings and cosine similarity, and supplies context to a local LLM using RAG. SQLite stores the reflections and Streamlit provides the interface.",
 experience:"YSquare Technologies, Software Engineering Intern: Java/Spring Boot/MySQL REST APIs for healthcare scheduling, unit testing, GitLab CI/CD, Angular 8–10 migration support and debugging.",
 education:"University at Buffalo, SUNY — MS Computer Science, Systems Track, May 2027. B.S. Abdur Rahman Crescent Institute — B.Tech Computer Science and Engineering.",
 resume:"Open the Résumé section below to view or download my current one-page PDF résumé.",
 contact:"Email: tatinenijoshika424@gmail.com\nGitHub: github.com/tatinenijoshika424\nLinkedIn: linkedin.com/in/joshika-t-18aa0b2b6"
};
function command(s){const cmd=s.trim().toLowerCase();if(!cmd)return;const log=$("terminalLog");if(cmd==="clear"){log.replaceChildren();return;}const block=el("div");block.append(el("div","prompt","visitor@cloud:~$ "+s),el("div","",Object.hasOwn(answers,cmd)?answers[cmd]:"Unknown command. Type help for available commands."));log.append(block);log.scrollTop=log.scrollHeight;}
$("terminalForm").addEventListener("submit",e=>{e.preventDefault();command($("command").value);$("command").value="";});
document.querySelectorAll("[data-command]").forEach(b=>b.addEventListener("click",()=>command(b.dataset.command)));

const links=[...document.querySelectorAll(".nav-link")];let targets=links.map(l=>document.querySelector(l.getAttribute("href"))).filter(Boolean);
function syncActive(){let current=targets[0];for(const s of targets)if(s.getBoundingClientRect().top<=100)current=s;links.forEach(l=>l.classList.toggle("active",l.getAttribute("href")==="#"+current.id));}
window.addEventListener("scroll",syncActive,{passive:true});syncActive();
