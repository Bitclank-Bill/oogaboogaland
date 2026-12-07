// Cabinet at the Whitepaper Bar and the joinery and cipher table behind it.
(() => {
  "use strict";
  const BL = window.BL, M = BL.models, S = BL.scene;
  const brass = "#bd894d", copper = "#dd975c";
  const ink = "#28201f";
  const box = (x,y,z,w,h,d,color,emissive=0) => M.box({w,h,d,color,emissive,offset:{x,y,z}});
  const mark = (x,y,z,h) => M.moved(BL.factoryModels.smoothBitcoin(h,.024,copper,.55),x,y,z);
  const wallTiles=M.scopedMap();
  const wallTile=(left,bottom,right,top)=>{
    const key=[left,bottom,right,top].join(":");
    if(wallTiles.has(key))return wallTiles.get(key);
    const g=M.geometry();
    const corners=[[left,bottom],[right,bottom],[right,top],[left,top]];
    M.face(g,corners.map(([x,y])=>M.pushVert(g,x,y,0)),[255,255,253],{emissive:.38});
    g.castShadow=false;
    if(typeof CanvasRenderingContext2D!=="undefined")g.imageSurface=BL.pokerDamaskMap.marble();
    else g.faces[0].color=BL.math.hexToRgb("#fafaf7");
    wallTiles.set(key,g);return g;
  };
  const interior = (lite,w,d) => {
    const parts=[], a=w/2, wallZ=-d/2;
    for(const side of [-1,1]){
      for(const y of [.15,1.34])parts.push(box(side*(a-.19),y,0,.14,.075,d-.24,"#f3f2ed",.25));

    }
    // Staggered firebricks, a coal bed and a low grate inset into the marble surround.
    const bricks=["#54413a","#655146","#59453d","#5f4b40"];
    for(let row=0;row<12;row++)for(let i=0;i<(row%2?8:7);i++){
      const left=Math.max(-1.66,-1.66+(i-(row%2)*.5)*.475);
      const right=Math.min(1.66,-1.66+(i+1-(row%2)*.5)*.475);
      parts.push(box((left+right)/2,.43+row*.217,wallZ+.76,right-left-.014,.205,.065,bricks[(i+row*3)%4],.22));
    }
    parts.push(box(0,1.48,wallZ+.67,3.42,2.64,.09,"#443731",.12));
    parts.push(box(0,.35,wallZ+1,3.15,.14,.85,ink));
    for(let i=-4;i<=4;i++)parts.push(M.beam(i*.32,.37,wallZ+1.40,i*.32,.61,wallZ+.81,.042,brass));
    return M.merge(...parts);
  };
  const passCard = () => M.merge(box(0,0,0,.44,.29,.045,copper,.44),box(0,0,.025,.38,.232,.01,"#624232",.38),
    mark(0,0,.053,.17),...[-1,1].map(s=>box(s*.165,0,.039,.018,.16,.01,brass,.5)));
  const add = (parent,geometry,x=0,y=0,z=0) => {
    const n=S.createNode({geometry,position:{x,y,z}});S.addChild(parent,n);return n;
  };
  const bindings=["#633e30","#285048","#693e42","#9a7953","#373136"];
  const marble=BL.pokerMarble.mineralAtlas(()=>BL.pokerHearthMap,512,true);
  // The Whitepaper bookcase: closed furniture on the bar end, its case standing in its arch for good. `solid` is the
  // walk box round its arch and columns, from the glass behind it to its columns' front.
  const shelf = (lite, x, z) => {
    const arch=BL.pokerLoungeDoor,half=arch.half,w=2*half;
    const shell=[],books=[],stone="#eee7d8",shadow="#918677";
    const finish=g=>{
      if(typeof Image!=="undefined")marble(g,[-half,0,-.3],[half,arch.crown(0),.3]);
      return g;
    };
    const root=S.createNode(),frame=add(root,finish(M.turnedY(arch.surround(),Math.PI)),x,0,z);
    const lip=.055,count=lite?12:18,step=(w-.24)/count,column=Math.floor(count*.6);
    const bookX=-half+.12+(column+.5)*step;
    for(const s of [-1,1]){
      for(let i=0;i<arch.course;i++){
        const a=arch.point(s,i),b=arch.point(s,i+1);
        shell.push(arch.prism([[a[0],.02],[b[0],.02],b,a],-.19,.16,"#aaa398"));
        shell.push(M.beam(a[0],a[1],.08,b[0],b[1],.08,.095,stone));
      }
      shell.push(box(s*(half-lip),arch.spring/2,.03,.10,arch.spring,.34,stone));
    }
    const spanAt=y=>{
      for(let i=1;i<=arch.course;i++){
        const a=arch.point(1,i-1),b=arch.point(1,i);
        if(y<=b[1])return a[0]+(b[0]-a[0])*Math.max(0,(y-a[1])/(b[1]-a[1]));
      }
      return 0;
    };
    for(let row=0;row<9;row++){
      const y=.20+row*.67,span=spanAt(y+.07)-.055;
      shell.push(M.bevelBox({w:2*span,h:.10,d:.41,bevel:.017,color:stone,offset:{x:0,y,z:.02}}),
        box(0,y-.053,.16,2*span-.05,.028,.065,shadow));
      books.push(box(0,y+.009,.230,2*span-.055,.014,.012,brass,.16));
      for(let j=0;j<count;j++){
        const bx=-half+.12+(j+.5)*step,bh=.31+(j*3+row*2)%6*.048,bw=step*(.72+(j%3)*.065);
        if(Math.abs(bx)+bw/2>spanAt(y+bh+.06)-.08 || row===2 && j===column)continue;
        books.push(box(bx,y+.05+bh/2,.057,bw,bh,.28,bindings[(j+2*row)%5]));
        for(const band of [.10,bh+.006])books.push(box(bx,y+band,.201,bw*.84,.016,.013,brass,.12));
      }
      for(const s of [-1,1])shell.push(M.beam(s*(span-.09),y-.15,-.016,s*(span-.09),y-.045,.16,.065,stone));
    }
    add(frame,finish(M.merge(...shell)),0,0,.07);
    add(frame,M.merge(...books),0,0,.07);
    // The gilt book is dressed like its neighbours, a shade more orange with a faint ₿, so only a careful eye picks it out.
    add(frame,M.merge(box(0,0,0,step*.94,.49,.34,"#7b4527"),
      ...[-.145,.251].map(y=>box(0,y,.174,step*.79,.016,.013,brass,.12)),
      M.moved(BL.factoryModels.smoothBitcoin(.11,.024,"#9a6238",.05),0,0,.186)),
      bookX,.20+2*.67+.05+.245,.19);
    const solid=Object.freeze({x,z:z+.075,hx:half+.7,hz:.445});
    return {root,solid};
  };
  BL.pokerSpeakeasy=Object.freeze({interior,wallTile,passCard,shelf});
})();
