// Ticketed loopback performances. Only the room can grant a chair. The server
// sends an arrival time and a seat once, and both sides follow the same aisle.
(() => {
  "use strict";
  const BL=window.BL,{label,route,pose}=BL.maxisStage;
  const url="/__maxis";
  const create=({room,avatar,panel,camera,pilot,select,exit,onOpen,crowd,load})=>{
    const life=new AbortController(),card=document.createElement("dialog"),bar=document.createElement("section");
    card.className="mx-ticket";card.setAttribute("aria-labelledby","mx-heading");
    card.innerHTML=`<section class="mx-house">
      <header><span class="mx-logo">M</span><div><strong>MAXIS CLUB</strong><small>DSB LAND &nbsp; / &nbsp; LOCAL SCREENING</small></div>
      <button type="button" data-exit aria-label="Leave screening">×</button></header>
      <h2 id="mx-heading">Choose your seat</h2>
      <div class="mx-legend"><span>Available</span><span>Occupied</span><span>Selected</span></div>
      <div class="mx-screen">SCREEN</div><div class="mx-auditorium" aria-label="Seats"></div>
      <div class="mx-foot"><span data-count>Connecting…</span><button data-best>Best available</button></div>
    </section><section class="mx-stub">
      <strong>ADMIT ONE</strong><div class="mx-number" aria-live="polite">—</div>
      <div class="mx-zone">Select an open chair</div><p data-hint>Choose a spot or let us suggest a view.</p>
      <div class="mx-code" aria-hidden="true"></div>
      <output role="status"></output><button data-claim disabled>Reserve seat</button>
      <small>Stay seated during the show. Voice is private between linked guests.</small>
    </section>`;
    bar.className="mx-pass";bar.hidden=true;
    bar.innerHTML=`<button data-ticket aria-label="Your ticket and exit"></button><button data-voice>Private voice</button><button data-silence hidden>Mute mic</button>
      <dialog data-confirm aria-labelledby="mx-exit-heading"><h2 id="mx-exit-heading">Leave screening?</h2>
      <p>Your seat will be released and private voice will disconnect.</p>
      <button data-stay>Keep watching</button> <button data-out>Leave screening</button></dialog>
      <div class="mx-aisle"><span></span><button data-skip>Skip to seat</button><progress aria-label="Walk to seat" max="1"></progress></div>
      <dialog aria-labelledby="mx-voice-heading"><button data-back aria-label="Close">×</button>
      <small>MAXIS CLUB &nbsp; / &nbsp; <b></b></small><h2 id="mx-voice-heading">Private voice</h2>
      <p>Both guests must agree to link. Nearby guests hear only the film. Links work on the way to your seat, too.</p>
      <div data-people></div><button data-mic disabled aria-pressed="false">Turn on mic</button><output role="status">Mic off</output>
      <button data-leave>Leave screening</button></dialog>`;
    document.body.append(card,bar);
    const el=s=>card.querySelector(s),get=s=>bar.querySelector(s);
    const map=el(".mx-auditorium"),claim=el("[data-claim]"),message=el("output"),best=el("[data-best]");
    const confirm=get("[data-confirm]"),voice=get("[aria-labelledby=mx-voice-heading]"),silence=get("[data-silence]"),link=get("[data-voice]"),aisle=get(".mx-aisle"),pass=get("[data-ticket]");
    const seats=[],places=Array(50).fill(null),listeners=life.signal;
    let key="",id=0,choice=-1,own=null,walking=null,closed=false,connected=false,pending=false,started=false,requests=0;
    const post=data=>fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data),signal:listeners});
    const send=async(op,data={})=>{
      try{
        const res=await post({key,op,...data});
        if(closed)return;
        if(res.status===409){
          if(choice!==data.seat)return;
          choice=-1;pending=false;paint();message.textContent="Someone just took that seat. Pick another.";
        }else if(!res.ok&&!(res.status===404||op==="voice"&&res.status===403))lost();
      }catch{lost();}
    };
    const links=BL.maxisLinks.create(voice,send);
    const controls=on=>{panel.hidden=!on;document.body.classList.toggle("mx-admitting",!on);onOpen(!on);};
    const stop=()=>{
      if(closed)return;
      closed=true;life.abort();links.dispose();voice.close();confirm.close();bar.hidden=true;
      if(own)room.seats[own.seat].act=null;
    };
    const leave=()=>{stop();card.close();exit();};
    const lost=()=>{
      if(closed)return;
      stop();controls(false);
      if(!card.open)card.showModal();
      connected=false;pending=false;choice=-1;paint();
      message.textContent="Screening disconnected. Your seat was released.";
      claim.disabled=false;claim.textContent="Reconnect";claim.onclick=()=>location.reload();
    };
    const choose=i=>{
      if(pending||!connected||places[i])return;
      choice=i;message.textContent="";paint();
    };
    const paint=()=>{
      let free=0;
      for(const [i,b] of seats.entries()){
        const taken=!!places[i],selected=i===choice;
        b.disabled=!connected||taken||pending;
        b.classList.toggle("busy",taken);b.setAttribute("aria-pressed",String(selected));
        b.setAttribute("aria-label",label(i)+(taken?" occupied":" available"));
        b.title=label(i)+(taken?" · Occupied":"");if(!taken)free++;
      }
      el("[data-count]").textContent=connected?free+" of 50 available":"Offline";
      best.disabled=!connected||!free||pending;
      el(".mx-number").textContent=choice<0?"—":label(choice);
      el(".mx-zone").textContent=choice<0?"Select an open chair":choice<40?"Main floor · Row "+label(choice)[0]:choice<46?(choice<43?"Left":"Right")+" gallery":"Bar lounge";
      el("[data-hint]").textContent=choice<0?"Choose a spot or let us suggest a view.":choice>=46?"Raised seats at the back.":choice>=40?"A side view above the crowd.":choice<16?"Close to the screen.":choice<32?"A balanced view of the stage.":"A little higher, near the exit.";
      claim.disabled=choice<0||pending||!connected;
      claim.textContent=pending?"Reserving…":choice<0?"Reserve seat":"Reserve "+label(choice);
      if(!free&&connected)message.textContent="House full. Open seats will appear here.";
      else if(message.textContent.startsWith("House full"))message.textContent="A seat just opened up.";
    };
    const row=(indices,title)=>{
      const div=document.createElement("div");div.className="mx-tier";
      div.setAttribute("role","group");div.setAttribute("aria-label",title);
      for(const i of indices){
        const b=document.createElement("button");seats[i]=b;
        b.disabled=true;b.textContent=label(i);b.onclick=()=>choose(i);div.append(b);
      }
      map.append(div);
    };
    for(let i=0;i<40;i+=8)row([i+3,i+2,i+1,i,i+4,i+5,i+6,i+7],"Row "+label(i)[0]);
    row([40,41,42,43,44,45],"Side galleries");row([46,47,48,49],"Bar lounge");
    best.onclick=()=>{
      let score=Infinity,pick=-1;
      room.seats.forEach((s,i)=>{const d=Math.abs(s.x)+Math.abs(s.z+2);if(!places[i]&&d<score){score=d;pick=i;}});
      if(pick>=0)choose(pick);
    };
    map.onkeydown=e=>{
      const buttons=Array.from(map.querySelectorAll("button")),from=buttons.indexOf(e.target);
      if(from<0||!e.key.startsWith("Arrow"))return;
      e.preventDefault();
      const a=e.target.getBoundingClientRect(),horizontal=e.key==="ArrowLeft"||e.key==="ArrowRight";
      const sign=e.key==="ArrowUp"||e.key==="ArrowLeft"?-1:1;
      let score=Infinity,pick;
      for(const b of buttons)if(!b.disabled){
        const r=b.getBoundingClientRect(),dx=r.x-a.x,dy=r.y-a.y;
        if((horizontal?dx:dy)*sign<=1)continue;
        const d=horizontal?Math.abs(dx)+10*Math.abs(dy):Math.abs(dx)+2*Math.abs(dy);
        if(d<score){pick=b;score=d;}
      }
      pick?.focus();
    };
    claim.onclick=()=>{
      if(choice<0||pending)return;
      pending=true;paint();send("reserve",{seat:choice,look:avatar.traits.name});
    };
    const finish=()=>{
      if(!walking||closed)return;
      walking=null;aisle.hidden=true;pilot.endLook();controls(true);
      const seat=room.seats[own.seat];
      if(!select(seat)){leave();return;}
      seat.act=()=>true;
      send("arrived");
    };
    const enter=v=>{
      own=v;
      const seat=room.seats[v.seat],path=route(room,seat,v.seat);
      walking={seat,path,body:avatar,hip:avatar.baseY,y:seat.y+avatar.traits.height*.08,
        actor:{},phase:0,arms:[avatar.parts.armL,avatar.parts.armR].map((arm,i)=>({arm,side:i?-1:1,rest:arm.rotation.x}))};
      card.close();bar.hidden=false;
      const name=label(v.seat);
      pass.textContent="Seat "+name+" · Exit";pass.setAttribute("aria-label","Seat "+name+", leave screening");get("dialog b").textContent="SEAT "+name+" · GUEST "+id;
      get(".mx-aisle span").textContent="Walking to "+name;
      if(matchMedia("(prefers-reduced-motion: reduce)").matches)finish();
    };
    const receive=msg=>{
      if(msg.key){key=msg.key;id=msg.id;return;}
      if(msg.audio){links.hear(msg);return;}
      const now=performance.now();places.fill(null);
      for(const v of msg.occupied){
        if(v.id)v.since=now-Math.max(0,msg.now-v.start);
        places[v.seat]=v;
      }
      connected=true;crowd.assign(places,id);
      if(!own){
        const reserved=places.find(v=>v?.id===id);
        if(reserved)enter(reserved);
        else{
          if(choice>=0&&places[choice]){choice=-1;pending=false;message.textContent="That seat just filled. Choose another.";}
          paint();
        }
      }
      if(own)requests=links.update(id,msg);
    };
    const connect=async()=>{
      try{
        const r=await post({op:"join"});if(!r.ok)throw Error();
        const reader=r.body.pipeThrough(new TextDecoderStream()).getReader();
        let line="";
        while(!closed){
          const {done,value}=await reader.read();if(done)break;
          line+=value;const lines=line.split("\n");line=lines.pop();
          for(const entry of lines)if(entry&&!closed)receive(JSON.parse(entry));
        }
      }catch{}
      lost();
    };
    const open=()=>{links.resume();voice.showModal();get("[data-back]").focus();};
    pass.onclick=()=>confirm.showModal();get("[data-stay]").onclick=()=>confirm.close();
    get("[data-out]").onclick=leave;silence.onclick=links.mute;
    link.onclick=open;get("[data-back]").onclick=()=>voice.close();
    get("[data-skip]").onclick=finish;get("[data-leave]").onclick=el("[data-exit]").onclick=leave;
    card.oncancel=e=>{e.preventDefault();leave();};
    for(const node of [card,bar])node.onkeydown=e=>e.stopPropagation();
    window.addEventListener("pagehide",lost,{signal:listeners});
    const update=dt=>{
      if(!started){
        started=true;controls(false);card.showModal();connect();
        fetch("/src/media/studio-sample.mp4",{signal:listeners}).then(r=>r.ok?r.blob():null)
          .then(blob=>{if(!closed&&blob)load(blob,"Studio screening");}).catch(()=>{});
      }
      if(closed)return;
      const text=requests?"Voice · "+requests+" new":links.active?"Voice · Live":"Private voice";
      if(silence.hidden===links.active)silence.hidden=!links.active;
      if(bar.classList.contains("mx-alert")!==!!requests)bar.classList.toggle("mx-alert",!!requests);
      if(link.textContent!==text)link.textContent=text;
      if(!walking)return;
      const d=walking.path[walking.path.length-1].d,at=(performance.now()-own.since)*.00345;
      if(at>=d){finish();return;}
      get("progress").value=at/d;
      pose(room,walking,at,0,dt);
      const p=avatar.root.position,c=camera.position,t=camera.target;
      const k=at<.25?1:1-Math.exp(-dt*10);
      // Rise over the landing while the camera clears the poster passage.
      const edge=Math.min(1,Math.max(0,(p.z-5.1)/2.55),Math.max(0,(9.5-p.z)/1.85));
      const limit=p.z+2.85-1.55*edge;
      c.x+=(p.x-c.x)*k;c.y+=(p.y+1.4+edge*1.14-c.y)*k;c.z+=(Math.min(17.42,limit)-c.z)*k;
      t.x=p.x;t.y=p.y+.24;t.z=p.z-1.3+edge*1.06;
    };
    return {update,fullscreen:on=>(on?panel:document.body).append(bar),get busy(){return !own||!!walking||voice.open||confirm.open;},get seat(){return own?.seat??-1;},
      dispose(){stop();document.body.classList.remove("mx-admitting");card.remove();bar.remove();}};
  };
  BL.maxisTicket={create};
})();
