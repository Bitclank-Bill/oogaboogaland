// The High Rollers floor is the treasury's own ice slab. All table placements are in hall metres.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,S=BL.scene;
  const gold="#cf9f55",cream="#ffe4a1",green="#154438",brass="#856036",red="#762936",stone="#28393c";
  // The treasury ceiling spans z -69.5 to -37. Both table rows and the corner
  // lounges mirror about its midpoint. The 2.1 m pitch difference follows the oval rugs.
  const centerZ=-53.25,columnPitch=8.6,rowPitch=10.7,places=[];
  for(const kind of ["poker","blackjack"])for(const row of [1,-1])for(const side of [-1,1]){
    const index=places.length%4,poker=kind==="poker",z=centerZ+row*rowPitch/2;
    places.push({kind,index,x:side*columnPitch*(poker?.5:1.5),z,yaw:side*Math.PI/2,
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
  const upholstered=(x,y,z,w,h,d,color)=>M.bevelBox({w,h,d,color,bevel:Math.min(h,d,w)*.23,offset:{x,y,z}});
  const oval=(a,b,profile,color,segments,emissive=0)=>{
    const g=M.lathe({profile,segments,color,emissive});
    for(let i=0;i<g.verts.length;i+=3){g.verts[i]*=a;g.verts[i+2]*=b;}
    return g;
  };
  // The carpet is one surface. Its border, lozenges and stepped field meet edge to edge.
  const carpet=(a,b,blue,lite)=>{
    const g=M.geometry(),n=lite?32:64;
    const yarn=(c)=>BL.math.hexToRgb(c);
    const dark=yarn(blue?"#233c43":"#432936"),field=yarn(blue?"#375958":"#743e4b");
    const weave=yarn(blue?"#64807a":"#99616a"),edge=yarn("#bc9a74"),line=yarn("#ceb593");
    let outer=null;
    for(const [radius,color] of [[1,dark],[.986,dark],[.976,edge],[.952,field],[.939,line],[.856,dark],[.845,edge],[.824,field],[.816,weave],[.795,field]]){
      const ring=[];
      for(let i=0;i<n;i++){const t=i*2*Math.PI/n;ring.push(M.pushVert(g,a*radius*Math.cos(t),.027,b*radius*Math.sin(t)));}
      if(outer)for(let i=0;i<n;i++){const j=(i+1)%n;M.face(g,[outer[i],ring[i],ring[j],outer[j]],color);}
      outer=ring;
    }
    const center=M.pushVert(g,0,.027,0);
    for(let i=0;i<n;i++)M.face(g,[outer[i],center,outer[(i+1)%n]],field);
    // Elongated seed diamonds woven into the dark border.
    for(let i=0;i<n/2;i++){
      const t=(2*i+.5)*2*Math.PI/n,dt=4.4/n;
      const v=(r,u)=>M.pushVert(g,a*r*Math.cos(u),.031,b*r*Math.sin(u));
      M.face(g,[v(.898,t-dt),v(.864,t),v(.898,t+dt),v(.932,t)],i%2?weave:edge);
    }
    g.castShadow=false;return g;
  };
  const clubChair=(leather,light,lite)=>{
    const pieces=[],n=lite?8:14;
    pieces.push(oval(.35,.31,[[0,.03],[1,.03],[.94,.075],[0,.075]],bronze,n),
      oval(1,1,[[.18,.07],[.11,.12],[.09,.33],[.24,.38]],walnut,n),
      upholstered(0,.38,0,.77,.09,.60,champagne),upholstered(0,.445,.012,.78,.095,.61,leather));
    // A low wraparound back: five upholstered flutes on a continuous walnut shell.
    for(let k=-2;k<=2;k++){
      const a=k*.255,h=.45-.045*Math.abs(k);
      const petal=M.merge(upholstered(0,.49+h/2,-.36,.19,h+.09,.13,walnut),
        upholstered(0,.52+h/2,-.29,.163,h,.115,k%2?leather:light),
        upholstered(0,.54+h,-.34,.177,.027,.095,champagne));
      pieces.push(M.moved(M.turnedY(petal,-a),.46*Math.sin(a),0,-.32*(Math.cos(a)-1)));
    }
    for(const side of [-1,1]){
      pieces.push(M.beam(side*.34,.42,.16,side*.34,.60,.16,.041,bronze),
        upholstered(side*.35,.62,-.03,.082,.08,.44,leather));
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
  // The back, welt and seat all follow the same arc, so the banquette reads as one piece.
  const banquette=(lite)=>{
    const parts=[],steps=lite?12:24;
    const arc=(inner,outer,y0,y1,color)=>{
      const g=M.geometry(),rows=[],c=BL.math.hexToRgb(color);
      for(let i=0;i<=steps;i++){
        const t=(i/steps-.5)*2.58,point=(r,y)=>M.pushVert(g,2.35*r*Math.sin(t),y,-1.52*r*Math.cos(t));
        rows.push([point(inner,y0),point(outer,y0),point(outer,y1),point(inner,y1)]);
        if(i)for(let k=0;k<4;k++){const j=(k+1)%4;M.face(g,[rows[i-1][j],rows[i][j],rows[i][k],rows[i-1][k]],c);}
      }
      M.face(g,rows[0].slice().reverse(),c);M.face(g,rows[steps],c);
      return g;
    };
    parts.push(arc(.69,.96,.025,.14,walnut),arc(.64,1,.10,.25,bronze),arc(.64,1.015,.25,.29,champagne),arc(.61,1,.29,.49,"#855656"),
      arc(.93,1.04,.49,1.23,walnut),arc(.92,1.05,1.23,1.27,champagne));
    for(let i=0;i<13;i++){
      const t=(i-6)*.194;
      const yaw=-Math.atan2(1.52*Math.sin(t),2.35*Math.cos(t));
      const pad=upholstered(0,0,0,Math.hypot(2.35*Math.cos(t),1.52*Math.sin(t))*.174,.71,.17,i%2?"#935f60":"#a16d68");
      parts.push(M.moved(M.turnedY(pad,yaw),2.35*.922*Math.sin(t),.856,-1.52*.922*Math.cos(t)));
    }
    return M.merge(...parts);
  };
  const drinksTable=lite=>{
    const n=lite?12:24;
    const parts=[oval(.65,.33,[[0,.03],[1,.03],[1,.07],[.8,.11]],bronze,n),
      oval(.26,.17,[[1,.09],[.75,.21],[.75,.47],[1,.54]],walnut,n),
      oval(1.04,.53,[[.9,.51],[1,.55],[1,.58],[0,.58]],champagne,n),
      oval(1.04,.53,[[1,.58],[1,.612],[.98,.624],[0,.624]],"#455f59",n)];
    // A low serving tray and two cut tumblers leave most of the stone top bare.
    parts.push(M.moved(oval(.32,.21,[[0,0],[1,0],[1,.027],[.93,.027],[.93,.015],[0,.015]],bronze,n),.25,.624,0));
    for(const dx of [.12,.37])parts.push(M.moved(oval(1,1,[[.064,0],[.080,.16],[.072,.16],[.069,.13],[0,.13]],"#a4bec0",8,.12),dx,.645,dx-.24));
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
  const sculpturePlinth=(halfWidth,lite)=>{
    const n=lite?16:32,depth=.51;
    return BL.pokerMarble.staticMesh(M.merge(
      oval(halfWidth,depth,[[0,0],[.96,0],[1,.075],[1,.14],[.96,.17],[.94,.31],[.98,.34],[.96,.40],[0,.40]],stone,n),
      oval(halfWidth,depth,[[.963,.161],[.963,.184]],champagne,n),
      oval(halfWidth,depth,[[.977,.345],[.977,.365]],"#d8f3eb",n,.53)));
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
    const base=tableBase(lite),pokerChair=clubChair("#703f46","#86505a",lite),bjChair=clubChair("#345954","#456963",lite);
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
        table.root.rotation.y=yaw;S.addChild(deck,table.root);
        seats.push(...table.chairs);
        add(table.root,blackjackBand);
        for(const b of BL.blackjackFloor.blocks([{x:0,z:0}]))block(x+Math.sign(yaw)*b.z,z-Math.sign(yaw)*b.x,b.hz,b.hx);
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
      add(deck,rugs[which],x,0,z,yaw);
      add(deck,lamps[which],x,0,z,yaw);
      const sign=Math.sign(yaw),mx=x+sign*(poker?-2.93:-2.08),mz=z+sign*1.35;
      block(mx,mz,.23,.23);
      // The enamel number is fixed to the lamp standard, legible from either approach.
      box(mx,2.51,mz,.90,.42,.13,champagne);
      box(mx,2.51,mz,.84,.36,.15,green);
      const plate=BL.pokerIce.line((poker?"P":"B")+(index+1),.044,cream,lite);
      for(const face of [-1,1])add(deck,plate.geometry,mx,2.51,mz+face*.085,face<0?Math.PI:0);
    }
    const railing=BL.highRollerIce.railing(lite);
    const rail=(x,z,xx,zz)=>{
      const dx=xx-x,dz=zz-z,length=Math.hypot(dx,dz),count=Math.ceil(length/2.9),yaw=Math.atan2(-dz,dx);
      for(let i=0;i<count;i++){
        const t=(i+.5)/count,bay=add(deck,railing.bay,x+dx*t,0,z+dz*t,yaw);
        bay.scale.x=length/(count*2.8);
        add(bay,railing.ribs);
      }
    };
    const liftX=BL.pokerVault.LIFT.x;
    rail(-19.85,-69.35,19.85,-69.35);rail(-19.85,-37.15,liftX-2.25,-37.15);rail(liftX+2.25,-37.15,19.85,-37.15);
    for(const x of [-19.85,19.85])rail(x,-69.35,x,-37.15);
    for(const x of [liftX-2.25,liftX+2.25])rail(x,-37.15,x,-34.25);
    for(const [xs,zs] of [[[-19.85,19.85],[-69.35,-37.15]],[[liftX-2.25,liftX+2.25],[-37.15,-34.25]]]){
      for(const x of xs)for(const z of zs)add(add(deck,railing.end,x,0,z),railing.crown);
    }
    box(liftX,-.06,-35.625,4.5,.12,2.75,stone);
    for(const dx of [-1.9,-1.7,1.7,1.9])box(liftX+dx,.014,-35.625,.065,.024,2.75,gold);
    const sofa=banquette(lite),cocktail=drinksTable(lite),heater=radiantHeater(lite);
    // Quieter borders on the lounge carpets leave the card tables as the focus.
    const loungeRug=M.merge(oval(3.65,1.92,[[1,.027],[.979,.027]],"#66504c",40),
      oval(3.65,1.92,[[.979,.027],[.966,.027]],"#bc9a74",40),
      oval(3.65,1.92,[[.966,.027],[.92,.027]],"#806763",40),
      oval(3.65,1.92,[[.92,.027],[.907,.027]],"#a68a77",40),
      oval(3.65,1.92,[[.907,.027],[0,.027]],"#705956",40));
    for(const side of [-1,1]){
      for(const rear of [true,false]){
        // Each booth sits the same distance inside both cap rails, facing the corner bisector.
        const end=rear?-1:1,setback=1.84,x=side*(19.85-setback),z=centerZ+end*(16.1-setback);
        const yaw=Math.atan2(-side,-end),scale=.76;
        const nook=add(deck,null,x,0,z,yaw);
        nook.scale.x=nook.scale.z=scale;
        const rug=add(nook,loungeRug);
        rug.scale.x=.82;rug.scale.z=.78;
        add(nook,sofa);add(nook,cocktail,0,0,.055);
        // Rotate each footprint with the corner booth, including the five short collision spans around its back.
        const c=Math.cos(yaw),s=Math.sin(yaw);
        const nookBlock=(u,v,w,d)=>block(x+scale*(c*u+s*v),z+scale*(c*v-s*u),
          scale*(Math.abs(c)*w+Math.abs(s)*d),scale*(Math.abs(s)*w+Math.abs(c)*d));
        block(x+scale*s*.055,z+scale*c*.055,
          scale*Math.hypot(c*1.04,s*.53),scale*Math.hypot(s*1.04,c*.53));
        for(let k=-2;k<=2;k++){
          const a=k*.50;
          nookBlock(2.02*Math.sin(a),-1.23*Math.cos(a),.52,.41);
        }
        const hx=x-side*2.70,hz=z+end*.46;
        add(deck,heater,hx,0,hz);block(hx,hz,.36,.36);
        lights.push(hx,deck.position.y+1.98,hz,5.4,2.05,1.02,.47,0);
      }
    }
    const splitBase=sculpturePlinth(.65,lite),wideBase=sculpturePlinth(2.10,lite);
    const setback=3.30,rearZ=-69.35+setback,frontZ=-37.15-setback,sideX=19.85-setback;
    for(const [name,x,z,yaw] of [["armillary",0,rearZ,0],["phoenix",0,frontZ,Math.PI],
      ["nautilus",-sideX,centerZ,Math.PI/2],["whale",sideX,centerZ,-Math.PI/2]]){
      const mount=add(deck,null,x,0,z,yaw),split=name==="armillary",c=Math.cos(yaw),s=Math.sin(yaw);
      for(const dx of split?[-1.48,1.48]:[0]){
        add(mount,split?splitBase:wideBase,dx);
        const w=split?.65:2.10;
        block(x+dx*c,z-dx*s,Math.abs(c)*w+Math.abs(s)*.51,Math.abs(s)*w+Math.abs(c)*.51);
      }
      for(const mesh of BL.highRollerIce.build(name,lite))add(mount,mesh);
      lights.push(x+s*.65,deck.position.y+.58,z+c*.65,5.3,.74,1.31,1.54,0);
    }
    add(deck,BL.pokerMarble.staticMesh(M.merge(...parts)));
    return {deck,seats,solids,blackjack,dealers,scopeZ:rearZ+.75,lights:Float32Array.from(lights)};
  };
  const lift=(root,add,mesh)=>{
    // The frame stands from the floor to just over the cab at the deck, under the glass roof.
    const {x,z}=BL.pokerVault.LIFT,height=BL.rollerMotion.height,top=height+4.3,frame=[],cab=[];
    for(const side of [-1,1]){
      for(const end of [-1,1]){
        const dx=side*2.32,dz=end*2.32;
        frame.push(mesh(.21,top,.21,green,dx,top/2,dz),mesh(.08,top,.08,gold,dx-side*.11,top/2,dz-end*.11));
        for(const y of [.25,3.75,4.2,height,top-.1])frame.push(mesh(.37,.19,.37,gold,dx,y,dz));
        for(let y=5;y<height;y+=1.2)frame.push(mesh(.1,.53,.1,cream,dx,y,dz+.11,.72));
      }
      cab.push(mesh(.13,1,4.43,green,side*2.16,.5,0),mesh(.16,.09,4.48,gold,side*2.16,1,0));
      for(let k=-2;k<=2;k++)cab.push(mesh(.09,4.2,.07,brass,side*2.17,2.1,k));
      for(const y of [0,height])for(const end of [-1,1]){
        frame.push(mesh(4.84,.31,.34,green,0,y+4.13,2.3*end),mesh(4.88,.075,.37,gold,0,y+3.95,2.3*end));
      }
    }
    for(const side of [-1,1]){
      for(let i=-2;i<=2;i++)frame.push(mesh(.035,top-.04,.035,gold,side*2.44,top/2,2.32+i*.039));
      for(const end of [-1,1]){
        const xx=side*2.31;
        for(let k=0;4.56+1.66*(k+1)<=height;k++){
          const y=4.56+1.66*k;
          frame.push(M.beam(xx,y,end*2.23,xx,y+1.66,end*.55,.065,brass),
            M.beam(xx,y,end*.55,xx,y+1.66,end*2.23,.065,gold));
        }
        for(const y of [2.6,height+2.6])frame.push(mesh(.32,.74,.29,cream,xx,y,end*2.44,.91));
      }
      cab.push(mesh(.15,.7,4.22,"#653d28",side*2.12,.48,0),mesh(.09,.08,4.32,gold,side*1.96,1.14,0));
    }
    frame.push(mesh(5.14,.21,5.14,gold,0,top,0));
    for(const y of [0,height]){
      const side=y?-1:1;
      frame.push(mesh(3.2,.46,.18,stone,0,y+3.67,side*2.39));
      const label=BL.pokerIce.line(y?"CASINO":"HIGH ROLLERS",.055,cream,false);
      add(root,label.geometry,x,y+3.67,z+side*2.51).rotation.y=y?Math.PI:0;
    }
    for(const y of [0,4.21])cab.push(mesh(4.5,.12,4.5,stone,0,y-.06,0),mesh(4.53,.04,4.53,gold,0,y-.11,0));
    const car=add(root,M.merge(...cab),x,0,z);
    add(root,M.merge(...frame),x,0,z);
    const glass=mesh(.085,3.1,4.3,"#a2c5c1",0,2.57,0);
    glass.glassOpacity=.26;glass.glassGrazing=.56;glass.castShadow=false;
    for(const side of [-1,1])add(car,glass,side*2.17);
    // A brass pointer follows the car between the two landing marks on both jambs.
    for(const side of [-1,1]){
      add(car,mesh(.32,.23,.21,cream,0,0,0,.94),side*2.31,2.95,2.45);
    }
    const leaves=[];
    for(const end of [-1,1])for(const side of [-1,1]){
      const leaf=add(car,M.merge(mesh(2.21,4.13,.08,green,0,2.07,0),mesh(2.05,3.8,.10,gold,0,2.07,0),
        mesh(1.96,3.69,.12,red,0,2.07,0),mesh(.10,3.5,.14,brass,side*.75,2.07,0)),0,0,end*2.17);
      leaves.push({end,side,leaf});
    }
    const operator=staff(car,1.2,-1,Math.PI/2),usher=staff(root,x,-28.7,0);
    const guards=[staff(root,0,-48.5,0,true),staff(root,0,-61.5,Math.PI,true)];
    for(const g of guards)g.root.position.y=height;
    add(car,mesh(.42,.75,.61,brass,0,.38,0),1.89,0,-.72);
    const lever=add(car,mesh(.1,.78,.1,gold,0,.39,0),1.9,.78,-.72);
    add(lever,mesh(.25,.25,.25,red,0,.8,0));
    const liftPose=(y,open,boarding=false)=>{
      car.position.y=y;
      for(const d of leaves){
        const gap=d.end>0?y===0:y===height;
        d.leaf.position.x=d.side*(1.11+(gap?open:0)*1.06);
        d.leaf.scale.x=gap?1-open*.94:1;
      }
      usher.root.position.x=x+(boarding?1.75:0);
      lever.rotation.x=y>0 && y<height?.67:-.3;
      operator.root.rotation.y=Math.PI/2+lever.rotation.x*.18;
      operator.parts.armR.rotation.x=-1.36-lever.rotation.x*.38;
      usher.parts.armL.rotation.x=boarding?-1.42:-.16;
      usher.parts.armL.rotation.z=boarding ? .58 : 0;
    };
    liftPose(0,1);
    const disposeStaff=()=>{operator.dispose();usher.dispose();for(const guard of guards)guard.dispose();};
    const showStaff=on=>{operator.root.visible=usher.root.visible=on;};
    return {car,liftPose,guards,showStaff,disposeStaff};
  };
  BL.highRollers={build,lift,near,places};
})();
