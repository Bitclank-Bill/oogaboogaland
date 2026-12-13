// Turned fittings and cast ironwork for the east pier. The metal finish uses
// the same analytic reflections as the hall roof, with no extra render pass.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,R=BL.pokerRailway,pi=Math.PI,tau=2*pi;
  const {add,box,beam,panel,iron,gold,copper,cream}=R;
  const brass="#af7840",edge="#e6c58c",steel="#546366",patina="#235754",ebony="#16171b";
  const casting=(round,flat=[],amount=.74)=>{
    const g=M.shaded(round,flat);
    g.tintedMetal=amount;g.castShadow=false;g.fogPierce=.8;
    return BL.pokerMarble.staticMesh(g);
  };
  const lathe=(x,y,z,profile,col,n=24)=>M.moved(M.turn(profile,n,col,.29),x,y,z);
  const flange=(x,y,z,r,t,color=brass,n=32)=>M.moved(M.turnedX(M.torus(r,t,color,.31,n,6),pi/2),x,y,z);
  const spindle=(x,y,z,profile,col,n=24)=>M.moved(M.turnedX(M.turn(profile,n,col,.3),pi/2),x,y,z);
  const pin=(x,y,z,r,color=edge)=>spindle(x,y,z,[[r,0],[r,.45*r],[.68*r,r],[0,r]],color,6);
  const scroll=(x,y,z,w,h,s,color=brass)=>M.tube({segments:5,rings:22,radius:t=>.029-.014*t,
    path:t=>{
      const a=t*2.75*pi,k=1-.94*t;
      return {x:x+s*w*k*Math.cos(a),y:y+h*k*Math.sin(a),z};
    },colorFn:()=>color,emissive:.32});
  // The pitch radii set the tooth spacing and the angular speed of both
  // meshing wheels. The spokes are recessed behind their chamfered crowns.
  const wheel=(r,count,col,lite)=>{
    const n=lite?20:40,t=r/count;
    const round=[spindle(0,0,0,[[r*.75,-.045],[r-t,-.045],[r-t,.043],[r-1.5*t,.059],[r*.75,.059],[r*.75,-.045]],col,n),
      flange(0,0,.06,.8*r,.012,edge,n),spindle(0,0,0,[[0,-.085],[r*.21,-.085],[r*.21,.083],[r*.17,.109],[0,.109]],brass,16),
      pin(0,0,.102,r*.111,steel)],flat=[];
    for(let j=0;j<count;j++){
      const a=tau*j/count;
      flat.push(M.turnedZ(box(0,r,0,t*2.79,t*2.17,.074,col,.28),a));
      if(j%4===0)round.push(pin(-.866*r*Math.sin(a),.866*r*Math.cos(a),.06,.024));
    }
    for(let j=0;j<6;j++)flat.push(M.turnedZ(box(0,.46*r,.001,r*.11,.64*r,.064,col,.29),j*pi/3));
    return casting(round,flat);
  };
  const escapement=function* (base,clock,lite){
    const crown=wheel(.934,48,brass,lite);yield;
    const pinion=wheel(.467,24,copper,lite),drive=add(clock,crown,0,0,-.106);
    const pair=[];
    for(const s of [-1,1])pair.push(add(clock,pinion,1.362*s,-.329,-.111));
    yield;
    const cornice=[flange(0,0,.018,.801,.053,gold,48),flange(0,0,.064,.759,.014,edge,48),
      pin(0,0,.085,.069,brass)],finials=[];
    for(let j=0;j<12;j++){
      const a=j*pi/6;
      cornice.push(pin(.802*Math.cos(a),.802*Math.sin(a),.068,.021));
    }
    for(const s of [-1,1]){
      cornice.push(flange(1.362*s,-.329,-.204,.544,.027),scroll(1.78*s,-.016,-.194,.33,.41,s),
        scroll(.702*s,.704,-.181,.422,.269,s),scroll(1.32*s,.426,-.184,.38,.319,-s));
      for(const r of [1.03,1.081]){
        for(let j=0;j<9;j++){
          const a=j*pi/18,b=a+pi/18;
          finials.push(beam(s*r*Math.cos(a),r*Math.sin(a),-.177,s*r*Math.cos(b),r*Math.sin(b),-.177,.023,edge,.37));
        }
      }
      finials.push(beam(s*1.36,-.3,-.22,s*1.96,-.953,-.22,.118,iron,.24),
        beam(s*1.36,-.3,-.22,s*.72,-.87,-.22,.095,brass,.31));
    }
    add(clock,casting(cornice,finials));yield;
    const round=[],flat=[];
    for(const s of [-1,1]){
      round.push(lathe(s*2.09,3.34,0,[[.32,0],[.31,.21],[.184,.32],[.153,.67],[.224,.75],[.19,.81],[.089,.93],[.14,1.08],[0,1.32]],brass,14),
        scroll(s*1.764,2.685,.02,.309,.275,s),scroll(s*1.184,2.82,.02,.281,.157,-s));
      for(let k=0;k<4;k++)round.push(lathe(s*2.09,.37+k*.817,0,[[.25,0],[.265,.032],[.265,.083],[.249,.115]],brass,18));
      for(const y of [3.061,4.094])for(let j=0;j<9;j++)round.push(pin(s*(.124+j*.258),y,.217,.024));
      flat.push(beam(s*2.085,2.14,0,s*1.29,2.995,0,.078,brass,.28));
    }
    add(base,casting(round,flat));yield;
    return t=>{
      drive.rotation.z=-t*.052;
      pair[0].rotation.z=pair[1].rotation.z=t*.104+pi/24;
    };
  };

  // A blued boiler jacket with spun bands, rolled chimney lip, steam dome,
  // backhead and a recessed bull's-eye lamp. The smokebox looks toward -Z.
  const engine=function* (loco,lite){
    const segments=lite?20:40,round=[],ribs=[];
    round.push(spindle(0,2.41,-4,[[0,0],[1.1,0],[1.179,.081],[1.179,5.98],[1.15,6.15]],"#253339",segments),
      lathe(0,3.34,-2.9,[[.617,0],[.642,.067],[.598,.14],[.43,.23],[.364,.36],[.337,.93],[.427,1.04],[.623,1.19],[.66,1.418],[.585,1.444],[.565,1.31],[0,1.31]],ebony,segments),
      lathe(0,3.35,.41,[[.649,0],[.681,.081],[.598,.14],[.545,.216],[.543,.536],[.492,.632],[.374,.687],[.1,.746],[0,.757]],"#98542f",segments));
    for(const [y,r] of [[3.58,.445],[4.283,.351],[4.54,.635],[4.775,.672]])round.push(lathe(0,y,-2.9,[[r,0],[r+.034,.011],[r+.034,.068],[r,.089]],gold,segments));
    for(let i=0;i<6;i++){
      const z=-3.92+i*1.14;
      round.push(spindle(0,2.41,z,[[1.17,-.076],[1.202,-.061],[1.202,.061],[1.17,.076]],brass,segments));
      if(!lite)round.push(flange(0,2.41,z,1.202,.015,edge,segments));
    }
    add(loco,casting(round,ribs,.85));yield;
    const face=add(loco,null,0,2.41,-4.02,pi);
    const cast=[spindle(0,0,0,[[0,0],[1.144,0],[1.144,.095],[1.069,.152],[.887,.159],[.858,.218],[.79,.249],[.723,.278],[0,.278]],iron,segments),
      spindle(0,0,.261,[[.406,0],[.443,.088],[.425,.18],[.372,.202],[.338,.201],[.331,.119],[0,.119]],brass,segments),
      flange(0,0,.147,1.081,.035,brass,segments),flange(0,0,.193,.89,.032,steel,segments),
      flange(0,0,.264,.745,.021,brass,segments),flange(0,0,.461,.362,.023,edge)];
    for(let j=0;j<24;j++){
      const a=j*pi/12;
      cast.push(pin(.977*Math.cos(a),.977*Math.sin(a),.159,.039,j%3?steel:edge));
    }
    for(const s of [-1,1])for(const y of [-.341,.341]){
      cast.push(lathe(s*.724,y-.117,.279,[[.081,0],[.081,.212],[.054,.246],[0,.246]],brass,10));
      ribs.push(box(s*.677,y,.254,.387,.087,.063,steel,.35));
    }
    add(face,casting(cast,ribs));yield;
    add(face,panel(.69,.69,128,128,c=>{
      const lens=c.createRadialGradient(59,52,6,64,64,64);
      lens.addColorStop(0,"#fffef1");lens.addColorStop(.48,"#fff3af");lens.addColorStop(.92,"#de8935");lens.addColorStop(1,"#652b15");
      c.fillStyle=lens;c.beginPath();c.arc(64,64,64,0,tau);c.fill();
      c.strokeStyle="#8a371846";
      for(let r=13;r<64;r+=5){c.beginPath();c.arc(64,64,r,0,tau);c.stroke();}
    },true),0,0,.444);
    const pipes=[],steps=[];
    for(const s of [-1,1]){
      for(const [dy,r,col] of [[1.842,.052,copper],[2.762,.032,gold],[2.879,.024,steel]]){
        pipes.push(spindle(s*1.234,dy,-3.836,[[r,0],[r,5.759]],col,8));
        for(let j=0;j<5;j++){
          const z=j*1.14-3.396;
          pipes.push(spindle(s*1.234,dy,z,[[r*1.64,0],[r*1.64,.082]],brass,8));
          steps.push(box(s*1.141,dy,z+.044,.229,.035,.038,steel,.25));
        }
      }
      pipes.push(spindle(s*1.409,1.01,-4.166,[[0,0],[.283,0],[.36,.096],[.36,.922],[.277,1.044],[0,1.044]],brass,16),
        flange(s*1.409,1.01,-4.163,.252,.04,steel,16));
      for(let j=0;j<3;j++)steps.push(box(s*1.798,.596+j*.246,4.129,.336,.055,.67,brass,.36));
    }
    add(loco,casting(pipes,steps));yield;
  };
  // The sprung canopy spans one bay. Both sides of the glass use the
  // terrace's grazing reflection, while the tracery is solid and throws
  // a second, narrower line of highlights inside the structural ribs.
  const canopy=function* (root,lite){
    const glass=M.geometry(),bars=[],rope=[],r=4.83,h=4.65,d=6.3,n=lite?12:20;
    const color=BL.math.hexToRgb("#84b2af");
    for(let j=0;j<=n;j++){
      const a=j*pi/n,b=(j+1)*pi/n,x=r*Math.cos(a),y=r*Math.sin(a);
      bars.push(box(x,h+y,d/2,.062,.071,d,j%2?brass:iron,.29));
      if(j===n)break;
      const u=r*Math.cos(b),v=r*Math.sin(b);
      const ids=[M.pushVert(glass,x,h+y,0),M.pushVert(glass,x,h+y,d),
        M.pushVert(glass,u,h+v,d),M.pushVert(glass,u,h+v,0)];
      M.face(glass,ids,color);M.face(glass,ids.slice().reverse(),color);
      for(let k=0;k<4;k++){
        const z=k*d/4;
        bars.push(beam(x,h+y,z,u,h+v,z,.037,brass,.3));
        if(!lite){
          const m=(x+u)*.5,l=h+(y+v)*.5;
          bars.push(beam(x,h+y,z+d/8,m,l,z,.023,edge,.4),beam(m,l,z,u,h+v,z+d/8,.023,edge,.4),
            beam(x,h+y,z+d/8,m,l,z+d/4,.023,edge,.4),beam(m,l,z+d/4,u,h+v,z+d/8,.023,edge,.4));
        }
      }
    }
    const panes=BL.pokerVault.glaze(glass,.57),frame=R.mesh(...bars);
    frame.tintedMetal=.69;yield;
    const trim=[];
    for(const s of [-1,1]){
      rope.push(scroll(s*4.203,4.726,-.176,.583,.518,s),scroll(s*3.34,5.03,-.188,.419,.378,-s),
        scroll(s*4.438,3.699,-.153,.341,.543,s),flange(s*2.41,6.97,-.173,.51,.029,brass));
      for(let j=0;j<7;j++){
        const t=j/6;
        trim.push(beam(s*(3.12+1.69*t),5.28-.97*t,-.061,s*(3.12+1.69*t),6.823-1.18*t*t-.796*t,-.061,.038,brass,.32));
      }
      for(let j=0;j<10;j++){
        const a=j*pi/20;
        rope.push(pin(s*4.336*Math.cos(a),h+4.336*Math.sin(a),.059,.064,edge));
      }
      trim.push(beam(s*4.91,3.27,0,s*3.026,5.211,0,.126,brass,.34));
      // Four parallel service pipes with alternating collars.
      for(let k=0;k<4;k++){
        const x=s*(4.709-.134*k),y=4.68+.267*k;
        rope.push(spindle(x,y,0,[[.083,0],[.083,d]],k%2?patina:copper,10));
        for(let j=0;j<3;j++)rope.push(spindle(x,y,.5+j*2.1,[[.084,0],[.111,.014],[.111,.09],[.084,.106]],brass,10));
      }
    }
    const fill=casting(rope,trim);yield;
    for(let j=0;j<6;j++){
      const z=.4+j*d;
      add(root,frame,32,0,z);add(root,fill,32,0,z);
      if(!lite)add(root,panes,32,0,z);
    }
    // The smaller ticket hall reuses the ironwork at the pitch of its own arches.
    for(const z of [-6.8,.8]){
      const bay=add(root,null,10,3-h*3.8/r,z);
      bay.scale.x=bay.scale.y=3.8/r;bay.scale.z=(z<0?7.6:7.9)/d;
      add(bay,frame);if(!lite)add(bay,panes);
    }
    // A pair of suspended geared regulators flanks each dial. Brass bezels
    // sit in front of the console at its ends, clear of the printed legends.
    const balance=wheel(.328,20,brass,lite),rotors=[],round=[],stand=[];
    for(const s of [-1,1]){
      round.push(lathe(s*1.177,.144,.123,[[.125,0],[.146,.056],[.127,.149],[.062,.21],[.062,.546],[.147,.59],[.144,.646]],copper,12),
        flange(s*.782,.472,.158,.394,.029,patina,24),pin(s*.782,.472,.267,.054),
        scroll(s*.682,1.791,.147,.299,.119,s));
      for(let k=0;k<4;k++)round.push(pin(s*1.425,.301+k*.396,.153,.039));
      stand.push(box(s*.782,.472,.038,.804,.699,.113,ebony,.21));
    }
    const surround=casting(round,stand);
    for(let j=0;j<5;j++){
      const desk=add(root,surround,36.49,0,3.4+j*6.3,-pi/2);
      for(const s of [-1,1])rotors.push(add(desk,balance,s*.782,.472,.193));
    }
    yield;
    const body=[],pins=[];
    for(const y of [-.68,.68]){
      body.push(lathe(0,y,0,[[.76,-.049],[.891,-.025],[.901,.034],[.745,.073]],brass,24));
      for(let j=0;j<12;j++){
        const a=j*pi/6,x=.826*Math.cos(a),z=.826*Math.sin(a);
        if(y<0)pins.push(beam(x,y,z,x*.59,-.968,z*.59,.024,gold,.39),
          box(x*.58,-1.019,z*.58,.046,.157,.046,cream,.89));
        else pins.push(beam(x,y,z,x*.16,1.19,z*.16,.027,brass,.42));
      }
    }
    body.push(lathe(0,-1.218,0,[[0,0],[.101,.146],[.21,.168],[.19,.22],[.126,.315],[.33,.405]],brass,16));
    const crown=casting(body,pins,.44);yield;
    return {crown,turn(t,phase){
      for(let i=0;i<rotors.length;i++){
        const a=t*(.545+(i>>1)*.125)+phase*2.6;
        rotors[i].rotation.z=i%2?-a:a;
      }
    }};
  };
  const cab=function* (root){
    const round=[],trim=[];
    // The pressure manifold turns up the side walls and folds back above the
    // gauges. Telescoping collars and stopcocks break the lengths of copper.
    for(const s of [-1,1])for(let j=0;j<3;j++){
      const x=s*(1.721+j*.263),h=2.284+j*.264,z=-4.571+j*.038;
      round.push(lathe(x,.077,z,[[.125,0],[.126,.162],[.084,.223],[.084,h-.33]],j===1?brass:copper,12),
        M.tube({rings:9,segments:8,radius:()=>.084,path:t=>({x:x-s*.256*(1-Math.cos(t*pi/2)),y:h-.256+.256*Math.sin(t*pi/2),z}),colorFn:()=>j===1?brass:copper,emissive:.28}));
      trim.push(beam(x-s*.256,h,z,s*1.119,h,z,.135,brass,.25));
      for(const y of [.35,1.43,h-.481])round.push(lathe(x,y,z,[[.085,0],[.126,.021],[.126,.047],[.111,.049],[.111,.108],[.131,.117],[.13,.142],[.085,.152]],brass,10));
    }
    add(root,casting(round,trim));yield;
    const rims=[],pins=[];
    for(let j=-1;j<=1;j++){
      const x=j*.84;
      rims.push(spindle(x,1.68,-4.243,[[.381,0],[.414,.042],[.412,.102],[.385,.141],[.364,.141],[.353,.089]],brass,36),
        flange(x,1.68,-4.097,.375,.018,edge),flange(x,1.68,-4.138,.417,.021,copper));
      for(let k=0;k<8;k++){
        const a=(k+.5)*pi/4;
        rims.push(pin(x+.392*Math.sin(a),1.68+.392*Math.cos(a),-4.105,.012));
      }
    }
    for(const s of [-1,1]){
      rims.push(lathe(1.36*s,1.001,-4.144,[[.095,0],[.108,.087],[.062,.148],[.062,.84],[.098,.881],[.096,.983]],brass,16),
        flange(s*1.504,1.293,-4.026,.206,.029,copper,20),pin(s*1.504,1.293,-4.041,.061));
      for(let k=0;k<3;k++)pins.push(M.moved(M.turnedZ(box(0,0,0,.396,.028,.031,copper,.38),k*pi/3),s*1.504,1.293,-4.027));
      for(let k=0;k<9;k++)pins.push(box(s*1.349,1.196+k*.066,-4.075,.083,.019,.027,k%3?edge:cream,.68));
    }
    // The test cocks and engraved pressure scales sit just beneath the dials.
    pins.push(box(0,1.127,-4.152,2.52,.252,.029,patina),box(0,1.011,-4.121,2.58,.023,.026,brass));
    for(let j=-1;j<=1;j++){
      const x=j*.84;
      for(const s of [-1,1]){
        rims.push(pin(x+s*.363,1.125,-4.13,.025));
        for(let k=0;k<9;k++)pins.push(box(x+s*(.126+k*.022),1.128,-4.123,.009,k%4?.042:.088,.014,edge));
      }
      rims.push(flange(x,1.125,-4.116,.071,.015,brass,16),pin(x,1.125,-4.121,.049));
    }
    add(root,casting(rims,pins));yield;
    const plinth=[lathe(0,.946,-3.13,[[.237,0],[.224,.044],[.203,.082],[.168,.144],[0,.152]],iron,18),
      flange(0,1.082,-3.016,.096,.019,brass,20),pin(0,1.082,-3.012,.062)];
    for(const s of [-1,1]){
      for(let j=0;j<8;j++)plinth.push(pin(s*(.089+j*.139),.904,-2.779,.026));
      plinth.push(scroll(.987*s,.474,-2.738,.178,.348,s),flange(s*.975,.47,-2.743,.112,.017,brass,16));
    }
    add(root,casting(plinth));yield;
  };
  BL.pokerRailwayModels={engine,escapement,canopy,cab};
})();
