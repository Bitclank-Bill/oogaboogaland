// Carved ice balustrades and corner posts on the Treasury rim.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,pi=Math.PI,tau=pi*2;
  const palette=(...hex)=>hex.map(BL.math.hexToRgb);
  const glacier=palette("#74adc7","#bbdfec","#d9f1ee","#9bc9da","#6495b5","#92bacc");
  const jade=palette("#609da8","#b2deda","#edf4dd","#9acbc4","#478e99","#82b9bd");
  const frost=palette("#c4e0e7","#e5f4ef","#ffffff","#dbe7e9","#a0c6d2","#cee5ed");
  // A station gives position, half-width in the drawing plane, and depth. Interpolating
  // the five values together makes a bevel follow the full twist and taper of a cut.
  const curve=(stations,t)=>{
    const u=t*(stations.length-1),i=Math.min(stations.length-2,Math.floor(u)),f=u-i;
    const a=stations[Math.max(i-1,0)],b=stations[i],c=stations[i+1],d=stations[Math.min(i+2,stations.length-1)];
    return b.map((v,k)=>v+.5*f*(c[k]-a[k]+f*(2*a[k]-5*v+4*c[k]-d[k]+f*(3*(v-c[k])+d[k]-a[k]))));
  };
  const cutIce=(g,lite)=>{
    BL.pokerIce.material(g,lite);
    if(!lite){g.glassOpacity=.89;g.glassGrazing=.17;}
    return BL.pokerMarble.staticMesh(g);
  };
  const railing=lite=>{
    const ice=M.geometry(),polish=M.geometry(),n=lite?8:12;
    const sweep=(geo,at,n,tones,emissive)=>{
      let prev;
      for(let i=0;i<=n;i++){
        const t=i/n,[x,y,z,w,d]=at(t),a=at(Math.max(0,t-.001)),b=at(Math.min(1,t+.001));
        const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1,row=[];
        for(let k=0;k<6;k++){
          const ang=(k+.5)*tau/6,v=Math.max(.003,w)*Math.cos(ang);
          row.push(M.pushVert(geo,x+v*dy/len,y-v*dx/len,z+Math.max(.003,d)*Math.sin(ang)));
        }
        if(prev)for(let k=0;k<6;k++){
          const j=(k+1)%6;
          M.face(geo,[prev[k],row[k],row[j],prev[j]],tones[k],{emissive});
        }
        if(!i)M.face(geo,row,tones[4],{emissive});
        if(i===n)M.face(geo,row.slice().reverse(),tones[1],{emissive});
        prev=row;
      }
    };
    const line=(points,tones=glacier,geo=ice)=>sweep(geo,t=>curve(points,t),
      (points.length-1)*(lite?2:4),tones,geo===polish?.44:.30);
    // Seven convex leaves open from one shoe. Each frosted arris follows the cut
    // on both faces, so it catches light from either side of the parapet.
    const leaf=(side,reach,height,width,tones)=>{
      const path=t=>{
        const belly=Math.sin(pi*t)**.8;
        return [side*reach*(.11+.89*t**1.3),.16+(height-.16)*t+.072*belly,0,
          .012+width*belly,.024+.065*belly];
      };
      const steps=lite?5:9;
      sweep(ice,path,steps,tones,.32);
      for(const face of [-1,1])sweep(polish,t=>{
        const [x,y,,w,d]=path(t);
        return [x,y,face*d,.006+.14*w,.012];
      },steps,frost,.38);
    };
    leaf(0,0,.91,.139,jade);
    for(const side of [-1,1]){
      leaf(side,.36,.872,.103,glacier);
      leaf(side,.77,.836,.121,jade);
      leaf(side,1.28,1.038,.125,glacier);
      // The scalloped brow ties the free leaves into a single carved fan.
      line([[0,.91,0,.036,.057],[side*.34,.874,0,.038,.052],[side*.74,.835,0,.034,.05],
        [side*.99,.871,0,.028,.043],[side*1.28,1.032,0,.037,.057]],frost,polish);
    }
    const turned=(profile,color,emissive)=>M.lathe({segments:n,profile,color,emissive});
    const shoe=turned([[.18,.015],[.20,.075],[.18,.12],[.125,.16],[.13,.22],[.094,.28]],"#8bb8c8",.28);
    const railBand=(y,h,d,color,bevel,emissive)=>M.bevelBox({w:2.8,h,d,color,bevel,emissive,offset:{y}});
    const cap=railBand(1.048,.145,.247,"#a4c8d6",.035,.30);
    const sill=railBand(.106,.11,.19,"#83abbb",.03,.24);
    const crest=railBand(1.124,.058,.202,"#c4dce3",.022,.35);
    const lip=railBand(.984,.030,.22,"#94bdc7",.009,.23);
    const foot=railBand(.156,.025,.158,"#bed8dc",.008,.26);
    const shoeCut=turned([[.165,.115],[.169,.134],[.129,.155]],"#cbdfe1",.31);
    // A short step-cut pendant hangs below the fascia at the crown of each fan.
    const pendant=turned([[0,.856],[.083,.904],[.147,.982],[.132,1.02]],"#a9cbd7",.34);
    const ribs=M.merge(polish,crest,lip,foot,shoeCut,pendant);
    ribs.chrome=.21;
    const post=turned([[.24,.012],[.255,.075],[.195,.145],[.184,.205],[.13,.30],[.109,.69],
      [.16,.89],[.225,.99],[.225,1.135],[.18,1.17],[0,1.17]],"#a8c9d6",.26);
    // Low brilliant-cut caps mark the corners and the return onto the lift.
    const jewel=turned([[.16,1.148],[.19,1.20],[.14,1.287],[.073,1.317],[0,1.317]],
      t=>t<.35?"#79afc3":"#d4e8e8",.39);
    const collar=turned([[.212,.975],[.236,1.003],[.228,1.028]],"#d0e4e7",.33);
    return {bay:cutIce(M.merge(ice,shoe,cap,sill),lite),ribs:BL.pokerMarble.staticMesh(ribs),
      end:cutIce(post,lite),crown:BL.pokerMarble.staticMesh(M.merge(jewel,collar))};
  };
  BL.highRollerIce=Object.freeze({railing});
})();
