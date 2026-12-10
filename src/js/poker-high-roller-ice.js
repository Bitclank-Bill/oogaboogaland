// Faceted ice balusters and mitred rails for the roof of the Genesis Treasury.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,rgb=BL.math.hexToRgb;
  const clear=rgb("#b6dce5"),blue=rgb("#6ba6be"),deep=rgb("#3e7893"),frost=rgb("#d2e7e8");
  const finish=(g,lite,opacity)=>{
    BL.pokerIce.material(g,lite);
    g.glassOpacity=opacity;g.glassGrazing=.28;g.castShadow=false;
    return BL.pokerMarble.staticMesh(g);
  };
  const mount=(deck,geometry,x=0,z=0,yaw=0)=>{
    const n=BL.scene.createNode({geometry,position:{x,y:0,z},rotation:{x:0,y:yaw,z:0}});
    BL.scene.addChild(deck,n);
  };
  // The lateral axis bisects a turn. Its length places every course on the
  // same mitre, from the foot on the deck to the crown above it.
  const sections=path=>{
    const dirs=path.slice(1).map(([x,z],i)=>{
      const dx=x-path[i][0],dz=z-path[i][1],len=Math.hypot(dx,dz);
      return [dx/len,dz/len,len];
    });
    const turns=path.map(([x,z],i)=>{
      const [ax,az]=dirs[Math.max(0,i-1)],[bx,bz]=dirs[Math.min(i,dirs.length-1)];
      const k=1+ax*bx+az*bz;
      return [x,z,-(az+bz)/k,(ax+bx)/k];
    });
    return {turns,dirs};
  };
  const loft=(g,stations,section)=>{
    let prev;
    for(let i=0;i<stations.length;i++){
      const [x,z,nx,nz]=stations[i];
      const row=section.map(([d,y])=>M.pushVert(g,x+d*nx,y,z+d*nz));
      if(prev)for(let k=0;k<row.length;k++){
        const j=(k+1)%row.length;
        M.face(g,[prev[k],row[k],row[j],prev[j]],section[k][2],{emissive:section[k][3]});
      }
      if(i===0)M.face(g,row,blue,{emissive:.30});
      if(i===stations.length-1)M.face(g,row.slice().reverse(),blue,{emissive:.30});
      prev=row;
    }
  };
  // A square-cut baluster: broad diagonal planes catch warm table light,
  // and the deep neck under its capital leaves an open view between piers.
  const shaft=(rings,lite)=>{
    const g=M.geometry(),plan=[[1,.53],[.53,1],[-.53,1],[-1,.53],[-1,-.53],[-.53,-1],[.53,-1],[1,-.53]];
    let prev;
    for(const [y,w,d,tone] of rings){
      const row=plan.map(([x,z])=>M.pushVert(g,x*w,y,z*d));
      if(prev)for(let k=0;k<row.length;k++){
        const j=(k+1)%row.length;
        M.face(g,[prev[k],row[k],row[j],prev[j]],k%2?tone:clear,{emissive:k%2?.34:.38});
      }
      else M.face(g,row,deep,{emissive:.22});
      prev=row;
    }
    M.face(g,prev.slice().reverse(),clear,{emissive:.35});
    return finish(g,lite,.83);
  };
  const build=(deck,path,lite)=>{
    const {turns,dirs}=sections(path),g=M.geometry();
    const foot=[[-.21,.005,deep,.22],[.21,.005,deep,.22],[.222,.047,blue,.29],
      [.222,.12,blue,.32],[.183,.16,clear,.39],[-.183,.16,clear,.39],[-.222,.12,blue,.32],[-.222,.047,blue,.28]];
    const crown=[[-.153,.94,deep,.24],[.153,.94,deep,.24],[.182,.965,blue,.29],[.182,.995,blue,.32],
      [.221,1.017,blue,.36],[.226,1.071,clear,.39],[.178,1.115,frost,.45],
      [-.178,1.115,clear,.42],[-.226,1.071,blue,.36],[-.221,1.017,blue,.33],[-.182,.995,blue,.3],[-.182,.965,deep,.26]];
    loft(g,turns,foot);loft(g,turns,crown);
    mount(deck,finish(g,lite,.86));
    const spindle=shaft([[.145,.132,.128,deep],[.194,.132,.128,clear],[.223,.10,.096,blue],
      [.277,.084,.081,blue],[.347,.133,.121,clear],[.43,.127,.111,blue],
      [.665,.068,.064,blue],[.773,.054,.055,deep],[.842,.075,.071,clear],
      [.893,.113,.106,blue],[.952,.113,.106,clear]],lite);
    const pier=shaft([[.135,.19,.18,blue],[.218,.19,.18,blue],[.255,.153,.144,clear],
      [.842,.141,.135,blue],[.884,.179,.167,clear],[.955,.179,.167,blue]],lite);
    for(const [x,z] of path)mount(deck,pier,x,z);
    for(let i=0;i<dirs.length;i++){
      const [dx,dz,len]=dirs[i],[x,z]=path[i],count=Math.max(1,Math.round(len/.66)),yaw=Math.atan2(-dz,dx);
      for(let j=1;j<count;j++){
        const d=len*j/count;
        mount(deck,spindle,x+dx*d,z+dz*d,yaw);
      }
    }
  };
  BL.highRollerIce=Object.freeze({build});
})();
