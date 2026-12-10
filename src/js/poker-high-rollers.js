// The High Rollers floor is the treasury's own ice slab. All table placements are in hall metres.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,S=BL.scene;
  const cream="#ffe4a1",green="#154438";
  // The two table rows mirror about the midpoint of the Treasury ceiling.
  const {bounds,deck:{centerX,centerZ,columnPitch}}=BL.pokerTreasuryLayout;
  const rowPitch=10.7,places=[];
  for(const kind of ["poker","blackjack"])for(const row of [1,-1])for(const side of [-1,1]){
    const index=places.length%4,poker=kind==="poker",z=centerZ+row*rowPitch/2;
    places.push({kind,index,x:centerX+side*columnPitch*(poker?.5:1.5),z,yaw:side*Math.PI/2,
      name:"hr-"+(poker?"p":"b")+(index+1),label:(poker?"Poker":"Blackjack")+" "+(index+1)});
  }
  const near=(x,z)=>places.find(q=>Math.abs(q.x-x)<3.65 && Math.abs(q.z-z)<4.25);
  const staff=(parent,x,z,yaw,watch=false)=>{
    const rig=BL.agent.create({groundAt:()=>0,x,z,managed:true,scale:BL.pokerModels.DEALER_SCALE});
    rig.poseManaged(1,x,0,z,yaw,0,false,true);
    if(rig.wear.fitted){rig.wear.outfit(watch?"security":"poker");
      // a guard watching the deck wears the floor's sunglasses and earpiece
      if(watch)rig.wear.piece("head",BL.pokerCrowdModels.watcher(),BL.clankerDress.FACE,"head");}
    S.addChild(parent,rig.root);return rig;
  };
  const bronze="#4e403c",champagne="#c2a778",walnut="#543c36",parchment="#f6e4bb";
  const oval=(a,b,profile,color,segments,emissive=0)=>{
    const g=M.lathe({profile,segments,color,emissive});
    for(let i=0;i<g.verts.length;i+=3){g.verts[i]*=a;g.verts[i+2]*=b;}
    return g;
  };
  // Draw the jacquard in a round loom space. Mapping that circle onto the carpet
  // follows the oval through every border, including the small counterturned vines.
  const rugWeave=(green,lite)=>{
    const canvas=document.createElement("canvas"),size=lite?512:1024;
    canvas.width=canvas.height=size;
    const c=canvas.getContext("2d"),tau=Math.PI*2,rand=BL.math.mulberry32(green?191:392);
    const ground=green?"#355853":"#754b56",ink=green?"#193939":"#402d3b";
    const leaf=green?"#829d88":"#bd9190",silk=green?"#d0bc8f":"#ceaf87",shade=green?"#486f64":"#895d66";
    c.scale(size/1024,size/1024);c.translate(512,512);
    const disc=(r,color)=>{c.beginPath();c.arc(0,0,r,0,tau);c.fillStyle=color;c.fill();};
    for(const [r,color] of [[513,ink],[506,silk],[502,ground],[496,leaf],[492,ink],[432,silk],[428,ground],
      [422,leaf],[419,ink],[411,shade],[404,ground]])disc(r,color);
    const motifs=new Map();
    const path=(d,color,width)=>{
      let p=motifs.get(d);
      if(!p){p=new Path2D(d);motifs.set(d,p);}
      if(width){c.lineWidth=width;c.strokeStyle=color;c.stroke(p);}
      else{c.fillStyle=color;c.fill(p);}
    };
    c.lineCap="round";c.lineJoin="round";
    // A floral damask in the field is most visible where the chairs part.
    c.save();c.beginPath();c.arc(0,0,404,0,tau);c.clip();
    for(let row=-5;row<=5;row++)for(let col=-5;col<=5;col++){
      c.save();c.translate(col*87+(row%2)*43.5,row*53);
      path("M0 -17 Q9 -7 0 0 Q-9 -7 0 -17 M-16 -5 Q-5 -7 -1 5 Q-12 5 -16 -5 M16 -5 Q5 -7 1 5 Q12 5 16 -5",shade);
      path("M-20 9 Q0 25 20 9",shade,1.6);c.restore();
    }
    c.restore();
    for(let i=0;i<32;i++){
      c.save();c.rotate(tau*i/32);c.translate(0,-464);
      for(const side of [-1,1]){
        c.save();c.scale(side,1);
        if(green){
          path("M0 16 L10 7 L10 0 L19 0 L19 -8 L29 -8 L29 -15 L44 -15",silk,2.7);
          path("M8 16 L18 8 L25 8 L25 1 L35 1 L35 -6 L45 -6",leaf,2);
        }else{
          path("M0 18 C9 9 12 -9 26 -12 C37 -15 42 -7 39 -2 C36 3 29 2 30 -3",silk,2.7);
          path("M11 5 Q13 -15 22 -18 Q22 -5 11 5 M20 -9 Q28 -7 32 -12 Q23 -14 20 -9",leaf);
        }
        c.restore();
      }
      path(green?"M0 -22 L6 -12 L0 2 L-6 -12 Z":"M0 -21 C8 -12 9 -5 0 6 C-9 -5 -8 -12 0 -21",i%2?silk:leaf);
      path("M0 -15 L0 -2",ink,1.6);c.restore();
    }
    // Eight scalloped cartouches sit just inside the principal border.
    for(let i=0;i<8;i++){
      c.save();c.rotate(tau*i/8);c.translate(0,-405);
      path("M-65 0 C-38 7 -38 22 -18 26 Q-5 28 0 42 Q5 28 18 26 C38 22 38 7 65 0",ink);
      path("M-61 1 C-36 10 -38 23 -15 26 Q-5 28 0 38 Q5 28 15 26 C38 23 36 10 61 1",silk,2.4);
      path("M0 27 C-9 18 -8 10 0 5 C8 10 9 18 0 27 M-8 20 Q-23 18 -28 9 Q-14 9 -8 20 M8 20 Q23 18 28 9 Q14 9 8 20",leaf);
      c.restore();
    }
    // Short yarn slubs break the flat dye without introducing a noisy distant pattern.
    for(let y=-510;y<511;y+=2.6){
      c.fillStyle=y%5<2.5?"rgba(243,225,190,.075)":"rgba(29,22,30,.08)";
      c.fillRect(-512,y,1024,.65);
      for(let k=0;k<14;k++)c.fillRect(rand()*1024-512,y+.9,3+rand()*11,.85);
    }
    return canvas;
  };
  const carpet=(a,b,green,lite)=>{
    const g=M.geometry(),n=lite?48:80,textured=typeof CanvasRenderingContext2D!=="undefined";
    let last;
    for(const [r,color] of [[1,"#40323b"],[.985,"#bcab88"],[.965,"#574949"],[.86,green?"#365953":"#704653"],[.84,"#baa588"],[.81,green?"#385a52":"#77525e"]]){
      const ring=[];
      for(let i=0;i<n;i++){
        const t=2*Math.PI*i/n;ring.push(M.pushVert(g,a*r*Math.cos(t),b*r*Math.sin(t),0));
      }
      const dye=BL.math.hexToRgb(textured?"#fffdf8":color);
      if(last)for(let i=0;i<n;i++){const j=(i+1)%n;M.face(g,[last[i],last[j],ring[j],ring[i]],dye);}
      last=ring;
    }
    const center=M.pushVert(g,0,0,0),dye=BL.math.hexToRgb(textured?"#fffdf8":green?"#385a52":"#77525e");
    for(let i=0;i<n;i++)M.face(g,[last[i],last[(i+1)%n],center],dye);
    if(textured)g.imageSurface={canvas:rugWeave(green,lite),rect:[-a,-b,2*a,2*b],smooth:true,version:1};
    g.castShadow=false;g.receiveProjection="matte";return g;
  };
  const clubChair=(leather,light,lite)=>{
    const pieces=[],back=M.geometry(),steps=lite?16:32,end=1.94;
    const point=(angle,y,r)=>{
      const flare=(y-.43)*.063;
      return [(.365+flare+r)*Math.sin(angle),y,-.020-(.285+flare+r)*Math.cos(angle)];
    };
    const crown=a=>1.16-.48*(Math.abs(a)/end)**2.25;
    // The rolled crest drops into the arms. The outer leather panel sits in a
    // continuous walnut frame, while the vertical channels face the player.
    let previous;
    for(let i=0;i<=steps;i++){
      const a=end*(2*i/steps-1),h=crown(a),channel=(i%2)*.021,row=[];
      const profile=[[.39,0,walnut],[.47,.017,walnut],[.506,.021,champagne],[.523,.017,leather],
        [h-.075,.019,leather],[h-.055,.026,walnut],[h-.024,.032,walnut],[h-.016,.030,champagne],
        [h,.013,light],[h-.014,-.023,leather],[h-.056,-.055-channel,light],
        [.51,-.071-channel,leather],[.415,-.050,walnut]];
      for(const [y,r] of profile)row.push(M.pushVert(back,...point(a,y,r)));
      if(previous)for(let k=0;k<row.length;k++){
        const j=(k+1)%row.length;
        M.face(back,[previous[k],previous[j],row[j],row[k]],BL.math.hexToRgb(profile[k][2]));
      }
      if(!i)M.face(back,row.slice().reverse(),BL.math.hexToRgb(walnut));
      if(i===steps)M.face(back,row,BL.math.hexToRgb(walnut));
      previous=row;
    }
    // Individual raised diamonds on the aisle side. The staggered courses
    // meet at recessed seams and follow the curvature of the shell.
    const panels=lite?8:12,half=1.73/panels,tones=[leather,light,light,leather].map(BL.math.hexToRgb);
    const quilt=(a,v,relief)=>M.pushVert(back,...point(a,.528+(crown(a)-.612)*v,.021+relief));
    for(let row=0;row<3;row++)for(let j=0;j<panels-(row%2);j++){
      const a=-1.73+(2*j+1+row%2)*half,v=(row+1)/4;
      const q=[quilt(a-half,v,0),quilt(a,v+.246,0),quilt(a+half,v,0),quilt(a,v-.246,0)];
      const tuft=quilt(a,v,.020);
      for(let k=0;k<4;k++)M.face(back,[q[k],q[(k+1)%4],tuft],tones[k]);
    }
    const cushion=[[0,.372],[.87,.372],[.98,.392],[.99,.419],[1.008,.425],[1.008,.436],
      [.994,.441],[.989,.461],[.935,.482],[.70,.498],[0,.503]];
    const seat=oval(.395,.320,cushion,t=>t>=.30 && t<.60?light:leather,lite?16:32);
    // Broaden the cushion's shoulders while keeping its corners soft.
    for(let i=0;i<seat.verts.length;i+=3)for(const [axis,r] of [[0,.395],[2,.320]]){
      const t=seat.verts[i+axis]/r;seat.verts[i+axis]=r*Math.sign(t)*Math.abs(t)**.72;
    }
    pieces.push(back,seat);
    for(const x of [-1,1])for(const z of [-1,1]){
      const leg=(profile,color)=>{
        const g=M.lathe({segments:8,profile,color});
        for(let i=0;i<g.verts.length;i+=3){
          const t=g.verts[i+1]/.40;
          g.verts[i]+=x*(.306-.047*t);g.verts[i+2]+=z*(.246-.048*t);
        }
        return g;
      };
      pieces.push(leg([[.035,.028],[.035,.12],[.041,.23],[.059,.38],[.056,.41]],walnut),
        leg([[.031,.012],[.036,.024],[.037,.087],[.036,.096]],champagne));
    }
    return BL.pokerMarble.staticMesh(M.merge(...pieces));
  };
  const tableBase=(lite)=>{
    const n=lite?12:32;
    return M.merge(oval(1.44,.72,[[0,.04],[1,.04],[1,.09],[.94,.12]],bronze,n),
      oval(1.44,.72,[[.94,.12],[.95,.145],[.92,.16]],champagne,n),
      oval(1.44,.72,[[.92,.16],[.73,.23],[.63,.42],[.82,.54],[0,.54]],walnut,n));
  };
  // The lamp standard is bolted to the deck just behind one end of the dealer's station.
  const readingLamp=(lite,poker)=>{
    const x=-1.35,z=poker?-2.93:-2.08,n=lite?8:16,parts=[];
    parts.push(M.moved(oval(1,1,[[0,0],[.32,0],[.32,.09],[.25,.15],[.17,.32],[.12,.37],
      [.10,2.86],[.085,3.38]],bronze,n),x,0,z));
    for(const y of [.17,.34,2.85])parts.push(M.moved(oval(1,1,[[.14,y],[.14,y+.047]],champagne,n),x,0,z));
    const path=[[x,3.24,z],[x+.035,3.60,z+.10],[x+.18,3.91,z+.40],[x+.43,4.06,z+.86],[0,4.06,0],[0,3.78,0]];
    for(let i=1;i<path.length;i++)parts.push(M.beam(...path[i-1],...path[i],i===path.length-1?.065:.105,bronze));
    // A flattened opal diffuser and a lipped metal crown share a visible stem.
    parts.push(oval(.97,.45,[[0,3.56],[.83,3.56],[1,3.62],[1,3.7],[.77,3.77],[.22,3.79],[0,3.79]],"#8b7761",n),
      oval(.97,.45,[[0,3.36],[.62,3.39],[.88,3.47],[.94,3.58]],parchment,n,.64),
      oval(.97,.45,[[.88,3.47],[.9,3.49]],bronze,n));
    return M.merge(...parts);
  };
  const radiantHeater=lite=>{
    const n=lite?8:16;
    const parts=[oval(1,1,[[0,0],[.40,0],[.40,.085],[.34,.13],[.26,.25],[.24,.36],[.16,.48],
      [.125,1.24],[.24,1.33],[.25,1.42]],bronze,n),
      oval(1,1,[[.23,1.42],[.23,1.48],[.21,1.50]],champagne,n),
      oval(1,1,[[0,1.48],[.08,1.48],[.11,2.21],[.08,2.34],[0,2.34]],"#f59051",n,.78),
      oval(1,1,[[0,2.36],[.49,2.36],[.48,2.42],[.29,2.51],[.14,2.55],[0,2.55]],bronze,n),
      oval(1,1,[[.49,2.36],[.49,2.385]],champagne,n)];
    for(let k=0;k<8;k++){
      const t=k*Math.PI/4,c=Math.cos(t),s=Math.sin(t);
      parts.push(M.beam(.23*c,1.46,.23*s,.20*c,2.38,.20*s,.024,bronze));
    }
    for(let k=0;k<4;k++)parts.push(oval(1,1,[[.224-k*.005,1.59+k*.19],[.224-k*.005,1.607+k*.19]],champagne,n));
    return M.merge(...parts);
  };
  const build=(root,lite)=>{
    const PM=BL.pokerModels,kit=PM.geometry(),solids=[],parts=[],seats=[],dealers=[];
    const add=(parent,geometry,x=0,y=0,z=0,yaw=0)=>{
      const n=S.createNode({geometry,position:{x,y,z},rotation:{x:0,y:yaw,z:0}});
      S.addChild(parent,n);return n;
    };
    const box=(x,y,z,w,h,d,color,emissive=0)=>parts.push(M.box({w,h,d,color,emissive,offset:{x,y,z}}));
    const block=(x,z,w,d)=>solids.push({x:x-BL.pokerSalons.ROOMS[2].x,z:z-centerZ,w,d});
    const deck=add(root,null,0,BL.rollerMotion.height,0);
    const lampHeight=deck.position.y+3.31;
    const lights=places.flatMap(q=>[q.x,lampHeight,q.z,9,2.12,1.71,1.23,0]);
    const chips=["#aa4145","#e1bd74","#287664","#e6d9c2"].map(color=>
      M.lathe({segments:8,color,profile:[[.08,0],[.08,lite?.09:.028]]}));
    const base=tableBase(lite),pokerChair=clubChair("#774854","#905f68",lite),bjChair=clubChair("#395c55","#56766b",lite);
    const blackjack=BL.blackjackFloor.build(places.slice(4),{...kit,chair:bjChair,base},lite,false);
    const rugs=[false,true].map(blue=>carpet(4.56,3.51,blue,lite));
    const lamps=[readingLamp(lite,true),readingLamp(lite,false)];
    const apron=oval(PM.TOP_A,PM.TOP_B,[[.984,.686],[1.002,.69],[1.002,.716],[.986,.724]],champagne,lite?24:48);
    const bjApron=[];
    for(let i=0,n=lite?18:36;i<n;i++){
      const a=Math.PI*(i/n-.5),b=a+Math.PI/n;
      bjApron.push(M.beam(3.058*Math.sin(a),.68,-.7+2.759*Math.cos(a),3.058*Math.sin(b),.68,-.7+2.759*Math.cos(b),.036,champagne));
    }
    const blackjackBand=M.merge(...bjApron);
    for(const q of places){
      const {x,z,yaw,index}=q;
      if(q.kind==="blackjack"){
        const table=blackjack[index];
        S.addChild(deck,table.root);
        seats.push(...table.chairs);
        add(table.root,blackjackBand);
        for(const b of BL.blackjackFloor.blocks([q]))block(b.x,b.z,b.hx,b.hz);
      }else{
        const table=add(deck,null,x,0,z,yaw);
        add(table,base);
        add(table,apron);
        const braid=add(table,kit.pinstripe);braid.scale.x=4.02*PM.TABLE_K;braid.scale.z=2.44*PM.TABLE_K;
        dealers.push(staff(table,0,PM.DEALER_Z,0));
        block(x+Math.sign(yaw)*PM.DEALER_Z,z,.45,.46);
        for(const [mesh,a,b] of [[kit.stone,PM.TOP_A,PM.TOP_B],[kit.rim,4.5*PM.TABLE_K,2.92*PM.TABLE_K],[kit.felt,PM.FELT_A,PM.FELT_B]]){
          const n=add(table,mesh);n.scale.x=a;n.scale.z=b;
        }
        for(const side of [-1,1]){
          for(let c=0;c<4;c++)for(let level=0;level<(lite?1:3);level++){
            add(table,chips[c],side*(.24+c*.17),PM.FELT_Y+.03*level,.36);
          }
        }
        block(x,z,PM.TABLE_HZ,PM.TABLE_HX);
        for(const s of PM.SEATS){
          seats.push(add(table,pokerChair,s.tuckX,0,s.tuckZ,s.yaw));
          block(x+Math.sign(yaw)*s.tuckZ,z-Math.sign(yaw)*s.tuckX,.36,.36);
        }
      }
      const poker=q.kind==="poker",which=poker?0:1;
      add(deck,rugs[which],x,.030,z,yaw).rotation.x=-Math.PI/2;
      add(deck,lamps[which],x,0,z,yaw);
      const sign=Math.sign(yaw),mx=x+sign*(poker?-2.93:-2.08),mz=z+sign*1.35;
      block(mx,mz,.23,.23);
      // The enamel number is fixed to the lamp standard, legible from either approach.
      box(mx,2.51,mz,.90,.42,.13,champagne);
      box(mx,2.51,mz,.84,.36,.15,green);
      const plate=BL.pokerIce.line((poker?"P":"B")+(index+1),.044,cream,lite);
      for(const face of [-1,1])add(deck,plate.geometry,mx,2.51,mz+face*.085,face<0?Math.PI:0);
    }
    const {x:liftX,z:liftZ,half,sillZ}=BL.pokerVault.LIFT,left=liftX-half,right=liftX+half;
    const west=bounds.x0+.15,east=bounds.x1-.15,near=bounds.z1-.15,far=bounds.z0+.15;
    BL.highRollerIce.build(deck,[[left,liftZ+half],[left,near],[west,near],[west,far],
      [east,far],[east,near],[right,near],[right,liftZ+half]],lite);
    box(liftX,-.06,(sillZ+bounds.z1)/2,4.5,.12,sillZ-bounds.z1,"#86b5c8");
    // Keep the bridge clear across the landing, with the heaters equally inset at each corner.
    const heater=radiantHeater(lite),inset=2.2;
    for(const side of [-1,1])for(const end of [-1,1]){
      const x=side<0?west+inset:east-inset,z=centerZ+end*14.72;
      add(deck,heater,x,0,z);block(x,z,.36,.36);
      lights.push(x,deck.position.y+1.98,z,5.4,2.05,1.02,.47,0);
    }
    add(deck,BL.pokerMarble.staticMesh(M.merge(...parts)));
    return {deck,seats,solids,blackjack,dealers,scopeZ:-65.3,lights:Float32Array.from(lights)};
  };
  // Joined island sign glyphs, carved in relief. Bright faces and blue cut edges read against the ice.
  const liftInscription=()=>{
    const rows=[["HIGH ROLLERS",.078,.125],["100k Chips only",.044,-.218]];
    return M.merge(...rows.map(([words,cell,y])=>{
      const g=BL.pokerIce.line(words,cell,"#e4ffff",true).geometry,v=g.verts;
      let front=0;
      for(let i=2;i<v.length;i+=3)front=Math.max(front,v[i]);
      for(const f of g.faces){
        const face=f.i.every(i=>v[i*3+2]>=front-.0001);
        f.color=face?[166,235,255]:[76,170,212];f.emissive=face?1:.78;
      }
      return M.moved(g,0,y,0);
    }));
  };
  const lift=(root,add,lite)=>{
    const {x,z,half}=BL.pokerVault.LIFT,height=BL.rollerMotion.height;
    const blue="#81aeba",clear="#c1d9da",deep="#3d646f",metal="#ab9675",ebony="#39312f";
    const cut=(w,h,d,color,x,y,z,bevel=.035,e=.32)=>M.bevelBox({w,h,d,color,bevel,emissive:e,offset:{x,y,z}});
    const solidIce=g=>BL.pokerMarble.staticMesh(BL.pokerIce.material(g,lite));
    // Four separate faces allow the rider's orbit camera to look through the near one.
    const car=add(root,solidIce(cut(4.5,.22,4.5,deep,0,-.11,0,.06)),x,0,z);
    const sides=[],uppers=[];
    // The casino landing owns the gate. Its eight bays run into the pocket behind the right ice jamb.
    const gate=add(root,null,x,0,z+half-.12),bays=8,pocket=2.02,latch=-1.65;
    const steel="#6a7578",brass="#b6a17d",strapLength=1.06;
    const strap=cut(.040,strapLength,.025,steel,0,0,0,.008,.46);
    const picket=cut(.045,2.92,.041,steel,0,1.50,0,.009,.44);
    const stile=add(gate,M.merge(cut(.072,2.94,.075,steel,0,1.50,0,.015),
      cut(.046,.34,.11,brass,.014,1.09,.052,.014,.50)));
    add(gate,M.merge(cut(3.75,.073,.13,steel,.19,2.988,0,.014),
      cut(3.75,.024,.12,steel,.19,.014,0,.007),
      cut(.074,2.97,.084,steel,latch-.025,1.50,0,.010)));
    const pin=cut(.063,.063,.032,brass,0,0,0,.018,.60),pinRows=[.53,1.50,2.47];
    const pivots=M.merge(...pinRows.map(y=>M.moved(pin,0,y,.054)));
    const links=[];
    for(let i=0;i<bays;i++){
      const bay=add(gate,pivots),bars=[];
      for(const y of pinRows)bars.push([add(bay,strap,0,y,.029),add(bay,strap,0,y,-.004)]);
      links.push({bay,bars,post:add(gate,picket)});
    }
    let lastOpen=-1;
    const foldGate=open=>{
      if(open===lastOpen)return;
      lastOpen=open;
      const pitch=(pocket-latch)/bays*(1-open)+.043*open,angle=Math.asin(pitch/strapLength);
      stile.position.x=pocket-bays*pitch;
      for(let i=0;i<bays;i++){
        const {bay,bars,post}=links[i];
        post.position.x=pocket-i*pitch;
        bay.position.x=post.position.x-.5*pitch;
        for(const [a,b] of bars){a.rotation.z=angle;b.rotation.z=-angle;}
      }
    };
    const floor=BL.pokerMarble.slab({w:4.20,h:.05,d:4.24,color:"#385967",veins:8,seed:807,on:"top"});
    add(car,floor,0,-.021);
    const inlay=[];
    // Two fine metal fillets turn together through the clipped corners of the stone floor.
    for(const edge of [1.82,1.89]){
      const inner=edge-.33,ring=[[-inner,-edge],[inner,-edge],[edge,-inner],[edge,inner],[inner,edge],[-inner,edge],[-edge,inner],[-edge,-inner]];
      ring.forEach(([a,b],i)=>{const [c,d]=ring[(i+1)%8];inlay.push(M.beam(a,.014,b,c,.014,d,.014,metal,.38));});
    }
    for(const end of [-1,1])inlay.push(cut(4.24,.026,.13,metal,0,.002,end*2.14,.008));
    add(car,M.merge(...inlay));
    // The hall side stays open from sill to roof, giving the platform a continuous exit.
    {
      const side=-1;
      const fixed=add(root,solidIce(cut(.26,height,5,blue,side*(half-.13),height/2,0,.065)),x,0,z);
      const dado=add(car,null),upper=add(dado,null);
      const lining=[cut(.13,.93,4.28,ebony,side*2.15,.47,0),
        cut(.08,.075,4.17,metal,side*2.065,.11,0,.012),
        cut(.095,.075,4.03,metal,side*1.99,1.02,0,.027)];
      for(const dz of [-1.76,0,1.76])lining.push(cut(.15,.055,.07,metal,side*2.065,.995,dz,.012));
      for(const dz of [-1.38,0,1.38])lining.push(cut(.075,.64,1.31,"#645044",side*2.066,.52,dz,.018));
      add(dado,M.merge(...lining));
      add(upper,solidIce(cut(.135,1.80,4.24,clear,side*2.15,1.83,0,.045)));
      // Reeded bronze stiles and opal light blades divide the ice into three bays.
      const trim=[cut(.13,.12,4.25,ebony,side*2.105,2.69,0,.019),
        cut(.085,.025,4.15,"#f6dfac",side*2.025,2.63,0,.006,.91)];
      for(const dz of [-.75,.75]){
        trim.push(cut(.075,1.69,.21,ebony,side*2.05,1.81,dz,.012),
          cut(.085,1.20,.074,"#f2deb3",side*2.008,1.83,dz,.024,.95));
        for(const end of [-1,1])trim.push(cut(.10,.048,.095,metal,side*2.004,1.83+end*.61,dz,.01));
      }
      // Frosted flutes catch the light between the sconces, above the continuous bronze rail.
      for(let i=-8;i<=8;i++){
        const at=i*.22;
        if(Math.abs(Math.abs(at)-.75)>.15)trim.push(cut(.045,1.50,.035,"#b6d6dd",side*2.065,1.82,at,.012,.53));
      }
      add(upper,M.merge(...trim));uppers.push(upper);
      sides.push({axis:"x",side,fixed,moving:dado});
    }
    for(const end of [-1,1]){
      const fixed=add(root,null,x,0,z),moving=add(car,null);
      if(end>0){
        // The header and its two full-depth returns form a portal in the solid casino-facing wall.
        const jambs=[];
        for(const side of [-1,1])jambs.push(cut(.71,3.10,.31,clear,side*1.99,1.55,half-.155,.068));
        jambs.push(cut(4.48,.96,.33,deep,0,3.52,half-.165,.065));
        for(const side of [-1,1])jambs.push(cut(.25,height-3.98,.26,blue,side*2.12,(height+3.98)/2,half-.13,.035));
        add(fixed,solidIce(M.merge(...jambs)));
        const reveal=[cut(3.30,.055,.16,"#f1dcb3",0,3.025,2.38,.012,.88)];
        for(const side of [-1,1])reveal.push(cut(.055,3.05,.22,metal,side*1.64,1.52,2.36,.014));
        add(fixed,M.merge(...reveal));
        add(fixed,liftInscription(),0,3.52,half+.012);
      }else add(fixed,solidIce(cut(4.48,height,.26,blue,0,height/2,-half+.13,.055)));
      sides.push({axis:"z",side:end,fixed,moving});
    }
    // Low ice returns finish the open ends, with a lit sill along the jump-off side.
    const sill=[cut(.065,.035,4.20,"#b5edf4",2.16,.012,0,.012,.86)];
    for(const end of [-1,1])sill.push(cut(.27,.86,.11,blue,-1.99,.43,end*2.10,.045));
    add(car,solidIce(M.merge(...sill)));
    const operatorAt=BL.rollerMotion.operator,operator=staff(car,operatorAt.x,operatorAt.z,-Math.PI/2);
    const porters=[staff(root,x+2.65,z+3.25,-.48,true),staff(root,x+2.65,z-4.10,Math.PI+.48,true)];
    porters[1].root.position.y=height;
    const intercept=[0,0];
    const guardDoor=(dt,index,block,visitorX)=>{
      const upper=index===1,sign=upper?-1:1,prev=intercept[index];
      const next=prev+Math.sign(Number(block)-prev)*Math.min(Math.abs(Number(block)-prev),dt*2.4);
      if(next===prev && (!next || Math.abs(porters[index].root.position.x-(x+Math.max(-.95,Math.min(.95,visitorX-x))))<.005))return;
      intercept[index]=next;
      const stopX=Math.max(-.95,Math.min(.95,visitorX-x)),px=x+2.65+(stopX-2.65)*next;
      const pz=z+sign*((upper?4.10:3.25)-.42*next),yaw=upper?Math.PI+.48*(1-next):-.48*(1-next);
      porters[index].poseManaged(dt,px,upper?height:0,pz,yaw,Math.abs(next-prev)/Math.max(dt,.001),false,true);
    };
    const guards=[staff(root,centerX,-48.5,0,true),staff(root,centerX,-61.5,Math.PI,true)];
    for(const g of guards)g.root.position.y=height;
    // A palm-sized control fits into the left rail beside the attendant.
    add(car,cut(.26,.095,.48,"#344b53",0,0,0),-1.99,1,-1.48);
    add(car,cut(.095,.018,.14,"#acc8c9",0,0,0,.006),-1.94,1.053,-1.48);
    operator.parts.armR.rotation.x=-.88;
    const liftPose=(y,open,boarding=false,eye=null)=>{
      car.position.y=y;foldGate(y===0?open:0);
      // Upper panels descend behind the fixed-height rails as the car opens onto the terrace.
      const recess=Math.min(0,height+.90-y-2.75);
      for(const panel of uppers){panel.position.y=recess;panel.visible=recess> -1.85;}
      for(const wall of sides){
        const away=eye?wall.side*(eye[wall.axis]-(wall.axis==="x"?x:z)):0;
        wall.fixed.visible=away<2.24 || eye.y>height+2.8;
        wall.moving.visible=away<2.02 || eye.y>y+3.5;
      }
      operator.parts.armL.rotation.x=boarding?-.7:-.16;
    };
    liftPose(0,1);
    const disposeStaff=()=>{operator.dispose();for(const porter of porters)porter.dispose();for(const guard of guards)guard.dispose();};
    const showStaff=on=>{operator.root.visible=on;for(const porter of porters)porter.root.visible=on;};
    return {car,liftPose,guardDoor,porters,guards,showStaff,disposeStaff};
  };
  BL.highRollers={build,lift,near,places};
})();
