// Den-local interpretation of the existing mempool and block feeds. The survey
// rehearsal has its own clock and never publishes an event to the island.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,pi=Math.PI;
  const school=lite=>{
    const rand=BL.math.mulberry32(210000),g=M.geometry();
    for(let j=0;j<(lite?16:80);j++){
      const x=rand()*7-3.5,y=rand()*2.8-1.4,z=rand()*2-1,r=.054+rand()*.11;
      const a=M.pushVert(g,x-r,y,z),b=M.pushVert(g,x+r,y,z),c=M.pushVert(g,x,y+.46*r,z),d=M.pushVert(g,x,y-.46*r,z);
      M.face(g,[a,c,b,d],j%3?[253,184,60]:[255,244,154],{emissive:1});
      M.face(g,[a,b,M.pushVert(g,x,y,z+r*.6)],[255,222,142],{emissive:1});
    }
    g.fogPierce=1;g.castShadow=false;return BL.pokerMarble.staticMesh(g);
  };
  const buildSteps=function* (add,root,lite,slice){
    const models=yield* BL.pokerOceanModels.buildSteps(add,lite,slice);
    const life=yield* BL.pokerOceanLife.buildSteps(add,root,lite,slice);
    const group=school(lite),schools=[];
    for(let j=0;j<25;j++)schools.push(add(group));
    const rand=BL.math.mulberry32(1903),ripples=[];
    for(let i=0;i<76;i++){
      const r=rand()*.64+.24;
      ripples.push(M.moved(M.torus(r,.026,"#80fdff",.99,11,3),rand()*12-6,0,rand()*7-3.5));
    }
    const caustic=M.merge(...ripples);
    caustic.glassOpacity=.083;caustic.glassGrazing=0;caustic.castShadow=false;
    const pools=[];
    if(!lite)for(const y of [-14.4,-27.6])for(const s of [-1,1])for(let j=0;j<4;j++){
      const n=add(caustic,-6+s*20,y+.061,j*16-19,.17,.89,1.84);
      pools.push(n);
    }
    const current={age:Infinity,height:0,rehearsal:false,fresh:false,inflow:0,visitor:false,scatter:0,
      ping:0,cues:0,dim:1,life,models,schools,pools};
    const dive=BL.pokerOceanDive.create(models,current);
    let when=-Infinity,latest=-1,sample=-Infinity,guest=-Infinity,preview=-Infinity,approach=0,rate=0,distance=0,seen="";
    const stats=(e,now)=>{
      if(!Number.isFinite(e.inflow) || e.inflow<0)return;
      current.inflow=e.inflow;sample=now;
      if(e.recent)for(const tx of e.recent){
        if(tx && tx.value>=1e10 && tx.txid && tx.txid!==seen){
          guest=now;seen=tx.txid;break;
        }
      }
    };
    const block=(height,now)=>{
      if(!Number.isSafeInteger(height) || height<=latest || height<1)return;
      latest=height;current.height=height;current.rehearsal=false;when=now;
    };
    const replay=(height,now)=>{
      if(!current.rehearsal && now-when<25)return;
      current.height=height;current.age=0;current.rehearsal=true;when=now;
    };
    const summon=now=>{preview=now;};
    const update=(dt,now,calm)=>{
      const age=current.age=Math.max(0,now-when),t=calm?0:now%86400;
      current.fresh=now-sample<90;
      current.visitor=now-guest<36;
      const tide=now-preview<85?now-preview+58:now%900;
      approach+=((current.visitor?1:0)-approach)*Math.min(1,dt*.46);
      life.update(t,dive.region>0?200:calm?(tide<141?60:200):tide,calm,calm?0:approach);
      models.update(t,age,dive.update(dt,calm),calm,dive.mask);
      current.scatter=!calm && age>3 && age<12?Math.sin(pi*.5*Math.min(1,(age-3)/1.5,(12-age)/6)):0;
      current.dim=1-.53*current.scatter;
      const storm=calm?0:Math.max(0,Math.cos(t*.103))**36;
      for(let i=0;i<pools.length;i++){
        const p=pools[i],k=t*.28+i;
        p.scale.x=.85+.11*Math.sin(k);p.rotation.y=.18*Math.sin(k*.6);
        p.glow=.55+.37*Math.cos(k)+storm*.82;
      }
      const demand=current.fresh?Math.min(1,current.inflow/3000):.23;
      rate+=(demand-rate)*Math.min(1,dt*.64);
      if(!calm)distance+=dt*(1.1+4*rate);
      const burst=age>=15 && age<20,fold=burst && !calm?Math.sin((age-15)*pi/5):0;
      for(let i=0;i<schools.length;i++){
        const n=schools[i],p=n.position;
        n.visible=burst || i<4+Math.round(rate*15);
        if(!n.visible)continue;
        const a=i*2.4+t*.21,arc=i*.48+age*.43;
        p.x=-6+((calm?0:distance)+i*27)%69-34.5;
        p.y=-6-(i*7%24)+Math.sin(a);p.z=54+4*Math.sin(2*a);
        if(fold){
          p.x+=(Math.cos(arc)*11-6-p.x)*fold;
          p.y+=(-16+7*Math.sin(arc)-p.y)*fold;
        }
        n.glow=burst?1.7:.79+.16*Math.cos(a);
      }
    };
    return Object.assign(current,{stats,block,replay,summon,update,dive,near:dive.near,use:dive.use,view:dive.view,
      close:dive.close,dispose:dive.dispose});
  };
  BL.pokerOcean=Object.freeze({buildSteps});
})();
