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
  // Painted on enamel. Reuse the same canvas and texture for changing drum readings.
  const board=(root,x,y,z,yaw,w,h,title,line="",color=cream)=>{
    const g=M.panel({w,h,tilesX:1,tilesY:1,color:"#ffffff",emissive:.94});
    g.castShadow=false;g.fogPierce=.9;
    const canvas=document.createElement("canvas");canvas.width=512;canvas.height=Math.max(64,Math.round(512*h/w));
    const ctx=canvas.getContext("2d"),H=canvas.height;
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
  const landscape=(root,lite)=>{
    const rand=BL.math.mulberry32(1789);
    for(const side of [-1,1]){
      const p=[];
      for(let k=0;k<14;k++){
        const x=12+rand()*80,z=side*(76+rand()*31),h=19+rand()*52;
        p.push(M.moved(M.lathe({profile:[[32,-21],[19,h*.18],[7,h*.72],[1,h]],segments:7,color:k%2?"#253544":"#343f58",emissive:.32}),x,0,z),
          M.moved(M.lathe({profile:[[7.15,h*.72],[1,h+.2]],segments:7,color:"#8197a9",emissive:.44}),x,0,z));
      }
      add(root,mesh(...p));
      const portal=add(root,null,trackX(49),4,49*side,Math.atan(.294*side)+(side>0?pi:0)),stone=[];
      arch(stone,0,0,0,4.4,4,.9);
      stone.push(box(0,3,-.6,9,7,.22,"#10151b"),box(0,7,-.66,6,2,.22,iron));
      for(const s of [-1,1])stone.push(box(s*5.8,3.2,0,2.4,9,1.25,blue),box(s*4.12,4,.6,.28,.72,.25,fire,1));
      add(portal,mesh(...stone));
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
      add(root,mesh(...p));
    }
    const water=mesh(box(0,0,0,.16,4,.17,glass,.73)),falls=[];
    for(let i=0;i<(lite?12:36);i++)falls.push(add(root,water,47+rand()*2,0,37+rand()*6));
    return t=>{for(let i=0;i<falls.length;i++)falls[i].position.y=12-(i*7.13+t*8)%27;};
  };
  const rollingStock=(root,lite)=>{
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
    add(loco,mesh(...p));const driver=clerk(loco,-1.19,2.13,3.17,-pi/2,true);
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
      for(let j=-3;j<=3;j++)coach.push(box(s*1.65,3.1,j*1.47,.17,1.54,.23,wood));
      for(const j of [-3.4,-2.24,2.24,3.4])coach.push(M.moved(M.turnedZ(drum(0,0,0,.56,.21,iron),pi/2),s*1.44,.56,j));
    }
    const body=mesh(...coach),train=[loco];
    for(let i=1;i<=cars.length+3;i++){
      const n=add(root,body);train.push(n);
      if(!lite)board(n,-1.744,1.71,0,-pi/2,5.2,.95,(cars[i]||"INTEREST DUE").toUpperCase());
    }
    const plume=mesh(drum(0,-.44,0,.68,.88,"#a69085",.58,7)),steam=[],sparks=[];
    const fleck=mesh(box(0,0,0,.05,.06,.32,fire,1));
    for(let i=0;i<(lite?5:14);i++){steam.push(add(root,plume));sparks.push(add(loco,fleck));}
    const lamp=add(loco,mesh(box(0,0,0,.06,.06,3,cream,1)),0,2.4,-6);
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
          n.scale.x=n.scale.y=n.scale.z=.47+u*1.61;n.rotation.z=u+i;
        }
        const f=sparks[i];f.visible=brake>.1 && !calm;
        f.position.x=-1.73-u;f.position.y=.15+u*(1-u);f.position.z=(i%4)*1.8-2.64+u*3;
      }
      return front;
    };
  };
  const pier=(root,lite)=>{
    const p=[],deck=(x,z,w,d)=>{
      p.push(box(x,-.24,z,w,.46,d,iron));
      for(let i=0;i<w;i++)p.push(box(x-w/2+i+.5,-.052,z,.974,.104,d,i%2?wood:"#754535"));
    };
    deck(3,4,6,4);deck(10,1,8,16);deck(20.5,4,13,4);deck(32,21,10,42);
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
    rail(6,-7,14,-7);rail(6,9,14,9);rail(27,0,37,0);rail(37,0,37,42);rail(27,42,37,42);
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
    p.push(box(10,2,-6.86,7.5,4,.16,blue),box(8,.48,-5.13,2.8,.96,.78,wood),
      box(8,1,-5.13,2.96,.08,.92,gold),box(10,5.74,-3.1,7.8,.22,8.2,iron));
    for(const x of [6.3,13.7])p.push(box(x,3.7,1,.26,.28,16,copper));
    for(const x of [7.2,8,8.8])p.push(box(x,.26,8.42,.7,.52,.56,wood),box(x,.56,8.42,.31,.11,.14,gold));
    p.push(box(10.4,.46,8.48,2.4,.2,.71,wood),box(10.4,.94,8.82,2.4,.9,.08,copper));
    clerk(root,8,0,-5.94,0,true);
    board(root,-.05,3.58,4,-pi/2,5.5,1.02,"STATION  № 21","THE SOVEREIGN   •   MINING FOUNDRY");
    for(const z of [1.96,6.04])p.push(box(.14,1.56,z,.19,3.12,.19,copper));
    board(root,10,3.22,-6.75,0,6.8,1.11,"NOTHING STOPS THIS TRAIN","FISCAL DOMINANCE   •   INSPIRED BY LYN ALDEN");
    board(root,11.52,1.65,-6.73,0,3.52,1.26,"BALANCED BUDGET","DELAYED INDEFINITELY");
    board(root,9.9,3,1.03,0,5.75,.79,"BOARD  ↑     •     FOUNDRY  →");
    board(root,13.87,1.68,-2,-pi/2,3.7,.81,"EXPRESS SHUTTLE","BOARD HERE");
    for(let j=0;j<5;j++){
      const z=3.4+j*6.3;
      p.push(box(36.68,.52,z,.52,1,.58,blue),box(36.64,1.1,z,.56,.24,.66,copper),
        box(35.45,.014,z,1.76,.027,1.97,blue),box(35.45,.031,z,1.57,.016,1.76,"#206267",.74));
      board(root,36.32,1.27,z,-pi/2,2.75,.68,(j+1)+"  "+engines[j].toUpperCase(),["POWER","COOLING","RIGS","POOL","NODE"][j]);
      arch(p,32,0,z-3,4.91,4.65,.42);
      p.push(box(32,8.67,z,.26,.34,6.4,copper),box(28.25,4.03,z,.18,.18,6.4,gold));
    }
    // Walk over the covered hash channel. The ceiling carries a five-bay chain.
    p.push(box(29.53,.018,16,1.42,.032,31,iron));
    for(const x of [28.77,30.3])p.push(box(x,.031,16,.08,.062,31,copper));
    for(let i=0;i<6;i++)p.push(box(32,6.26,4+i*4.55,1.17,1.17,1.17,blue),box(32,6.26,4+i*4.55,.18,.18,4.58,gold));
    board(root,32,3.26,31.9,pi,7.6,1.25,"THE HEART OF THE FOUNDRY","PROOF OF WORK    /    21 000 000");
    const dial=board(root,32,1.77,41.8,pi,7.5,2,"WAITING FOR TIP");
    const mark=board(root,32,6.34,31.9,pi,5.9,1.2,"TIMECHAIN","WAITING FOR BLOCK");
    add(root,mesh(...p));
    const heart=add(root,null,32,5.8,36);
    add(heart,mesh(ring(0,0,0,2.28,.12,gold),ring(0,0,0,2.06,.07,copper)));
    board(heart,0,0,.01,0,2.83,2.83,"₿","21 MILLION",fire);
    board(heart,0,0,-.01,pi,2.83,2.83,"₿","21 MILLION",fire);
    const glyphs=[],jets=[],chips=[],flash=[],stars=[];
    for(let i=0;i<8;i++){
      const row=add(root,null,29.53,.043,0);row.rotation.x=-pi/2;
      board(row,0,0,0,0,1.3,3.11,["A7","DD","89","0E","C5","23","4B","00"][i],"SHA256",i===7?fire:glass);
      glyphs.push(row);
    }
    const jet=mesh(drum(0,0,0,.47,1,"#a3e7ee",.8,7));
    for(let i=0;i<5;i++){
      jets.push(add(root,jet,40,6.4,5.14+i*6.3));
      flash.push(add(root,mesh(box(0,0,0,.1,.15,2.66,fire,1)),36.26,.8,3.4+i*6.3));
    }
    const cube=add(root,mesh(box(0,0,0,1.82,1.82,1.82,fire,1),ring(0,0,-.93,.72,.066,cream)),32,6.26,29);
    const chip=mesh(box(0,0,0,.064,.13,.064,gold,1));
    for(let i=0;i<(lite?16:48);i++)chips.push(add(root,chip));
    // 210 points, each representing 100,000 of the nominal cap.
    for(let i=0;i<21;i++){
      const dots=[];
      for(let j=0;j<10;j++)dots.push(box(0,j*.27,0,.118,.119,.118,fire,1));
      stars.push(add(root,mesh(...dots),27.8+i*.42,3.14,41.69));
    }
    const shuttle=add(root,mesh(box(0,-.16,0,3,.32,3,blue),box(0,-.09,0,3.1,.074,3.1,gold),
      box(1.39,.54,0,.14,1.08,3,iron),box(-1.39,.54,0,.14,1.08,3,iron)));
    shuttle.visible=false;
    const update=(t,age,seed,calm)=>{
      const party=age>=0 && age<30,beat=party && !calm;
      for(let i=0;i<5;i++){
        const u=BL.math.clamp((age-9-i*.69)/4,0,1),n=jets[i];
        n.visible=beat && u>0 && u<1;
        n.scale.y=12*Math.sin(u*pi);n.scale.x=n.scale.z=.76+u;
        flash[i].glow=party && age>3+i*.61?3:1;
      }
      heart.rotation.y=calm?0:t*.24;
      for(let i=0;i<8;i++)glyphs[i].position.z=.5+(i*3.78+t*2.7)%30;
      const rise=beat?BL.math.clamp((age-18)/4,0,1):1;
      cube.visible=!party || age>=18;cube.position.y=6.26+7*(1-rise);cube.rotation.y=(1-rise)*pi*2;
      cube.glow=party?2.2:1;
      for(let i=0;i<chips.length;i++){
        const n=chips[i],u=(age-14-i*.054)/8,a=i*2.4+u*4+seed*.01;
        n.visible=beat && u>=0 && u<=1;
        if(!n.visible)continue;
        n.position.x=32+Math.cos(a)*(1-u)*6;n.position.y=.25+u*6+Math.sin(pi*u)*6;n.position.z=4+25*u+Math.sin(a)*3;
      }
    };
    return {shuttle,update,dial,mark,stars};
  };
  const build=(parent,lite)=>{
    const root=add(parent,null,edge),falls=landscape(root,lite),train=rollingStock(root,lite),station=pier(root,lite);
    return {root,falls,train,station};
  };
  BL.pokerRailway={build,edge,cab,engines,cars,mesh,add,board,arch,clerk,box,beam,ring,drum,iron,blue,copper,gold,wood,red,glass,fire,cream};
})();
