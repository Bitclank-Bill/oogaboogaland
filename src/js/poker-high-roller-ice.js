// The Treasury balustrade: reeded cast ice under a continuous polished edge.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,pack=BL.pokerMarble.staticMesh,rgb=BL.math.hexToRgb;
  const ice=(g,lite,opacity,grazing)=>{
    BL.pokerIce.material(g,lite);
    g.glassOpacity=opacity;g.glassGrazing=grazing;g.castShadow=false;
    return pack(g);
  };
  // Flutes are cut into the two faces of one panel. They deepen toward the
  // foot and die into the plane below the handrail, leaving the sightline clear.
  const panel=lite=>{
    const g=M.geometry(),face=rgb("#aec7cc"),edge=rgb("#93b5bd");
    const flutes=lite?12:20,samples=lite?4:6,cols=flutes*samples;
    const levels=[[.097,0,.071],[.125,1,.103],[.36,1,.103],[.59,.58,.103],[.77,0,.103],[1.025,0,.103]];
    const fluteTones=[rgb("#88aab2"),face,rgb("#cee0db")];
    const ends=[];
    for(const side of [-1,1]){
      let prev;
      const rows=[];
      for(const [y,depth,half] of levels){
        const row=[];
        for(let i=0;i<=cols;i++){
          const x=(i/cols-.5)*3.6;
          const cut=.032*(1-Math.cos(2*Math.PI*i/samples))*.5;
          row.push(M.pushVert(g,x,y,side*(half-depth*cut)));
          if(prev && i){
            const quad=[prev[i-1],prev[i],row[i],row[i-1]];
            const slope=Math.sin(2*Math.PI*(i-.5)/samples);
            const tone=depth>.5?fluteTones[slope>.4?2:slope<-.4?0:1]:face;
            M.face(g,side<0?quad.reverse():quad,tone,{emissive:.27});
          }
        }
        rows.push(row);prev=row;
      }
      ends.push(rows);
    }
    const [back,front]=ends;
    for(const i of [0,cols])for(let j=1;j<levels.length;j++){
      const q=[back[j-1][i],front[j-1][i],front[j][i],back[j][i]];
      M.face(g,i?q.reverse():q,edge,{emissive:.15});
    }
    for(const j of [0,levels.length-1])for(let i=1;i<=cols;i++){
      const q=[front[j][i-1],front[j][i],back[j][i],back[j][i-1]];
      M.face(g,j?q:q.reverse(),edge,{emissive:.15});
    }
    return ice(g,lite,.49,.54);
  };
  // Carry the same cross section through every turn. Both straight runs end
  // on the bisector, making a true mitre at the deck corners and lift returns.
  const build=(deck,path,lite)=>{
    const trim=M.geometry(),pane=panel(lite),directions=[];
    const cut=rgb("#d8e5e1"),body=rgb("#a6bfc4"),foot=rgb("#647f87");
    const node=(geometry,x=0,z=0,yaw=0)=>{
      const n=BL.scene.createNode({geometry,position:{x,y:0,z},rotation:{x:0,y:yaw,z:0}});
      BL.scene.addChild(deck,n);return n;
    };
    for(let i=1;i<path.length;i++){
      const [x,z]=path[i-1],[xx,zz]=path[i],dx=xx-x,dz=zz-z,length=Math.hypot(dx,dz);
      const nx=dx/length,nz=dz/length;
      directions.push([nx,nz]);
      const count=Math.max(1,Math.round(length/3.6));
      for(let j=0;j<count;j++){
        const start=j*length/count+(i>1 && j===0?.112:.010);
        const end=(j+1)*length/count-(i<path.length-1 && j===count-1?.112:.010);
        const mid=(start+end)/2;
        node(pane,x+nx*mid,z+nz*mid,Math.atan2(-nz,nx)).scale.x=(end-start)/3.6;
      }
    }
    // The first two profile points form the underside; each following edge has its own finish.
    const sweep=(section,emissive)=>{
      let prev;
      for(let i=0;i<path.length;i++){
        const [ax,az]=directions[Math.max(0,i-1)],[bx,bz]=directions[Math.min(i,directions.length-1)];
        const divisor=1+ax*bx+az*bz;
        const row=section.map(([d,y])=>M.pushVert(trim,path[i][0]-(az+bz)*d/divisor,y,path[i][1]+(ax+bx)*d/divisor));
        if(prev)for(let k=0;k<row.length;k++){
          const j=(k+1)%row.length;
          M.face(trim,[prev[k],row[k],row[j],prev[j]],section[k][2],{emissive});
        }
        if(!i)M.face(trim,row,body,{emissive:.18});
        if(i===path.length-1)M.face(trim,row.slice().reverse(),body,{emissive:.18});
        prev=row;
      }
    };
    sweep([[-.079,.002,foot],[.079,.002,foot],[.098,.020,body],[.098,.085,cut],[.077,.11,body],[-.077,.11,cut],[-.098,.085,body],[-.098,.020,foot]],.34);
    sweep([[-.093,1.008,body],[.093,1.008,body],[.138,1.042,body],[.138,1.075,cut],[.094,1.107,cut],[-.094,1.107,cut],[-.138,1.075,body],[-.138,1.042,body]],.52);
    node(ice(trim,lite,.81,.28));
  };
  BL.highRollerIce=Object.freeze({build});
})();
