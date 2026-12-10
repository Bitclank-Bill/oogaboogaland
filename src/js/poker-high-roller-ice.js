// Sculptures and carved balustrades on the Treasury rim. The sculptures face local +z.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,pi=Math.PI,tau=pi*2;
  const palette=(...hex)=>hex.map(BL.math.hexToRgb);
  const glacier=palette("#74adc7","#bbdfec","#d9f1ee","#9bc9da","#6495b5","#92bacc");
  const jade=palette("#609da8","#b2deda","#edf4dd","#9acbc4","#478e99","#82b9bd");
  const violet=palette("#9c9cbf","#dadeef","#ece6ed","#b9b9d7","#838eaf","#a4abc8");
  const obsidian=palette("#1b3039","#34505a","#4d6769","#263e4b","#142a34","#3a535f");
  const frost=palette("#c4e0e7","#e5f4ef","#ffffff","#dbe7e9","#a0c6d2","#cee5ed");
  const brass=palette("#93754c","#d5ba83","#fae5ac","#bda075","#827055","#c9ac79");
  // A station gives position, half-width in the drawing plane, and depth. Interpolating
  // the five values together makes a bevel follow the full twist and taper of a cut.
  const curve=(stations,t)=>{
    const u=t*(stations.length-1),i=Math.min(stations.length-2,Math.floor(u)),f=u-i;
    const a=stations[Math.max(i-1,0)],b=stations[i],c=stations[i+1],d=stations[Math.min(i+2,stations.length-1)];
    return b.map((v,k)=>v+.5*f*(c[k]-a[k]+f*(2*a[k]-5*v+4*c[k]-d[k]+f*(3*(v-c[k])+d[k]-a[k]))));
  };
  const studio=(lite)=>{
    const ice=M.geometry(),polish=M.geometry(),metal=M.geometry(),rounds=[];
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
      (points.length-1)*(lite?2:4),tones,geo===polish?.44:geo===metal?.14:.30);
    const gem=(x,y,z,w,h,d,tones=frost)=>{
      sweep(polish,t=>[x,y+h*(2*t-1),z,w*Math.sin(pi*t),d*Math.sin(pi*t)],lite?4:7,tones,.43);
    };
    const orb=(x,y,z,r,color)=>{
      const profile=Array.from({length:13},(_,i)=>{
        const a=pi*i/12;return [r*Math.sin(a),-r*Math.cos(a)];
      });
      rounds.push(M.moved(M.lathe({segments:lite?12:24,profile,color,emissive:.35}),x,y,z));
    };
    // A feather, leaf or fin has a convex cutting face and a raised, tapering midrib.
    const blade=(p,tones,spine=true)=>{
      line(p,tones);
      if(spine){
        const ridge=p.map(([x,y,z,w,d],i)=>[x,y,z+d*.92,Math.min(w*.12,.034),i===p.length-1?.005:.018]);
        line(ridge,frost,polish);
      }
    };
    return {ice,metal,polish,rounds,orb,sweep,line,gem,blade,lite};
  };
  const phoenix=({line,blade,gem,ice,polish,metal})=>{
    // Primary feathers separate at their tips. Coverts overlap the roots, leaving
    // the swept outline legible from both the lift and the far row of tables.
    for(const s of [-1,1]){
      for(let i=0;i<7;i++){
        const f=i/6;
        blade([[s*(.43+.32*f),2.58+.46*f,-.08,.04,.035],
          [s*(1.04+.62*f),2.76+.86*f,-.04,.21,.13],
          [s*(1.66+.77*f),2.68+1.27*f,.02,.145-.042*f,.11],
          [s*(2.30+.51*f+.18*Math.sin(pi*f)),2.66+2.08*f,-.04+.20*f,.008,.01]],i%2?glacier:violet);
      }
      blade([[s*.08,2.54,.06,.08,.09],[s*.54,2.9,.17,.31,.31],[s*.91,3.37,.22,.31,.28],
        [s*1.33,3.46,.21,.21,.21],[s*2.08,3.86,.23,.01,.01]],glacier);
      for(let i=0;i<4;i++){
        const f=i/3;
        blade([[s*(.42+.58*f),2.90+.43*f,.26,.045,.035],[s*(.82+.69*f),2.94+.51*f,.29,.11,.075],
          [s*(1.24+.83*f),3.04+.69*f,.22,.008,.008]],frost,false);
      }
      blade([[s*.36,.39,.03,.24,.19],[s*(1.18),.96,-.08,.26,.17],
        [s*1.35,1.62,-.17,.17,.11],[s*.42,2.57,.06,.02,.03]],violet);
    }
    for(const s of [-1,0,1])blade([[s*.80,.38,.16,.08,.09],[s*.55+.15,1.06,.20,.19,.14],
      [s*.18-.09,1.73,.18,.16,.15],[0,2.55,.08,.06,.10]],s===0?frost:glacier);
    line([[-.04,1.75,.13,.025,.06],[.02,2.48,.20,.35,.36],[.08,2.91,.25,.30,.29],
      [.14,3.22,.29,.16,.17],[.24,3.46,.31,.24,.22],[.45,3.48,.34,.12,.14]],glacier,ice);
    blade([[.31,3.48,.35,.13,.15],[.53,3.46,.35,.11,.14],[.68,3.36,.36,.012,.018]],brass,false);
    gem(.337,3.525,.514,.078,.057,.037,brass);
    gem(.344,3.533,.548,.041,.041,.018,obsidian);
    for(let i=0;i<4;i++){
      const y=2.28+.14*i,w=.17+i*.018,z=.46+i*.014;
      for(const s of [-1,1])line([[s*w,y+.19,z-.065,.026,.024],[s*w*.72,y+.10,z+.011,.030,.029],
        [.026,y+.04,z+.023,.008,.010]],i%2?glacier:frost,polish);
    }
    for(let k=0;k<3;k++)line([[.19,3.52,.21,.07,.065],[-.03-k*.07,3.67+k*.035,.16,.078,.056],
      [-.16-k*.14,3.88+k*.12,.11,.005,.005]],k===1?brass:frost,k===1?metal:polish);
  };
  const armillary=({line,sweep,gem,orb,ice,polish,metal,lite})=>{
    const cy=2.95,r=1.82;
    // The horizon, ecliptic and meridian pass through one another in three dimensions.
    // The lower half is open between two supports for the working telescope.
    for(const s of [-1,1]){
      line([[s*1.48,.32,0,.31,.31],[s*1.59,.94,-.05,.19,.21],[s*1.43,1.51,-.08,.14,.18],
        [s*1.16,1.62,-.09,.07,.10]],glacier);
      line([[s*1.46,.35,.19,.10,.12],[s*1.79,.85,.13,.13,.13],[s*2.03,1.52,.04,.12,.09],
        [s*1.95,2.20,-.03,.012,.01]],frost,polish);
    }
    const ring=(a,b,c,d,e,f,radius,tones,geo,width,depth)=>{
      const at=t=>{
        const ang=t*tau,u=radius*Math.cos(ang),v=radius*Math.sin(ang);
        return [a*u+b*v,cy+c*u+d*v,e*u+f*v,width,depth];
      };
      sweep(geo,at,lite?40:84,tones,geo===polish?.44:.32);
      return at;
    };
    const rim=ring(1,0,0,1,0,0,r,glacier,ice,.123,.16);
    ring(1,0,0,1,0,0,r+.115,frost,polish,.023,.042);
    ring(.93,-.14,.34,.38,.07,.58,r-.05,brass,metal,.058,.047);
    ring(.30,-.29,.30,.93,.71,-.24,r-.05,jade,ice,.078,.085);
    for(let i=0;i<36;i++){
      const [x,y]=rim(i/36),k=i%3===0?.079:.043;
      line([[x*(1-k),cy+(y-cy)*(1-k),.115,.02,.021],[x*.998,cy+(y-cy)*.998,.145,.017,.021]],brass,metal);
    }
    // A chased sun with a lens at its centre hangs between the polar bearings.
    orb(0,cy,0,.32,"#dcb474");
    ring(1,0,0,1,0,0,.402,brass,metal,.025,.028);
    ring(.75,-.30,.33,.64,.53,-.67,.346,frost,polish,.026,.024);
    for(const s of [-1,1]){
      const dx=.39*s,dy=.921*s;
      line([[dx*.30,cy+dy*.30,0,.032,.032],[dx*r,cy+dy*r,0,.032,.032]],brass,metal);
      gem(dx*r,cy+dy*r,0,.11,.11,.15,brass);
    }
    for(let i=0;i<12;i++){
      const [x,y]=rim(i/12),u=x/r,v=(y-cy)/r;
      line([[x-u*.082,y-v*.082,.173,.025,.018],[x,y,.175,.032,.019],[x+u*.074,y+v*.074,.164,.008,.010]],frost,polish);
    }
    for(const [t,size] of [[.08,.14],[.33,.18],[.62,.13]])gem(Math.cos(t*tau)*r,cy+Math.sin(t*tau)*r,.05,size,size,size,jade);
    gem(0,cy+r+.14,0,.12,.18,.12);
  };
  const nautilus=({line,sweep,orb,ice,polish,metal,lite})=>{
    const end=pi*4.68,cx=-.33,cy=2.67;
    const point=a=>{
      const r=2.24*Math.exp(.175*(a-end)),th=a-end-.66;
      return [cx+r*Math.cos(th),cy+r*Math.sin(th),r,th];
    };
    // A logarithmic shell cut lengthwise. The nacre septa bow toward the aperture.
    sweep(ice,t=>{const [x,y,r]=point(t*end);return [x,y,-.19,.04+r*.17,.11+r*.19];},lite?54:104,jade,.35);
    sweep(polish,t=>{const [x,y,r]=point(t*end);return [x,y,.005+r*.15,.018+r*.033,.033];},lite?49:95,frost,.48);
    for(let i=0;i<29;i++){
      const a=end-i*.38,[x,y,r,ang]=point(a),[xx,yy,rr]=point(a-tau+.36);
      const mx=(x+xx)/2-.19*r*Math.sin(ang),my=(y+yy)/2+.19*r*Math.cos(ang),w=.035+.060*r;
      line([[xx,yy,-.02+rr*.16,w*.48,.07],[mx,my,-.12+r*.12,w,.11+r*.075],[x,y,.012+r*.14,w*.55,.06]],i%4===0?glacier:jade);
    }
    // The open lip folds back over the last chamber and shows its pearly inner edge.
    line([[1.45,1.29,.07,.31,.32],[1.83,1.60,.05,.34,.39],[2.14,2.21,.02,.29,.34],
      [2.24,2.93,.02,.20,.24],[2.10,3.58,.10,.12,.14],[1.78,3.96,.20,.023,.025]],jade);
    line([[1.47,1.31,.43,.04,.04],[1.89,1.77,.42,.063,.06],[2.24,2.64,.30,.05,.055],
      [2.19,3.35,.28,.032,.04],[1.78,3.96,.20,.012,.012]],frost,polish);
    // A pearl rests in the cut aperture on three little prongs set into the lip.
    orb(1.63,2.27,.36,.255,"#eae0c8");
    for(const k of [-1,0,1])line([[1.67,1.84,.23,.034,.031],[1.65+k*.14,2.04,.34+k*.035,.029,.028],
      [1.63+k*.209,2.17,.42+.08*(1-Math.abs(k)),.016,.016]],brass,metal);
    for(const s of [-1,1])line([[s*1.03,.32,0,.32,.28],[s*1.15,.66,0,.24,.22],
      [s*1.22,.97,-.04,.12,.12],[s*1.39,1.33,-.09,.07,.11]],brass,metal);
  };
  const whale=({line,blade,gem,polish,sweep,lite})=>{
    // A humpback caught mid-breach, from the notched flukes to the knobs on the rostrum.
    const body=[[-1.00,1.22,.01,.12,.17],[-.61,1.71,.03,.27,.28],[-.23,2.32,.07,.48,.40],
      [.22,2.96,.08,.65,.51],[.70,3.49,.09,.66,.53],[1.11,3.94,.10,.52,.45],
      [1.37,4.19,.12,.30,.30],[1.52,4.29,.12,.045,.065]];
    line(body,glacier);
    for(const s of [-1,1])blade([[-.94,1.25,.05,.16,.12],[-1.0+s*.43,1.25-s*.19,.08,.26,.18],
      [-1.10+s*.72,1.28-s*.19,.12,.17,.11],[-1.17+s*1.04,1.53-s*.20,.07,.01,.015]],jade);
    blade([[-.35,2.31,-.04,.20,.18],[-.80,2.53,-.06,.22,.16],[-.99,2.46,-.05,.05,.06]],glacier,false);
    blade([[.27,3.02,-.16,.19,.18],[-.36,3.29,-.22,.23,.18],[-1.00,3.39,-.27,.18,.14],
      [-1.54,3.58,-.29,.018,.02]],jade);
    // Project the pleats and the mouth onto the actual cut face of the belly.
    const skin=(t,u,offset)=>{
      const [x,y,z,w,d]=curve(body,t),a=curve(body,t-.001),b=curve(body,t+.001);
      const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy);
      return [x+dy/l*w*u,y-dx/l*w*u,z+d*(1-Math.abs(u)/Math.sqrt(3))+offset];
    };
    const rows=[];
    for(let i=0;i<=20;i++){
      const f=i/20,t=.31+.66*f,spread=Math.sin(pi*f)**.65,row=[];
      for(let k=0;k<7;k++){
        const u=.56+(.69*k/6-.35)*spread;
        row.push(M.pushVert(polish,...skin(t,u,.008)));
        if(k && i)M.face(polish,[rows[i-1][k],row[k],row[k-1],rows[i-1][k-1]],jade[k-1],{emissive:.22});
      }
      rows.push(row);
    }
    for(let i=0;i<5;i++)sweep(polish,t=>{
      const u=.56+(.129*i-.26)*Math.sin(pi*t)**.65;
      return [...skin(.31+.66*t,u,.019),.006+.009*Math.sin(pi*t),.008];
    },lite?12:23,frost,.44);
    sweep(polish,t=>[...skin(.63+.35*t,.14+.39*t-.19*Math.sin(t*pi),.033),
      .011+.014*Math.sin(pi*t),.012],lite?9:17,obsidian,.12);
    blade([[.27,3.06,.39,.24,.16],[.02,2.86,.63,.24,.17],[-.52,2.53,.79,.21,.14],
      [-.98,2.38,.90,.13,.092],[-1.38,2.42,.94,.012,.014]],jade);
    const eye=skin(.655,-.17,.032);
    gem(...eye,.082,.061,.032,brass);
    gem(eye[0]+.006,eye[1]+.004,eye[2]+.027,.051,.044,.021,obsidian);
    for(let i=0;i<5;i++)gem(...skin(.77+i*.046,-.49,.018),.042,.040,.031,glacier);
    blade([[-.98,.40,-.10,.23,.22],[-.43,.69,-.08,.22,.15],[-.11,1.03,-.09,.13,.12],
      [-.12,1.30,-.08,.085,.06],[-.39,1.42,-.07,.016,.015]],jade);
    for(let i=0;i<5;i++){
      const f=i/4;
      blade([[-1.63+.21*i,.39,0,.25,.23],[-1.77+.28*i,.62,.13,.21,.19],
        [-2.07+.36*i,.98+.22*f,.20,.13,.105],[-2.28+.42*i,1.31+.30*f,.17,.015,.012]],i%2?frost:jade);
    }
    for(const [x,y,r] of [[-2.31,1.49,.067],[-1.91,1.79,.082],[-1.66,1.88,.047]])gem(x,y,.17,r,r*1.45,r);
  };
  const cutIce=(g,lite)=>{
    BL.pokerIce.material(g,lite);
    if(!lite){g.glassOpacity=.89;g.glassGrazing=.17;}
    return BL.pokerMarble.staticMesh(g);
  };
  const railing=lite=>{
    const {ice,polish,sweep,line}=studio(lite),n=lite?8:12;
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
  const designs={armillary,phoenix,nautilus,whale};
  const build=(name,lite)=>{
    const art=studio(lite);designs[name](art);
    const body=cutIce(art.ice,lite);
    if(art.rounds.length)art.polish=M.merge(art.polish,...art.rounds);
    art.polish.chrome=.22;art.metal.chrome=.34;
    return [body,...[art.polish,art.metal].filter(g=>g.faces.length).map(BL.pokerMarble.staticMesh)];
  };
  BL.highRollerIce=Object.freeze({build,railing});
})();
