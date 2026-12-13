// The Sovereign. Coordinates on the east pier are relative to the last marble slab.
// The train runs towards -Z. Its walkable aisle uses the carriage frame (see poker-journey).
(() => {
  "use strict";
  const BL=window.BL, M=BL.models, S=BL.scene, pi=Math.PI, edge=BL.pokerTerrace.outer(0), cab=210;
  const iron="#192432", blue="#274452", copper="#b35c37", gold="#dfae62", wood="#59332c",
    red="#912d29", glass="#81e8e8", fire="#ff852e", cream="#ffe1a2";
  const engines=["Genesis","Proof","Difficulty","Halving","Consensus"];
  const cars=["The Sovereign","Treasury","Interest","Entitlements","Healthcare","Defense","Federal Reserve",
    "Bond market","Tax office","Parliament","Dining car","Observation","The last car"];
  const box=(x,y,z,w,h,d,color,emissive=.42)=>M.box({w,h,d,color,emissive,offset:{x,y,z}});
  const beam=(x,y,z,a,b,c,w,color=gold,e=.55)=>M.beam(x,y,z,a,b,c,w,color,e);
  const ring=(x,y,z,r,w,color)=>M.moved(M.turnedX(M.torus(r,w,color,.72,16,5),pi/2),x,y,z);
  const drum=(x,y,z,r,h,color,e=.5,n=12)=>M.moved(M.lathe({profile:[[0,0],[r,0],[r,h],[0,h]],segments:n,color,emissive:e}),x,y,z);
  const mesh=(...parts)=>{
    const g=M.merge(...parts);g.castShadow=false;g.fogPierce=.78;
    return BL.pokerMarble.staticMesh(g);
  };
  const add=(parent,geometry,x=0,y=0,z=0,yaw=0)=>{
    const n=S.createNode({geometry,position:{x,y,z}});n.rotation.y=yaw;n.glow=1;S.addChild(parent,n);return n;
  };
  // The east gallery shares the casino's marble and the west crossing's lanterns.
  // Aisles use one repeating woven panel and one painted medallion per design.
  const panel=(w,h,width,height,paint,alpha=false)=>{
    const g=M.panel({w,h,tilesX:1,tilesY:1,color:"#ffffff",emissive:.85});
    const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
    paint(canvas.getContext("2d"),width,height);
    g.imageSurface={canvas,rect:[-w/2,-h/2,w,h],smooth:true,version:1};
    if(alpha){g.imageSurface.blend="alpha";g.imageSurface.cutout=true;g.imageSurface.fallback=()=>canvas;}
    g.castShadow=false;g.fogPierce=.85;return g;
  };
  const floorPanel=(root,g,x,y,z,yaw=0)=>{
    const n=add(root,g,x,y,z,yaw);n.rotation.x=-pi/2;return n;
  };
  const carpet=(w,d)=>panel(w,d,256,512,(c,W,H)=>{
    const fill=c.createLinearGradient(0,0,W,0);
    for(const [x,color] of [[0,"#211625"],[.15,"#721f2c"],[.5,"#973745"],[.85,"#721f2c"],[1,"#211625"]])fill.addColorStop(x,color);
    c.fillStyle=fill;c.fillRect(0,0,W,H);
    for(let j=0;j<H;j+=2){c.fillStyle=j%6?"#190b1430":"#ffcb8222";c.fillRect(0,j,W,1);}
    for(const x of [6,13,30,35,221,226,243,250]){
      c.fillStyle="#c89454";c.fillRect(x,0,x===13||x===243?3:1,H);
    }
    c.lineWidth=1.5;
    for(let j=0;j<16;j++){
      c.strokeStyle="#e4b56b";
      for(const x of [22,234]){
        c.beginPath();c.moveTo(x,32*j);c.lineTo(x+6,32*j+16);c.lineTo(x,32*j+32);c.lineTo(x-6,32*j+16);c.closePath();c.stroke();
      }
      c.strokeStyle="#ffca794a";c.beginPath();c.moveTo(40,j*32);c.lineTo(128,j*32-56);c.lineTo(216,j*32);c.stroke();
    }
    c.translate(128,256);c.strokeStyle="#eabd6b98";
    for(let i=0;i<16;i++){
      c.rotate(pi/8);c.beginPath();c.moveTo(0,76);c.lineTo(9,31);c.lineTo(0,17);c.lineTo(-9,31);c.closePath();c.stroke();
    }
  });
  const medal=(size,clock=false)=>panel(size,size,512,512,c=>{
    c.translate(256,256);
    const disk=(r,color)=>{c.fillStyle=color;c.beginPath();c.arc(0,0,r,0,2*pi);c.fill();};
    disk(254,"#573022");disk(249,gold);disk(243,"#1d151a");disk(238,"#e0b970");disk(231,clock?"#ffe7ba":"#0a1e31");
    const rand=BL.math.mulberry32(2100);
    if(!clock){
      // A rose of cut sapphire, amber and peacock glass with a leading between panes.
      const palette=["#2697ac","#226087","#1b405b","#4ac5b5","#f89933","#fed16d"];
      for(let k=0;k<24;k++){
        c.rotate(pi/12);
        for(let j=0;j<5;j++){
          const r=44+36*j;
          c.fillStyle=palette[(k+j)%4===0?4+(k%2):Math.floor(rand()*4)];
          c.beginPath();c.moveTo(0,-r+2);c.lineTo((r+17)*.122,-r-19);c.lineTo(0,-r-40);c.lineTo(-(r+17)*.122,-r-19);c.closePath();
          c.fill();c.strokeStyle="#091728";c.lineWidth=3;c.stroke();
        }
        c.fillStyle=gold;c.fillRect(-1,-227,2,142);
      }
      disk(105,"#ffdf92");disk(99,"#24192b");disk(93,"#b14c15");disk(87,"#ff9425");
      c.rotate(.21);c.font="bold 139px Georgia,serif";c.fillStyle="#fff1c3";
      c.textAlign="center";c.textBaseline="middle";c.fillText("B",0,7);
      for(const x of [-26,-3])c.fillRect(x,-67,10,134);
    }else{
      c.fillStyle="#2d1f24";c.textAlign="center";c.textBaseline="middle";c.font="bold 36px Georgia,serif";
      for(let j=0;j<60;j++){
        c.rotate(pi/30);c.fillRect(-2,-226,4,j%5?9:21);
        if(j%5===4)c.fillText(["I","II","III","IV","V","VI","VII","VIII","IX","X","XI","XII"][Math.floor(j/5)],0,-175);
      }
      c.font="bold 24px Georgia,serif";c.fillText("STATION",0,65);c.fillText("XXI",0,94);
    }
  },true);
  const spill=(w,h)=>panel(w,h,96,96,c=>{
    const g=c.createRadialGradient(48,48,0,48,48,48);
    g.addColorStop(0,"#ffc46e66");g.addColorStop(.36,"#ffb9552b");g.addColorStop(1,"#e7862800");
    c.fillStyle=g;c.fillRect(0,0,96,96);
  },true);
  const gallery=function* (root,lite){
    const K=BL.pokerMarble,lamp=mesh(BL.pokerTerrace.terraceLamp(0,0,0)),glow=spill(2.2,2.2),wash=spill(3.8,3.8);
    const stone=K.column({h:3.38,r:.247}),inlay=K.slab({w:1.98,h:.19,d:1.98,seed:21,veins:4});
    yield;
    const base=add(root,null,0,0,4,-pi/2),trim=[];
    for(const s of [-1,1]){
      add(base,stone,s*2.09,0,0);
      for(const r of [2.17,2.37]){
        for(let j=0;j<8;j++){
          const a=j*pi/16,b=a+pi/16;
          trim.push(beam(s*r*Math.cos(a),3.14+r*Math.sin(a),0,s*r*Math.cos(b),3.14+r*Math.sin(b),0,.087,gold));
        }
      }
      for(let j=1;j<7;j++){
        const a=j*pi/16;
        trim.push(beam(s*2.36*Math.cos(a),3.14+2.36*Math.sin(a),0,s*2.1*Math.cos(a),3.14+2.1*Math.sin(a),0,.092,copper));
      }
      for(const x of [2.08,5.83,14,19.8,26.85]){
        add(root,lamp,x,1.08,4+s*2);
        add(root,glow,x-.13,1.38,4+s*2,-pi/2);
        if(!lite)floorPanel(root,wash,x,.048,4+s*1.55);
      }
    }
    trim.push(box(0,3.58,.024,4.55,1.14,.34,iron),box(0,3,.03,4.72,.07,.42,gold),box(0,4.18,.03,4.67,.08,.42,gold));
    add(base,mesh(...trim));
    yield;
    const clock=add(base,null,0,4.93,.26);
    add(clock,medal(1.61,true));
    const hands=[add(clock,mesh(box(0,.185,0,.054,.42,.04,wood)),0,0,.026),
      add(clock,mesh(box(0,.261,0,.031,.6,.04,iron)),0,0,.053)];
    yield;
    const runner=carpet(1.69,4);
    for(let i=0;i<7;i++)floorPanel(root,runner,2+i*4,.031,4,pi/2);
    for(let i=0;i<4;i++)for(let j=0;j<8;j++)add(root,inlay,7+i*2,-.085,j*2-6);
    const rails=[];
    for(const s of [-1,1])for(const offset of [.94,1.05])rails.push(box(13.5,.024,4+s*offset,27,.021,.034,gold));
    add(root,mesh(...rails));
    yield;
    // Fluted stone piers, bronze ribs and a broken line of pendant light.
    const pier=K.column({h:4.64,r:.23});
    const end=add(root,null,32,0,41.99,pi);
    add(end,mesh(box(0,4,0,10,8,.21,iron),box(0,8,0,10,.26,.45,gold)));
    for(const s of [-1,1])for(let i=0;i<2;i++)add(root,pier,32+s*(3.83+i*.63),0,40.4);
    yield;
    const amulet=mesh(ring(0,0,0,.45,.047,gold),ring(0,0,0,.365,.034,copper),
      M.turnedZ(box(0,0,0,.44,.44,.085,blue),pi/4),M.turnedZ(box(0,0,.05,.27,.27,.05,glass,1),pi/4));
    const archTrim=[];
    for(let j=0;j<24;j++){
      const a=j*pi/24,b=a+pi/24;
      archTrim.push(beam(4.64*Math.cos(a),4.65+4.64*Math.sin(a),0,4.64*Math.cos(b),4.65+4.64*Math.sin(b),0,.084,gold));
      if(!(j%2))archTrim.push(beam(4.64*Math.cos(a),4.65+4.64*Math.sin(a),0,4.94*Math.cos(a),4.65+4.94*Math.sin(a),0,.084,cream));
    }
    const ribs=mesh(...archTrim),drop=mesh(box(0,1.26,0,.047,2.51,.047,copper),BL.pokerTerrace.terraceLamp(0,0,0));
    for(let j=0;j<5;j++){
      const z=.4+j*6.3;
      add(root,ribs,32,0,z);
      for(const s of [-1,1]){
        add(root,pier,32+s*4.91,0,z);
        add(root,drop,32+s*2.41,5.96,z);
        add(root,amulet,32+s*2.41,6.97,z);
        if(!lite)add(root,glow,32+s*2.41,6.23,z-.14,pi);
      }
      yield;
    }
    return hands;
  };
  // Painted on enamel. Reuse the same canvas and texture for changing drum readings.
  const board=(root,x,y,z,yaw,w,h,title,line="",color=cream)=>{
    const g=M.panel({w,h,tilesX:1,tilesY:1,color:"#ffffff",emissive:.94});
    g.castShadow=false;g.fogPierce=.9;
    const canvas=document.createElement("canvas");canvas.width=w<h?128:512;canvas.height=Math.max(64,Math.round(canvas.width*h/w));
    const ctx=canvas.getContext("2d"),H=canvas.height*512/canvas.width;
    ctx.scale(canvas.width/512,canvas.width/512);
    const surface=g.imageSurface={canvas,rect:[-w/2,-h/2,w,h],smooth:true,version:0};
    add(root,g,x,y,z,yaw);
    const paint=(a,b="")=>{
      ctx.fillStyle="#101e26";ctx.fillRect(0,0,512,H);ctx.lineWidth=3;
      ctx.strokeStyle=gold;ctx.strokeRect(5,5,502,H-10);ctx.strokeRect(10,10,492,H-20);
      ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle=color;
      ctx.font="bold "+Math.min(68,H*(b?.37:.57))+"px Georgia,serif";
      ctx.fillText(a,256,H*(b?.35:.53),460);
      if(b){ctx.fillStyle=gold;ctx.font="bold "+Math.min(38,H*.22)+"px monospace";ctx.fillText(b,256,H*.73,456);}
      surface.version++;
    };
    paint(title,line);return paint;
  };
  const arch=(p,x,y,z,w,h,depth)=>{
    for(const s of [-1,1])p.push(box(x+s*w,y+h*.5,z,.28,h,depth,iron),box(x+s*w,y+h-.2,z,.46,.26,depth+.14,gold));
    for(let i=0;i<12;i++){
      const a=i*pi/12,b=a+pi/12;
      p.push(beam(x+w*Math.cos(a),y+h+w*Math.sin(a),z,x+w*Math.cos(b),y+h+w*Math.sin(b),z,.33,copper));
    }
  };
  const clerk=(parent,x,y,z,yaw,ape=false)=>{
    const p=[],fur=ape?"#302629":"#ba774c",coat=ape?blue:red;
    for(const s of [-1,1]){
      p.push(box(s*.14,.26,0,.22,.52,.23,iron),box(s*.14,.09,.06,.24,.15,.36,wood),
        box(s*.37,.84,0,.19,.58,.26,coat),box(s*.37,.53,.05,.18,.18,.24,fur),
        box(s*.26,1.35,0,.11,.18,.12,fur),box(s*.11,1.43,.227,.06,.05,.04,iron));
    }
    p.push(box(0,.84,0,.57,.74,.36,coat),box(0,1.38,0,.48,.46,.43,fur),box(0,1.27,.22,.33,.16,.14,"#d59969"),
      box(0,1.61,.07,.61,.065,.57,iron),box(0,1.71,0,.56,.16,.49,coat),box(0,1.67,.25,.55,.055,.04,gold),
      box(0,1.73,.27,.1,.1,.02,cream),box(0,.97,.196,.055,.39,.04,gold));
    return add(parent,mesh(...p),x,y,z,yaw);
  };
  const trackX=z=>17+.003*z*z;
  const landscape=function* (root,lite){
    const rand=BL.math.mulberry32(1789);
    for(const side of [-1,1]){
      const p=[];
      for(let k=0;k<14;k++){
        const x=12+rand()*80,z=side*(76+rand()*31),h=19+rand()*52;
        p.push(M.moved(M.lathe({profile:[[32,-21],[19,h*.18],[7,h*.72],[1,h]],segments:7,color:k%2?"#253544":"#343f58",emissive:.32}),x,0,z),
          M.moved(M.lathe({profile:[[7.15,h*.72],[1,h+.2]],segments:7,color:"#8197a9",emissive:.44}),x,0,z));
      }
      add(root,mesh(...p));yield;
      const portal=add(root,null,trackX(49),4,49*side,Math.atan(.294*side)+(side>0?pi:0)),stone=[];
      arch(stone,0,0,0,4.4,4,.9);
      stone.push(box(0,3,-.6,9,7,.22,"#10151b"),box(0,7,-.66,6,2,.22,iron));
      for(const s of [-1,1])stone.push(box(s*5.8,3.2,0,2.4,9,1.25,blue),box(s*4.12,4,.6,.28,.72,.25,fire,1));
      add(portal,mesh(...stone));yield;
    }
    for(let z=-50;z<50;z+=10){
      const p=[],x=trackX(z),u=trackX(z+10);
      for(const s of [-1,1]){
        const a=x+s*2.28,b=u+s*2.28;
        p.push(beam(a,3.62,z,b,3.62,z+10,.34,iron),beam(a,2.35,z,b,2.35,z+10,.23,copper),
          box(a,-5.2,z,.64,17.5,.65,blue),beam(a,-7,z,b,2.4,z+10,.24,iron),beam(a,2.4,z,b,-7,z+10,.24,iron),
          beam(x+s*1.32,4,z,u+s*1.32,4,z+10,.15,gold),box(a,4.37,z,.1,1.36,.1,copper),box(a,5.1,z,.22,.36,.22,s<0?fire:red,1));
        for(let j=0;j<5;j++)p.push(beam(a+(b-a)*j/5,j%2?2.4:3.6,z+j*2,a+(b-a)*(j+1)/5,j%2?3.6:2.4,z+j*2+2,.13,gold));
      }
      for(let j=0;j<10;j++)p.push(box(trackX(z+j),3.81,z+j,4.6,.19,.48,wood));
      add(root,mesh(...p));yield;
    }
    const water=mesh(box(0,0,0,.16,4,.17,glass,.73)),falls=[];
    for(let i=0;i<(lite?12:36);i++)falls.push(add(root,water,47+rand()*2,0,37+rand()*6));
    return t=>{for(let i=0;i<falls.length;i++)falls[i].position.y=12-(i*7.13+t*8)%27;};
  };
  const rollingStock=function* (root,lite,plume){
    const loco=add(root,null),p=[box(0,1,0,3.45,.41,9,iron),box(0,1.25,0,3.6,.12,9,gold),
      box(0,1.34,-4.48,3.7,.55,.28,red),box(0,1.87,3.12,3.4,1.21,2.6,blue),box(0,4.19,3.1,3.8,.32,3,iron),
      box(0,4,3.1,3.72,.095,2.94,gold),drum(0,3,-2.9,.46,1.67,iron),drum(0,4.48,-2.9,.69,.34,copper),
      drum(0,3,.41,.59,.79,copper),drum(0,3.76,.41,.54,.13,gold)];
    const boiler=(y,z,r,d,c,e)=>M.moved(M.turnedX(drum(0,0,0,r,d,c,e,16),pi/2),0,y,z);
    p.push(boiler(2.41,-4,1.18,6.15,iron),boiler(2.41,-4.16,1.03,.18,copper),
      boiler(2.41,-4.26,.89,.17,blue),boiler(2.41,-4.46,.49,.28,gold),boiler(2.41,-4.5,.39,.12,cream,1));
    for(let i=0;i<6;i++)p.push(ring(0,2.41,-3.92+i*1.14,1.19,.065,gold));
    for(const s of [-1,1]){
      for(const z of [2,4.25])p.push(box(s*1.57,3.1,z,.17,2,.17,gold));
      p.push(box(s*1.26,2,-1,.17,.17,6.2,copper),box(s*1.51,1.13,-3.1,.39,.62,1.7,red),
        beam(s*1.7,1.32,-4.5,s*1.7,.26,-5,.14,copper));
      for(let k=0;k<7;k++)p.push(beam(s*k*.24,1.2,-4.51,s*k*.24,.31,-5.19+k*.04,.093,gold));
    }
    for(const s of [-1,1]){
      for(const y of [1.61,2.55])p.push(beam(s*1.24,y,-3.95,s*1.24,y,1.98,.093,gold),
        beam(s*1.24,y,-3.95,s*.7,y,-4.23,.093,copper));
      for(let j=0;j<15;j++)p.push(box(s*1.735,1,-4.1+j*.58,.068,.085,.087,gold));
      p.push(box(s*1.67,3.78,3.14,.12,.32,2.4,red),box(s*1.67,3.61,3.14,.15,.054,2.4,gold),
        box(s*1.43,1.53,-4.64,.29,.28,.15,cream,1),box(s*1.02,3.69,1.62,.16,.81,.18,copper));
    }
    p.push(drum(0,4.4,-2.9,.59,.09,gold),drum(0,4.8,-2.9,.72,.09,gold),box(0,.29,-5.05,3.63,.17,.28,red));
    add(loco,mesh(...p));yield;
    const driver=clerk(loco,-1.19,2.13,3.17,-pi/2,true);
    board(loco,-1.714,1.93,3.1,-pi/2,2.29,.77,"THE SOVEREIGN","U.S. TREASURY · 1789");
    const spokes=[ring(0,0,0,.83,.088,iron),ring(0,0,0,.73,.064,copper),box(0,0,0,.31,.31,.24,gold)];
    for(let j=0;j<6;j++)spokes.push(M.turnedZ(box(0,0,0,1.52,.09,.09,red),j*pi/6));
    const wheel=mesh(...spokes),wheels=[],rods=[];
    for(const s of [-1,1]){
      for(let j=0;j<4;j++)wheels.push(add(loco,wheel,s*1.49,.92,-2.64+j*1.83,pi/2));
      rods.push(add(loco,mesh(box(0,0,0,.13,.15,5.89,gold)),s*1.7,.92,.1));
    }
    const coach=[box(0,1.63,0,3.47,1.6,9.3,red),box(0,3.98,0,3.68,.36,9.5,iron),box(0,2.36,0,3.56,.1,9.34,gold),
      box(0,3.11,0,3.21,1.5,9.19,cream,.89),box(0,1,0,1,.34,10.5,iron)];
    for(const s of [-1,1]){
      for(let j=-3;j<=3;j++)coach.push(box(s*1.65,3.1,j*1.47,.17,1.54,.23,wood),
        box(s*1.74,3.09,j*1.47,.04,1.5,.046,gold),box(s*1.68,3.66,j*1.47,.18,.24,.51,red));
      for(const y of [.94,1.08,3.41,3.78])coach.push(box(s*1.72,y,0,.067,.054,9.36,gold));
      for(const z of [-3.85,3.85])coach.push(box(s*1.75,1.66,z,.06,1.36,.98,wood),box(s*1.79,1.66,z,.03,.9,.61,copper));
      for(const j of [-3.4,-2.24,2.24,3.4])coach.push(M.moved(M.turnedZ(drum(0,0,0,.56,.21,iron),pi/2),s*1.44,.56,j));
    }
    const body=mesh(...coach),train=[loco];yield;
    for(let i=1;i<=cars.length+3;i++){
      const n=add(root,body);train.push(n);if(i%4===0)yield;
      if(!lite)board(n,-1.744,1.71,0,-pi/2,5.2,.95,(cars[i]||"INTEREST DUE").toUpperCase());
    }
    const steam=[],sparks=[];
    const fleck=mesh(box(0,0,0,.05,.06,.32,fire,1));
    for(let i=0;i<(lite?5:14);i++){steam.push(add(root,plume));sparks.push(add(loco,fleck));}
    const lamp=add(loco,plume,0,2.41,-4.59,pi);
    lamp.scale.x=lamp.scale.y=1.55;lamp.smokeOpacity=.43;
    return (distance,t,brake,extra,calm)=>{
      const front=62-distance%280,spin=distance/.92;
      for(let i=0;i<train.length;i++){
        const n=train[i],z=front+i*(10-.21*brake);
        n.visible=Math.abs(z)<54 && i<cars.length+extra;
        if(!n.visible)continue;
        n.position.x=trackX(z);n.position.y=4.1;n.position.z=z;n.rotation.y=Math.atan(.006*z);
      }
      if(loco.visible){
        for(let j=0;j<wheels.length;j++)wheels[j].rotation.z=-spin;
        for(let j=0;j<2;j++){
          rods[j].position.y=.92+.48*Math.cos(spin);
          rods[j].position.z=.1+.48*Math.sin(spin);
        }
        driver.rotation.z=.12+Math.sin(t*2)*.09+brake*.38;lamp.glow=1.5+Math.sin(t)*.17;
      }
      for(let i=0;i<steam.length;i++){
        const u=(t*.53+i/steam.length)%1,n=steam[i],z=front-2.9+u*11;
        n.visible=!calm && Math.abs(z)<49;
        if(n.visible){
          n.position.x=trackX(z)+u*Math.sin(i*3);n.position.z=z;n.position.y=8.85+u*6;
          n.scale.x=n.scale.y=1.1+u*2.1;n.rotation.y=-pi/2;n.rotation.z=u+i;
          n.smokeOpacity=(1-u)*.97;
        }
        const f=sparks[i];f.visible=brake>.1 && !calm;
        f.position.x=-1.73-u;f.position.y=.15+u*(1-u);f.position.z=(i%4)*1.8-2.64+u*3;
      }
      return front;
    };
  };
  const liftX=z=>{
    const u=BL.math.clamp((-z-8)/20,0,1);
    return 11.88+3.9*u*u;
  };
  const liftY=z=>{
    const u=BL.math.clamp((-z-7)/21,0,1);
    return .12+5.32*u*u*(3-2*u);
  };
  const pier=function* (root,lite,vapour){
    const p=[],deck=(x,z,w,d)=>{
      p.push(box(x,-.24,z,w,.46,d,iron));
      for(let i=0;i<w;i++)p.push(box(x-w/2+i+.5,-.052,z,.974,.104,d,i%2?wood:"#754535"));
    };
    deck(3,4,6,4);deck(10,1,8,16);deck(20.5,4,13,4);deck(32,21,10,42);
    const flush=()=>{add(root,mesh(...p));p.length=0;};
    flush();yield;
    const rail=(x,z,a,b)=>{
      const n=Math.ceil(Math.hypot(x-a,z-b)/2.4);
      for(let i=0;i<=n;i++){
        const u=x+(a-x)*i/n,v=z+(b-z)*i/n;
        p.push(box(u,.51,v,.095,1.02,.095,iron),box(u,1.07,v,.13,.12,.13,gold,.92));
      }
      for(const y of [.38,1])p.push(beam(x,y,z,a,y,b,.08,copper));
    };
    for(const x of [0,14])for(const z of [2,6])rail(x,z,x?27:6,z);
    for(const x of [6,14,27]){rail(x,2,x,x===27?0:-7);rail(x,6,x,x===27?42:9);}
    rail(6,-7,10,-7);rail(6,9,14,9);rail(27,0,37,0);rail(37,0,37,42);rail(27,42,37,42);
    flush();yield;
    for(const x of [6,14,27]){
      for(const z of [2,6])p.push(box(x,1.73,z,.23,4.2,.23,iron),box(x,3.92,z,.36,.51,.36,cream,1));
    }
    for(const z of [2,6]){
      for(let j=0;j<13;j++){
        const a=(j-6.5)/6.5,b=(j-5.5)/6.5,h=1.52+2*a*a;
        p.push(beam(14+j,h,z,15+j,1.52+2*b*b,z,.08),box(14+j,h/2,z,.04,h,.04,gold));
      }
    }
    for(const z of [-6.8,.8,8.7])arch(p,10,0,z,3.8,3,.25);
    p.push(box(8.14,2,-6.86,3.9,4,.16,blue),box(8,.48,-5.13,2.8,.96,.78,wood),
      box(8,1,-5.13,2.96,.08,.92,gold),box(10,5.74,-3.1,7.8,.22,8.2,iron));
    for(const x of [6.3,13.7])p.push(box(x,3.7,1,.26,.28,16,copper));
    for(const x of [7.2,8,8.8])p.push(box(x,.26,8.42,.7,.52,.56,wood),box(x,.56,8.42,.31,.11,.14,gold));
    p.push(box(10.4,.46,8.48,2.4,.2,.71,wood),box(10.4,.94,8.82,2.4,.9,.08,copper));
    flush();yield;
    clerk(root,8,0,-5.94,0,true);
    board(root,-.215,3.58,4,-pi/2,4.16,1.02,"STATION  21","SOVEREIGN   /   FOUNDRY");

    board(root,9.95,4.07,-6.75,0,6.7,1.02,"NOTHING STOPS THIS TRAIN","FISCAL DOMINANCE   •   INSPIRED BY LYN ALDEN");
    board(root,8.14,2.91,-6.73,0,3.52,.94,"BALANCED BUDGET","DELAYED INDEFINITELY");
    board(root,9.9,3,1.03,0,5.75,.79,"BOARD AHEAD    /    FOUNDRY RIGHT");
    board(root,13.87,1.68,-2,-pi/2,3.7,.81,"EXPRESS SHUTTLE","BOARD HERE");
    flush();yield;
    for(let j=0;j<5;j++){
      const z=3.4+j*6.3;
      p.push(box(36.68,.52,z,.52,1,.58,blue),box(36.64,1.1,z,.56,.24,.66,copper),
        box(35.45,.014,z,1.76,.027,1.97,blue),box(35.45,.031,z,1.57,.016,1.76,"#206267",.74));
      board(root,36.32,1.27,z,-pi/2,2.75,.68,(j+1)+"  "+engines[j].toUpperCase(),["POWER","COOLING","RIGS","POOL","NODE"][j]);
      arch(p,32,0,z-3,4.91,4.65,.42);
      p.push(box(32,8.67,z,.26,.34,6.4,copper),box(28.25,4.03,z,.18,.18,6.4,gold));
      flush();yield;
    }
    // Walk over the covered hash channel. The ceiling carries a five-bay chain.
    p.push(box(29.53,.018,16,1.42,.032,31,iron));
    for(const x of [28.77,30.3])p.push(box(x,.031,16,.08,.062,31,copper));
    for(let i=0;i<6;i++)p.push(box(32,6.26,4+i*4.55,1.17,1.17,1.17,blue),box(32,6.26,4+i*4.55,.18,.18,4.58,gold));
    board(root,32,8.36,38.84,pi,6.6,.75,"HEART OF THE FOUNDRY");
    for(const s of [-1,1])p.push(beam(32+s*3,0,39,32+s*3,6.84,39,.21,copper),
      beam(32+s*3,6.84,39,32,7.88,39,.17,gold),box(32+s*3,1.72,39,.34,.21,.34,gold));
    const dial=board(root,32,1.48,38.68,pi,5.7,1.07,"WAITING FOR TIP");
    const mark=board(root,32,.58,38.68,pi,5.7,.71,"TIMECHAIN","WAITING FOR BLOCK");
    add(root,mesh(...p));
    yield;
    const heart=add(root,null,32,4.61,38.34);
    const teeth=[];
    for(let i=0;i<48;i++)teeth.push(M.turnedZ(box(0,2.29,0,.17,.37,.29,i%2?gold:copper),pi*i/24));
    add(heart,mesh(...teeth));
    add(heart,mesh(ring(0,0,0,2.28,.12,gold),ring(0,0,0,2.06,.07,copper)));
    const stained=medal(4.1);
    add(heart,stained,0,0,.052);add(heart,stained,0,0,-.052,pi);
    yield;
    const glyphs=[],jets=[],chips=[],flash=[],stars=[];
    for(let i=0;i<8;i++){
      const row=add(root,null,29.53,.043,0);row.rotation.x=-pi/2;
      board(row,0,0,0,0,1.3,3.11,["A7","DD","89","0E","C5","23","4B","00"][i],"SHA256",i===7?fire:glass);
      glyphs.push(row);
    }
    yield;
    const parcels=lite?3:7;
    for(let i=0;i<5;i++){
      for(let k=0;k<parcels;k++)jets.push(add(root,vapour,40,6.4,5.14+i*6.3,-pi/2));
      flash.push(add(root,mesh(box(0,0,0,.1,.15,2.66,fire,1)),36.26,.8,3.4+i*6.3));
    }
    const cube=add(root,mesh(box(0,0,0,1.82,1.82,1.82,fire,1),ring(0,0,-.93,.72,.066,cream)),32,6.26,29);
    const veins=[],wire=mesh(box(0,0,0,.044,.08,.06,cream,1));
    for(let i=0;i<16;i++)veins.push(add(cube,wire,(i-7.5)*.072,0,-.941));
    const engrave=hash=>{
      for(let i=0;i<16;i++){
        const n=veins[i],value=parseInt(hash[48+i],16)||0;
        n.scale.y=1+value*.69;n.visible=hash.length===64;
      }
    };
    engrave("");
    const chip=mesh(box(0,0,0,.064,.13,.064,gold,1));
    for(let i=0;i<(lite?16:48);i++)chips.push(add(root,chip));
    // 210 points, each representing 100,000 of the nominal cap.
    const dots=[];
    for(let j=0;j<10;j++)dots.push(box(0,j*.27,0,.118,.119,.118,fire,1));
    const million=mesh(...dots);
    for(let i=0;i<21;i++)stars.push(add(root,million,27.8+i*.42,3.14,41.69));
    // The funicular runs on its own pair of brass rails to meet the running
    // board. Sample the same curve used by the trolley to keep wheels on rail.
    for(const side of [-1,1]){
      for(let j=0;j<24;j++){
        const z=-2-j*26/24,b=z-26/24;
        const x=liftX(z)+side*.82,a=liftX(b)+side*.82;
        p.push(beam(x,liftY(z)-.45,z,a,liftY(b)-.45,b,.103,gold));
        if(j%4===0 && j>=4)p.push(box(x,liftY(z)*.5-3,z,.22,liftY(z)+5,.23,iron),
          box(x,liftY(z)-.61,z,2.2,.18,.23,copper));
      }
    }
    flush();yield;
    const cage=[box(0,-.18,0,2.74,.29,3.26,iron),box(0,-.091,0,2.81,.051,3.3,gold)];
    for(let j=-5;j<=5;j++)cage.push(box(j*.24,-.022,0,.228,.054,3.13,j%2?wood:"#794036"));
    for(const s of [-1,1]){
      cage.push(box(s*1.31,.43,0,.121,.84,3.16,blue),box(s*1.31,.94,0,.122,.1,3.23,gold),
        box(s*1.31,.27,0,.154,.061,3.25,copper),box(0,.38,s*1.52,2.66,.72,.129,wood),
        box(0,.8,s*1.52,2.66,.081,.145,gold));
      for(const z of [-1.51,1.51]){
        cage.push(box(s*1.31,.66,z,.154,1.46,.153,copper),BL.pokerTerrace.terraceLamp(s*1.31,1.29,z),
          M.moved(M.turnedZ(drum(0,0,0,.23,.18,iron),pi/2),s*.82,-.288,z*.61));
      }
      for(let j=-3;j<=3;j++)cage.push(box(s*1.31,.59,j*.37,.153,.694,.043,gold));
    }
    const shuttle=add(root,mesh(...cage));
    board(shuttle,0,.426,1.61,0,2.25,.56,"STATION  21","NIGHT EXPRESS");
    shuttle.visible=false;
    const update=(t,age,seed,calm)=>{
      const party=age>=0 && age<30,beat=party && !calm;
      for(let i=0;i<5;i++){
        for(let k=0;k<parcels;k++){
          const u=(age-9-i*.69-k*.21)/4,n=jets[i*parcels+k];
          n.visible=beat && u>0 && u<1;
          if(!n.visible)continue;
          n.position.y=6.36+u*12;n.position.z=5.14+i*6.3+u*u*3;
          n.rotation.z=u*1.5+k;n.scale.x=n.scale.y=1.4+u*3;
          n.smokeOpacity=(1-u)*.91;
        }
        flash[i].glow=party && age>3+i*.61?3:1;
      }
      heart.rotation.y=calm?0:.31*Math.sin(t*.24);
      for(let i=0;i<8;i++)glyphs[i].position.z=.5+(i*3.78+t*2.7)%30;
      const rise=beat?BL.math.clamp((age-18)/4,0,1):1;
      cube.visible=!party || age>=18;cube.position.y=6.26+7*(1-rise);cube.rotation.y=(1-rise)*pi*2;
      cube.glow=party?2.2:1;
      const rare=seed%64===0;
      heart.rotation.z=calm?0:.12*Math.sin(t*.23)+(beat && rare?2*pi*rise:0);
      for(let i=0;i<chips.length;i++){
        const n=chips[i],u=(age-14-i*.054)/8,a=i*2.4+u*4+seed*.01;
        n.visible=beat && u>=0 && u<=1;
        if(!n.visible)continue;
        n.position.x=32+Math.cos(a)*(1-u)*(rare?11:6);n.position.y=.25+u*6+Math.sin(pi*u)*6;n.position.z=4+25*u+Math.sin(a)*3;
      }
    };
    return {shuttle,update,dial,mark,stars,engrave};
  };
  const build=function* (parent,lite,vapour){
    const root=add(parent,null,edge);root.visible=false;
    const hands=yield* gallery(root,lite);
    const falls=yield* landscape(root,lite);
    const train=yield* rollingStock(root,lite,vapour);
    const station=yield* pier(root,lite,vapour);
    return {root,falls,train,station,hands};
  };
  BL.pokerRailway={build,liftX,liftY,edge,cab,engines,cars,mesh,add,board,carpet,medal,spill,floorPanel,panel,arch,clerk,box,beam,ring,drum,iron,blue,copper,gold,wood,red,glass,fire,cream};
})();
