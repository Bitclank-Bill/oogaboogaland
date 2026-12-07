// The chapel's outside, on its island in the pool: walls, roof and glass round the nave, the island's ground and edge
// wall, and the rock below. The shrine grid locates both the buttresses and their living foundations.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,S=BL.scene,C=BL.pokerCathedral, tau=2*Math.PI;
  const add=(parent,geometry,x=0,y=0,z=0)=>{
    const n=S.createNode({geometry,position:{x,y,z}});S.addChild(parent,n);return n;
  };
  const box=(x,y,z,w,h,d,color)=>M.box({w,h,d,color,offset:{x,y,z}});
  // The outside's measures, shared with the island camera and its check (scene-poker.js, test/run.mjs): the roof's
  // eave under the room's height and its ridge over the eave, and how far it hangs past the walls; the edge wall's
  // thickness, height, posts and top; the buttress piers' tiers ([centre y, height, width along the wall, depth out]),
  // each set out from the wall line by `pierOut(d)` to its middle, under a cap band `PIER.cap` wider all round.
  const ROOF=Object.freeze({eaveDrop:.12,rise:7.8,hangX:.55,hangZ:.52});
  const WALL=Object.freeze({T:.3,H:.9,P:.45,top:1.03});
  const PIER=Object.freeze({cap:.18,tiers:Object.freeze([[.4,.8,1.85,3.7],[3.2,4.8,1.55,2.85],[7.6,4,1.32,2.35],[12.3,5.4,1,1.7],[16.95,3.9,.78,1.1]].map(Object.freeze)),
    out:d=>Math.max(d*.39,(d+.18)/2-.11)});
  const GLASS_BIAS=.5,stone="#eee5cf",shadow="#b7aa95",copper="#9a724e",masonryTone="#e4dbc9";
  // The island under the chapel (`BL.pokerCrossing.ISLAND`, local to the room). Its flat top is the ground's, at y 0;
  // the rock is its flanks: a lip from the top's edge out past the pool's dry hole (the island grown by 0.65), so no
  // gap shows between the ground and the water, then successive shelves pinching in under the water.
  const island=r=>{
    const I=BL.pokerCrossing.ISLAND;
    return {A:(I.x1-I.x0)/2,B:(I.z1-I.z0)/2,cx:(I.x0+I.x1)/2-r.x,cz:(I.z0+I.z1)/2-r.z};
  };
  const rock=(r,lite)=>{
    const g=M.geometry(),N=lite?48:80,{A,B,cx,cz}=island(r);
    // The rim's points on a unit rectangle, its corners among them, spaced by its sides' lengths.
    const unit=[],nA=Math.round(N/2*A/(A+B)),nB=N/2-nA;
    const edge=(x0,z0,x1,z1,n)=>{for(let i=0;i<n;i++)unit.push([x0+(x1-x0)*i/n,z0+(z1-z0)*i/n]);};
    edge(1,1,-1,1,nA);edge(-1,1,-1,-1,nB);edge(-1,-1,1,-1,nA);edge(1,-1,1,1,nB);
    // The top's edge, then the lip 0.8 out and just under the water; below them the shelves as before (scale, y, colour).
    const LIP=.8,FOOT=.9;
    const rings=[[0,0,null],[LIP,-.06,"#493c33"],[.99,-1.3,"#966b51"],[.96,-2.5,"#745747"],
      [.982,-2.8,"#bd8a66"],[.954,-3.7,"#96694f"],[.88,-5.6,"#765446"],[.9,-6.05,"#b47b58"],
      [.847,-7.8,"#8d6049"],[.73,-10.1,"#735448"],[.69,-11.3,"#946c55"],[.48,-13.8,"#584a42"],[.29,-15.8,"#58463e"]];
    const rows=[];
    for(let k=0;k<rings.length;k++){
      const [scale,y,color]=rings[k],row=[];
      for(let i=0;i<N;i++){
        const [u,v]=unit[i];
        if(k<2){row.push(M.pushVert(g,cx+u*(A+scale),y,cz+v*(B+scale)));continue;}
        const a=Math.atan2(v,u);
        const rim=1+.019*Math.sin(7*a)+.016*Math.cos(11*a)+.011*Math.sin(17*a);
        const weather=Math.min(k/6,1),chisel=weather*(.026*Math.sin(9*a+.27*k)+.035*Math.cos(5*a-.23*k));
        const span=scale*rim+chisel;
        row.push(M.pushVert(g,cx+u*(A+FOOT)*span,y+weather*(.77*Math.sin(4*a+.17*k)+.6*Math.cos(7*a))*(1+k*.08),cz+v*(B+FOOT)*span));
      }
      if(k){
        const prev=rows[k-1],rgb=BL.math.hexToRgb(color);
        for(let i=0;i<N;i++){
          const j=(i+1)%N,tone=.89+.12*Math.sin(i*.82)+.055*Math.cos(i*2.7+k);
          M.face(g,[prev[i],prev[j],row[j],row[i]],rgb.map(v=>Math.min(255,Math.round(v*tone))));
        }
      }
      rows.push(row);
    }
    // Weathered blocks project through the bedding where the roots grip the cliff.
    const random=BL.math.mulberry32(29531);
    const minerals=["#574842","#68554b","#846e59","#a98d70"].map(BL.math.hexToRgb);
    for(let n=0;n<(lite?64:124);n++){
      const k=2+Math.floor(random()*9),i=3*rows[k][Math.floor(random()*N)];
      const v=g.verts,scale=.55+random()*1.65;
      BL.hubModels.puff(g,v[i],v[i+1],v[i+2],scale*(1+random()),scale*(.5+random()*.65),scale*(1+random()),minerals,random,3,7);
    }
    g.twoSided=true;return g;
  };
  // A cubic spine with a common tangent at each knot keeps the branching contours continuous.
  const spline=points=>t=>{
    const u=Math.min(1,t)*(points.length-1),i=Math.min(points.length-2,Math.floor(u)),s=u-i;
    const a=points[Math.max(0,i-1)],b=points[i],c=points[i+1],d=points[Math.min(points.length-1,i+2)];
    const axis=j=>b[j]+.5*s*((c[j]-a[j])+s*(2*a[j]-5*b[j]+4*c[j]-d[j]+s*(3*b[j]-3*c[j]+d[j]-a[j])));
    return {x:axis(0),y:axis(1),z:axis(2)};
  };
  const rootWood=(r,lite)=>{
    const wood=[],random=BL.math.mulberry32(78219);
    for(const side of [-1,1])for(let j=0;j<C.bayCount;j++){
      const anchor=C.shrineAt(r,side,j),z=anchor.z,offset=random()*2-1;
      for(let n=0;n<(j%2?1:2);n++){
        const dir=n?-1:(j%2?-1:1),reach=21+random()*1.9,drop=8+random()*9,turn=dir*(2.2+random()*4.1);
        const corner=(j===0?1:j===C.bayCount-1?-1:0)*(n?0:1);
        const toe=turn*.7+corner*7.1;
        // Across the apron a root lies sunk in the ground, its back a low hump (at most about 0.35 m up), so none
        // stands between an island camera and the Ooga; past the edge it drops down the cliff.
        const path=spline([[Math.abs(anchor.x),-.85,0],[17,-.78,offset+dir*.8],[reach-.8,-.82,dir*1.8],
          [reach+.15,-2.2,turn],[reach-.5,-4.2,turn+.5*dir+corner*2],[reach-2.1,-7.3,turn-.9*dir+corner*4],
          [reach-4.6,-drop*.83,toe],[reach-6.7,-drop,toe+.9*dir]]);
        const world=t=>{const p=path(t);return {x:p.x*side,y:p.y,z:z+p.z};};
        const radius=t=>(n?.85:1.24)*Math.pow(1-t,.76)+.035;
        const grain=random()*tau;
        BL.pokerShrineTrees.grow(wood,world,radius(0),.035,lite?16:28,12,grain);
        // Low ridges follow the twists of the parent, disappearing back into it near the toe.
        for(let rib=0;rib<3;rib++){
          const trace=t=>{
            const p=world(t),angle=grain+rib*tau/3+2*t;
            p.x+=side*.80*radius(t)*Math.cos(angle);p.z+=.78*radius(t)*Math.sin(angle);return p;
          };
          BL.pokerShrineTrees.grow(wood,trace,.24*radius(0),.008,16,5,grain+rib);
        }
        for(const branch of [.38,.59]){
          const start=world(branch),end=world(branch+.27),kick=dir*(2.1+random()*1.8);
          const fork=spline([[start.x,start.y,start.z],[start.x+side*.36,start.y-.82,start.z+kick*.33],
            [end.x+side*.65,end.y+.25,end.z+kick],[end.x-side*2,end.y-2.5,end.z+kick*1.35]]);
          BL.pokerShrineTrees.grow(wood,fork,radius(branch)*.48,.012,lite?8:14,7,grain);
        }
      }
    }
    const g=M.merge(...wood),bounds=S.boundsOf(g);g.smooth=true;
    g.imageSurface={canvas:BL.pokerShrineTrees.barkAtlas(),version:1,atlas:true,atlasMin:bounds.min,atlasMax:bounds.max,rect:[0,0,1,1],smooth:true};
    return g;
  };
  const garden=(r,lite)=>{
    const plants=[],tussocks=M.geometry(),grass=M.geometry(),random=BL.math.mulberry32(1627);
    const blade=["#aba665","#83834f","#b9a866","#929c62"].map(BL.math.hexToRgb);
    for(let i=0;i<(lite?80:210);i++){
      const side=i%2?1:-1,end=i%5===0;
      const x=end?(random()-.5)*r.w:side*(r.w/2+1.1+random()*2.75);
      const z=end?side*(r.d/2+1.4+random()*1.7):(random()-.5)*(r.d+1);
      const tall=.4+random()*.7;
      // The forecourt before the door is paved.
      if(end && side>0)continue;
      if(i%3===0)BL.hubModels.puff(tussocks,x,.13,z,.38+random()*.45,.32+random()*.27,.35+random()*.5,
        blade,random,3,7);
      for(let j=0;j<10;j++){
        const a=random()*tau,c=Math.cos(a),s=Math.sin(a),span=.25+random()*.56;
        const v=M.pushVert(grass,x-.11*s,.08,z+.11*c);
        M.pushVert(grass,x+.11*s,.08,z-.11*c);M.pushVert(grass,x+c*span,tall*(.5+random()*.65),z+s*span);
        M.face(grass,[v,v+1,v+2],blade[j%4]);
      }
      if(i%8===0){
        const h=tall+1;
        plants.push(M.beam(x,.08,z,x+.12,h,z,.055,"#63805a"));
        for(let k=0;k<5;k++)plants.push(M.moved(M.lathe({profile:[[0,0],[.21-k*.022,.12],[.1,.23],[0,.27]],segments:5,
          color:k%2?"#967dc9":"#7361a6"}),x+.12+.08*Math.sin(k*2),h-.6+k*.17,z+.08*Math.cos(k*2)));
      }
    }
    const x=r.w/2+3.4,z=-r.d*.32;
    const stalk=(points,width)=>plants.push(M.tube({path:spline(points),radius:t=>width*Math.min(1,Math.sqrt((1-t)*26)+.012),rings:18,segments:10,colorFn:()=>"#548168"}));
    stalk([[x,.05,z],[x,2.9,z],[x+.13,5.7,z]],.42);
    stalk([[x,2.4,z],[x+.92,2.7,z],[x+1.04,4.45,z]],.26);
    stalk([[x,1.7,z],[x-.75,2.05,z+.3],[x-.82,3.1,z+.3]],.22);
    grass.twoSided=true;return [grass,M.merge(tussocks,...plants)];
  };
  // The island's flat top at y 0, outside the chapel's footprint: marble flags on the forecourt from the front wall to the
  // island's north edge, lawn on the apron round the other three walls. Cells of a few metres, so Canvas 2D sorts them.
  const islandTop=(r,lite)=>{
    const {A,B,cx,cz}=island(r),a=r.w/2,b=r.d/2,x0=cx-A,x1=cx+A,z0=cz-B,z1=cz+B,parts=[];
    const cells=(u0,u1,size)=>{const n=Math.max(1,Math.round((u1-u0)/size));return Array.from({length:n},(_,i)=>[u0+(u1-u0)*i/n,u0+(u1-u0)*(i+1)/n]);};
    cells(x0,x1,5).forEach(([xa,xb],i)=>parts.push(BL.pokerMarble.slab({w:xb-xa,h:.3,d:z1-b,seed:131+i,veins:3,on:"top",offset:{x:(xa+xb)/2,y:-.15,z:(b+z1)/2}})));
    const lawn=["#69734a","#636d46","#6f784e","#66704a"];
    const turf=(xa,xb,za,zb,size)=>{
      for(const [x,xx] of cells(xa,xb,size))for(const [z,zz] of cells(za,zb,size))
        parts.push(M.box({w:xx-x,h:.1,d:zz-z,color:lawn[parts.length%4],offset:{x:(x+xx)/2,y:-.05,z:(z+zz)/2}}));
    };
    const size=lite?4:6;
    for(const side of [-1,1])turf(side<0?x0:a,side<0?-a:x1,-b,b,size);
    turf(x0,x1,z0,-b,size);
    return M.merge(...parts);
  };
  // The 0.9 m wall round the island, its inner face on the island's edge so the walk reaches it and no further, standing
  // on the rock's lip outside; posts at its corners and every few metres, and either side of the bridge's landing,
  // which they leave open across the deck's walk.
  const edgeWall=(r,lite)=>{
    const {A,B,cx,cz}=island(r),X=BL.pokerCrossing,ox=X.X-r.x,open=X.HALF,T=WALL.T,H=WALL.H,P=WALL.P,parts=[],seen=new Set();
    const xm0=cx-A-T/2,xm1=cx+A+T/2,zm0=cz-B-T/2,zm1=cz+B+T/2;
    const post=(x,z)=>{
      const key=x.toFixed(3)+","+z.toFixed(3);if(seen.has(key))return;seen.add(key);
      parts.push(box(x,(H+.05)/2,z,P,H+.15,P,stone));
      if(!lite)parts.push(box(x,H+.11,z,P+.06,.04,P+.06,masonryTone));
    };
    // A straight run between posts at u0 and u1, along x at z = at, or along z at x = at.
    const run=(alongX,at,u0,u1)=>{
      const n=Math.max(1,Math.round(Math.abs(u1-u0)/6));
      for(let i=0;i<n;i++){
        const u=u0+(u1-u0)*i/n,v=u0+(u1-u0)*(i+1)/n,m=(u+v)/2,len=Math.abs(v-u);
        parts.push(alongX?box(m,(H-.1)/2,at,len,H+.1,T,shadow):box(at,(H-.1)/2,m,T,H+.1,len,shadow));
        if(!lite)parts.push(alongX?box(m,H+.04,at,len,.08,T+.1,stone):box(at,H+.04,m,T+.1,.08,len,stone));
      }
      for(let i=0;i<=n;i++){const u=u0+(u1-u0)*i/n;post(alongX?u:at,alongX?at:u);}
    };
    run(true,zm0,xm0,xm1);run(false,xm0,zm0,zm1);run(false,xm1,zm0,zm1);
    run(true,zm1,xm0,ox-open-P/2);run(true,zm1,ox+open+P/2,xm1);
    return M.merge(...parts);
  };
  const build=(r,glasswork,entry,lite)=>{
    const root=S.createNode(),shell=add(root,null,r.x,r.y,r.z),a=r.w/2,b=r.d/2;
    const pack=g=>BL.pokerMarble.staticMesh(g);
    add(shell,pack(rock(r,lite)));add(shell,pack(rootWood(r,lite)));
    for(const g of garden(r,lite)) add(shell,pack(g));
    const ground=add(shell,pack(islandTop(r,lite))),wall=add(shell,pack(edgeWall(r,lite)));
    const parts=[],eave=r.h-ROOF.eaveDrop,ridge=eave+ROOF.rise;
    // The doorway's two-centred arch: its half width at height y, and its crown.
    const door=BL.pokerLoungeDoor,crownTop=door.crown(0),arc=Array.from({length:door.course+1},(_,i)=>door.point(1,i));
    const archHalf=y=>{
      if(y<=door.spring)return door.half;
      for(let i=1;i<arc.length;i++)if(arc[i][1]>=y)return arc[i-1][0]+(arc[i][0]-arc[i-1][0])*(y-arc[i-1][1])/(arc[i][1]-arc[i-1][1]);
      return 0;
    };
    const widthInside=r.w-.24,depthInside=r.d-.24;
    const vaultSurface=()=>glasswork.vault.imageSurface;
    const beam=(p,q,w,color)=>parts.push(M.beam(...p,...q,w,color));
    const masonry=["#e4dbc9","#dfd6c5","#eae1cd","#d9d0c0"];
    // One instanced bay. Its local +Z faces out; jambs sit in front of the glazing plane.
    const bayParts=[],width=C.bayWidth(r);
    const arch=(cx,base,spring,top,rad,depth,girth,color)=>{
      for(const s of [-1,1]){
        let x=cx+s*rad,y=spring;
        bayParts.push(M.beam(x,base,depth,x,y,depth,girth,color));
        for(let j=1;j<=10;j++){
          const t=j/10,xx=cx+s*rad*(1-t*t),yy=spring+(top-spring)*(1.66*t-.66*t*t);
          bayParts.push(M.beam(x,y,depth,xx,yy,depth,girth,color));x=xx;y=yy;
        }
      }
    };
    const rad=width/2-.92;
    const low=BL.pokerLoungeStone.sill,spring=low+5.5,top=low+8.68;
    for(const cx of [-rad/2,rad/2])arch(cx,low,spring,top,rad/2,.28,.18,stone);
    arch(0,low-.3,spring,low+12,rad+.26,.55,.42,stone);
    arch(0,low-.3,spring,low+12.3,rad+.56,.33,.20,shadow);
    // The bands keep behind the nave's wall finish (0.15 inside the wall line), where both now draw together.
    for(const y of [.48,1,low-.35,low-.1,eave-.45,eave])bayParts.push(box(0,y,.25,width,.18,.72,stone));
    const bay=pack(M.merge(...bayParts));
    const pierParts=[];
    for(const [level,height,w,d] of PIER.tiers){
      const z=PIER.out(d);
      pierParts.push(box(0,level,z,w,height,d,shadow),box(0,level+height/2,z,w+PIER.cap,.23,d+PIER.cap,stone));
    }
    pierParts.push(M.moved(M.lathe({profile:[[.67,0],[.76,.16],[.5,.45],[.44,1],[.52,1.14],[.07,3.05],[0,3.32]],segments:8,color:stone}),0,18.9,.47));
    const pier=pack(M.merge(...pierParts));
    for(const s of [-1,1]){
      for(let j=0;j<C.bayCount;j++){
        const z=C.bayCenter(r,j);
        add(shell,bay,s*a,0,z).rotation.y=s*Math.PI/2;
        const source=glasswork.windows[s<0?j:2*C.bayCount-1-j];
        const glass=add(shell,source.geometry,s*(a+.12),0,source.position.z);glass.rotation.y=source.rotation.y;
        // Canvas 2D sorts by face centres: the glass hangs 0.02 off the courses, so it sorts in front of them.
        if(lite)glass.depthBias=-GLASS_BIAS;
      }
      for(let j=0;j<=C.bayCount;j++)add(shell,pier,s*a,0,C.pier(r,s,j).z).rotation.y=s*Math.PI/2;
      // Broad courses carry the shadows between the eight deep reveals. They stand behind the nave's wall finish and its
      // end glass (0.15 inside the wall lines) and in front of nothing the windows and murals hang on outside.
      for(let j=0;j<12;j++)parts.push(box(s*(a-.01),eave*(j+.5)/12,0,.22,eave/12-.024,r.d+.1,masonry[j%4]));
      for(let j=0;j<12;j++){
        const y0=eave*j/12+.012,y1=eave*(j+1)/12-.012,color=masonry[(j+2)%4];
        const course=(ya,yb,open)=>{
          if(open<=0){parts.push(box(0,(ya+yb)/2,s*(b-.035),r.w,yb-ya,.17,color));return;}
          for(const side of [-1,1])parts.push(box(side*(a+open)/2,(ya+yb)/2,s*(b-.035),a-open,yb-ya,.17,color));
        };
        if(s<0 || y0>=crownTop){course(y0,y1,0);continue;}
        // The front's courses leave the doorway open: square to the spring, then in steps up the arch, each as wide as
        // the arch at its foot, the surround covering what a step cuts past the arch.
        let y=y0;
        if(y<door.spring){const top=Math.min(y1,door.spring);course(y,top,door.half);y=top;}
        while(y<y1 && y<crownTop){const top=Math.min(y1,y+.25,crownTop);course(y,top,archHalf(y));y=top;}
        if(y<y1)course(y,y1,0);
      }
      // Each gable takes a triangular piece from its own end of the vault painting.
      const gable=M.geometry(),hem=-s*depthInside/2;
      M.pushVert(gable,-widthInside/2,hem,0);
      M.pushVert(gable,widthInside/2,hem,0);
      // A narrow fourth corner under the ridge cap keeps a drawable image quad in Canvas 2D.
      M.pushVert(gable,.015,hem+s*(ridge-eave),0);
      M.pushVert(gable,-.015,hem+s*(ridge-eave),0);
      M.face(gable,s>0?[0,1,2,3]:[1,0,3,2],[255,255,255],{emissive:.72});
      gable.castShadow=false;
      Object.defineProperty(gable,"imageSurface",{get:vaultSurface});
      const pane=add(shell,gable,0,eave-s*hem,s*(b+.065));
      pane.rotation.x=s>0?0:Math.PI;
      pane.scale.x=r.w/widthInside;
      const end=s>0?glasswork.entrance:glasswork.hearth;
      const mural=add(shell,end.geometry,0,0,s*(b+.065));
      mural.rotation.y=end.rotation.y;
      if(lite)mural.depthBias=-GLASS_BIAS;
      if(s<0){
        // The rose belongs to the hearth end alone. Its marble chimney stands
        // in front of the handoff at the same width and height as seen inside.
        const chimney=add(shell,BL.pokerHearth.surround(BL.pokerHearth.crownY,lite),0,0,-b-.1);
        chimney.scale.x=chimney.scale.y=chimney.scale.z=2;chimney.rotation.y=Math.PI;
        // The rose shows through the fog bank's haze, and keeps doing so while the bank's veil is up (`fogKeep`). Its
        // geometry is the nave's own window, so the rose inside pierces the chapel's haze too.
        const roseGeometry=C.roseGlass();roseGeometry.fogPierce=1;roseGeometry.fogKeep=true;
        const rose=add(shell,roseGeometry,0,20.66,-b-2.02);
        rose.rotation.y=Math.PI;rose.scale.x=rose.scale.y=2;
      }else{
        const doorway=add(shell,null,0,0,2*b+.45);doorway.rotation.y=Math.PI;
        add(doorway,BL.pokerLoungeDoor.surround(),0,0,b);
        for(const leaf of entry.leaves)add(doorway,leaf.geometry).position=leaf.position;
      }
      for(const dir of [-1,1]){
        beam([dir*(a+ROOF.hangX),eave,s*(b+ROOF.hangZ)],[0,ridge+.14,s*(b+ROOF.hangZ)],.28,stone);
      }
      for(let j=0;j<=C.bayCount;j++){
        const z=(b+ROOF.hangZ)*(2*j/C.bayCount-1);
        beam([0,ridge+.06,z],[s*(a+ROOF.hangX),eave-.16,z],.13,copper);
      }
    }
    // Local X/Y match the interior vault plan (world X/-Z). Stretch the outer
    // rim to the eaves so the entire painting crosses the ridge exactly once.
    const roof=M.panel({w:widthInside,h:depthInside,tilesX:8,tilesY:8,color:"#ffffff",emissive:.72});
    for(let i=0;i<roof.verts.length;i+=3){
      roof.verts[i+2]=ridge+(eave-.22-ridge)*Math.abs(roof.verts[i])/(widthInside/2);
    }
    roof.castShadow=false;
    Object.defineProperty(roof,"imageSurface",{get:vaultSurface});
    const roofNode=add(shell,roof);roofNode.rotation.x=-Math.PI/2;
    roofNode.scale.x=(r.w+1.1)/widthInside;roofNode.scale.y=(r.d+1.04)/depthInside;
    beam([0,ridge+.23,-b-.57],[0,ridge+.23,b+.57],.49,copper);
    add(shell,pack(M.merge(...parts)));
    return {root,ground,wall};
  };
  // What stands solid round the chapel for a camera on its island, in the world (`r` the chapel's room): `nave`, its
  // walls up to the eave and the roof falling from the ridge over its middle (x = cx) to the eave at the wall line (the
  // eaves' overhang, 27 m up, left out);
  // `boxes`, six numbers a box (x0, y0, z0, x1, y1, z1): each buttress pier's tiers and finial, the island under its top
  // (y 0) and the edge wall round it, open across the bridge's landing. Made once a page.
  let solidCache=null;
  const solids=r=>{
    if(solidCache)return solidCache;
    const I=BL.pokerCrossing.ISLAND,X=BL.pokerCrossing,a=r.w/2,b=r.d/2,eave=r.y+r.h-ROOF.eaveDrop,list=[];
    const push=(x0,y0,z0,x1,y1,z1)=>list.push(Math.min(x0,x1),y0,Math.min(z0,z1),Math.max(x0,x1),y1,Math.max(z0,z1));
    for(const s of [-1,1])for(let j=0;j<=C.bayCount;j++){
      const wx=r.x+s*a,z=r.z+C.pier(r,s,j).z;
      for(const [level,height,w,d] of PIER.tiers){
        const half=(w+PIER.cap)/2,out=PIER.out(d)+(d+PIER.cap)/2;
        push(wx,r.y+level-height/2,z-half,wx+s*out,r.y+level+height/2+.115,z+half);
      }
      push(wx,r.y+18.9,z-.76,wx+s*1.23,r.y+22.22,z+.76);
    }
    push(I.x0,r.y-30,I.z0,I.x1,r.y,I.z1);
    const t=WALL.T,top=r.y+WALL.top,open=X.HALF+WALL.P/2;
    push(I.x0-t,r.y,I.z0-t,I.x0,top,I.z1+t);push(I.x1,r.y,I.z0-t,I.x1+t,top,I.z1+t);push(I.x0-t,r.y,I.z0-t,I.x1+t,top,I.z0);
    push(I.x0-t,r.y,I.z1,X.X-open,top,I.z1+t);push(X.X+open,r.y,I.z1,I.x1+t,top,I.z1+t);
    solidCache=Object.freeze({nave:Object.freeze({x0:r.x-a,x1:r.x+a,z0:r.z-b,z1:r.z+b,y0:r.y-30,
      eave,ridge:eave+ROOF.rise,cx:r.x}),boxes:Float64Array.from(list)});
    return solidCache;
  };
  BL.pokerLoungeExterior=Object.freeze({build,solids,ROOF,WALL,PIER});
})();
