// Build the aisle on first boarding. Moving the scenery around a fixed coach keeps
// passengers in the room's normal coordinate system, including occupied cushions.
(() => {
  "use strict";
  const BL=window.BL, M=BL.models, pi=Math.PI;
  const {cars,cab,add,panel,board,mesh,clerk,beam,box,ring,drum,iron,blue,copper,gold,wood,red,glass,fire,cream}=BL.pokerRailway;
  const chapters=["Gold Mountain","1971 · The gold window closes","The great expansion","3 January 2009 · Genesis","Around 2140 · A fee market"];

  // A strip of skylight and two carved door leaves repeat down each saloon.
  // The grain and mother-of-pearl inlay are painted once per train.
  const marquetry=()=>panel(1.52,2.89,192,384,(c,W,H)=>{
    const rand=BL.math.mulberry32(1913);
    const grain=c.createLinearGradient(0,0,W,0);
    for(const [x,col] of [[0,"#341620"],[.17,"#834129"],[.51,"#401b1c"],[.78,"#743220"],[1,"#261019"]])grain.addColorStop(x,col);
    c.fillStyle=grain;c.fillRect(0,0,W,H);
    for(let j=0;j<144;j++){
      const x=rand()*W;c.strokeStyle=j%3?"#10050933":"#ffbb7030";c.beginPath();c.moveTo(x,0);
      c.bezierCurveTo(x+rand()*23,126,x-rand()*22,265,x,384);c.stroke();
    }
    c.translate(96,192);
    for(const d of [5,9,21,27,31]){
      c.lineWidth=d===21?7:1;c.strokeStyle=d===21?"#35191b":"#d79d56";
      c.strokeRect(d-96,d-192,192-2*d,384-2*d);
    }
    for(let i=0;i<2;i++){
      for(let j=-3;j<=3;j++){
        c.fillStyle=j%2?"#aa6835":"#d6a351";
        c.beginPath();c.moveTo(j*18,-136+Math.abs(j)*14);c.lineTo(j*18+6,-108+Math.abs(j)*11);
        c.lineTo(j*4,-32);c.closePath();c.fill();
      }
      c.rotate(pi);
    }
    for(const r of [46,43,36]){
      c.beginPath();c.arc(0,0,r,0,pi*2);c.fillStyle=r===43?"#dcac62":"#211726";c.fill();
    }
    for(let j=0;j<12;j++){
      c.rotate(pi/6);c.fillStyle=j%2?"#6cb8ae":"#ffd28b";c.beginPath();c.moveTo(0,-34);c.lineTo(6,-13);c.lineTo(0,0);c.lineTo(-6,-13);c.closePath();c.fill();
    }
  });
  const skylight=()=>panel(2.6,4.79,256,512,(c,W,H)=>{
    c.fillStyle="#11192b";c.fillRect(0,0,W,H);
    c.translate(128,256);
    for(let j=0;j<32;j++){
      c.rotate(pi/16);
      for(let k=0;k<6;k++){
        const r=k*20;
        c.fillStyle=["#ffbd63","#973e35","#17445b","#18847f","#b8f4de","#cd7541"][(k+(j%4===0?0:j%2?2:3))%6];
        c.beginPath();c.moveTo(0,-r);c.lineTo((r+10)*.09,-r-10);c.lineTo(0,-r-21);c.lineTo(-(r+10)*.09,-r-10);
        c.closePath();c.fill();
      }
    }
    c.strokeStyle="#e5b566";c.lineWidth=1.7;
    for(let j=0;j<2;j++){
      for(const r of [18,42,108,121]){
        c.beginPath();c.arc(0,0,r,0,pi*2);c.stroke();
      }
      for(let k=-5;k<=5;k++){
        const x=k*22;
        c.beginPath();c.moveTo(x,-250);c.lineTo(x,-198);c.lineTo(x*.46,-118);c.stroke();
        c.fillStyle=k%2?"#56bfb5":"#eaa958";c.fillRect(x-4,-226,8,17);
      }
      c.rotate(pi);
    }
  });
  const outfitting=function* (){
    const brass="#cd9446",amber="#ffba71";
    const grain=marquetry(),fan=skylight(),trim=[],cloth=[],dome=[],stuff=[];
    for(const s of [-1,1]){
      const x=s*1.41;
      trim.push(box(x,1.44,0,.088,2.9,.38,brass),box(x*1.05,1.43,0,.044,2.9,.36,cream));
      for(const y of [.15,.34,2.41,2.78])trim.push(box(x,y,0,.21,.083,.43,gold));
      for(const h of [2.86,3.76])trim.push(box(0,h,s*.12,5.83,.054,.18,gold));
      for(let j=0;j<8;j++){
        const h=.53+j*.05;
        trim.push(beam(s*(2.9-h),3.76,.215,s*2.91,3.76-h,.215,.043,j%2?copper:gold));
      }
      // Smoked glass shade below a crown of scalloped brass.
      dome.push(box(s*.175,.14,0,.02,.34,.02,copper));
      for(let j=0;j<3;j++){
        const t=.1+j*.071;
        cloth.push(beam(s*t,0,0,s*(t*.5),1.23,.077,.12,j%2?"#ac3540":"#61192f"),
          beam(s*(t*.5),1.23,.077,s*(t*1.4),1.89,0,.14,j%2?"#a54237":"#63172c"));
      }
      cloth.push(beam(s*.12,1.18,.156,s*.32,.78,.17,.03,gold),box(s*.32,.732,.17,.049,.139,.05,cream));
    }
    for(let j=0;j<10;j++){
      const a=j*pi/5,x=.196*Math.sin(a),z=.196*Math.cos(a),y=j%2?-.19:-.13;
      dome.push(beam(x,.33,z,x*.97,-.01,z*.97,.018,gold),beam(x,0,z,x*.64,y,z*.64,.029,cream,1),
        box(x*.64,y,z*.64,.055,.085,.055,j%2?glass:cream,.95));
    }
    dome.push(drum(0,.024,0,.18,.26,cream,1),drum(0,.3,0,.24,.057,gold),drum(0,0,0,.22,.041,brass),
      drum(0,.345,0,.053,.31,brass),drum(0,.592,0,.27,.083,copper),drum(0,-.17,0,.076,.174,amber,.97));
    cloth.push(box(0,1.21,.04,.44,.095,.262,gold));
    yield;
    // Two straps, a pair of locks and a handle on each case in the rack.
    for(let j=0;j<3;j++){
      const z=(j-1)*.72,h=.4+(j%2)*.13;
      stuff.push(box(0,h/2,z,.44,h,.68,[wood,"#185047","#903731"][j]),box(0,h+.039,z,.086,.083,.253,iron));
      for(const s of [-1,1])stuff.push(box(0,h/2,z+s*.23,.46,h+.015,.06,brass),box(-.24,h*.67,z+s*.23,.043,.107,.084,gold));
    }
    stuff.push(box(0,-.056,0,.68,.103,2.31,wood),box(-.33,.057,0,.047,.057,2.31,gold));
    for(const z of [-1.08,1.08])stuff.push(beam(-.32,-.08,z,.39,-.54,z,.073,copper));
    const cases=mesh(...stuff),post=mesh(...trim),curtain=mesh(...cloth),pendant=mesh(...dome);
    const ribs=[];
    for(const z of [-4.76,0,4.76]){
      ribs.push(box(0,3.68,z,3.54,.17,.105,wood),box(0,3.567,z,3.55,.05,.106,gold));
      for(const s of [-1,1]){
        ribs.push(beam(s*1.48,3.58,z,s*2.66,2.94,z,.109,copper),beam(s*1.7,3.66,z,s*2.57,3.19,z,.045,cream));
      }
    }
    const truss=mesh(...ribs);
    return {pendant,dress:(car,i)=>{
      add(car,truss);
      for(const s of [-1,1]){
        const roof=add(car,fan,0,3.785,2.45*s);
        roof.rotation.x=pi/2;
        if(i){
          add(car,grain,s*2.17,1.44,-4.835);
          add(car,grain,s*2.17,1.44,-5.02,pi);
        }
        for(const z of [-2.39,2.39])add(car,curtain,s*2.455,.991,z,-s*pi/2);
      }
      if(i)add(car,post,0,0,-4.93);
      if(i && i!==10 && i!==11)add(car,cases,2.46,2.18,3.58);
    }};
  };

  // The far bank is a painted cyclorama. Its horizon is at seated eye height.
  // Real banks, islands and telegraph poles pass in front at independent speeds.
  const R=BL.pokerRailway,amberSky="#ffba6b";
  const panelSky=(chapter,width)=>R.panel(108,43,width,width*.4,(c,W,H)=>{
    c.scale(W/1280,H/512);
    const rand=BL.math.mulberry32(12101),colors=[
      ["#110e26","#69334d","#ffb454","#bf642d"],
      ["#091129","#284877","#f28c64","#fa7261"],
      ["#150c29","#5f2458","#f098ba","#ae438a"],
      ["#070f24","#143d5c","#40d9df","#4f9de5"],
      ["#07152c","#164458","#69ffd5","#75eabf"]][chapter];
    const gradient=c.createLinearGradient(0,0,0,512);
    for(const [pos,i] of [[0,0],[.28,1],[.51,2],[.54,1],[.87,0],[1,0]])gradient.addColorStop(pos,colors[i]);
    c.fillStyle=gradient;c.fillRect(0,0,1280,512);
    for(let j=0;j<560;j++){
      const x=rand()*1280,y=rand()*211,r=.34+rand()**6*1.54;
      c.fillStyle=j%6?"#fff2d2b9":"#aaeeffff";c.fillRect(x,y,r,r);
      if(r>1.58){c.fillRect(x-2,y+.7,6,.55);c.fillRect(x+.6,y-2,.55,6);}
    }
    const sun=chapter===3?amberSky:colors[2];
    const glow=c.createRadialGradient(536,162,21,536,162,126);
    glow.addColorStop(0,sun+"c9");glow.addColorStop(1,sun+"00");c.fillStyle=glow;c.fillRect(402,31,269,270);
    c.fillStyle="#fff4cc";c.beginPath();c.arc(536,162,31,0,pi*2);c.fill();
    for(let j=0;j<58;j++){
      const x=rand()*1280,y=136+rand()*108;
      c.fillStyle=j%3?"#ffcfac36":"#c4f8ff38";c.fillRect(x,y,rand()*112,rand()*2.7);
    }
    if(chapter>=3){
      for(let j=0;j<500;j++){
        const x=j*2.6,h=108+Math.sin(j*.027)*30+Math.sin(j*.053)*17;
        const w=c.createLinearGradient(x,h-67,x,h+16);w.addColorStop(0,"#47ffdc00");
        w.addColorStop(.81,j%5?"#46fcd968":"#59ffd997");w.addColorStop(1,"#4fe1ee00");
        c.fillStyle=w;c.fillRect(x,h-67,2.8,83);
      }
    }
    for(let k=0;k<3;k++){
      const y0=206+k*21;
      for(let x=-100;x<1390;){
        const w=54+rand()*118,y=y0-rand()*(62-18*k),m=x+w*.44;
        c.fillStyle=["#625678","#373957","#1a263e"][k];
        c.beginPath();c.moveTo(x,264);c.lineTo(m,y);c.lineTo(x+w,264);c.fill();
        c.fillStyle=k?"#172337aa":"#403b61";c.beginPath();c.moveTo(m,y);c.lineTo(x+w,264);c.lineTo(m-16,264);c.fill();
        if(y<183){c.fillStyle="#ffead5ad";c.beginPath();c.moveTo(m,y);c.lineTo(m-13,y+18);c.lineTo(m-2,y+11);c.lineTo(m+8,y+18);c.lineTo(m+14,y+13);c.fill();}
        x+=w*.51;
      }
    }
    for(let j=0;j<280;j++){
      const x=rand()*1280,h=3+rand()**3*(chapter===2?63:17);
      c.fillStyle="#142138";c.fillRect(x,264-h,12,h);
      c.fillStyle=rand()<.7?"#ffe9a3":"#ef9557";
      for(let k=0;k<h-3;k+=5)c.fillRect(x+rand()*8,264-h+k,3,2);
      c.fillStyle="#ffac5f4d";c.fillRect(x,264,1.7,rand()*24);
    }
    for(let j=0;j<2700;j++){
      const x=rand()*1280,y=264+rand()*248,w=(y-240)*rand()*.27;
      c.fillStyle=Math.abs(x-536)<(y-220)*rand()*.45?"#ffebac9d":j%2?"#87d8ff29":"#0d1b3444";
      c.fillRect(x,y,w,.6+rand()*1.6);
    }
  });
  const shoreline=function* (root,lite){
    const rand=BL.math.mulberry32(2109),banks=[],posts=[],distant=[],ripples=[],isles=[],skies=[],landmarks=[];
    for(let i=0;i<5;i++){
      skies.push(panelSky(i,lite?640:1280));yield;
      const p=[drum(0,-2.68,0,3.12,2.25,"#192536",.4,10),drum(0,-.52,0,3.17,.16,copper,.65,10)];
      const arch=(x,z,h,w)=>{
        p.push(box(x,h/2,z,.24,h,w,wood),box(x,h,z,.31,.17,w+.1,gold));
      };
      if(i===0){
        for(let j=0;j<3;j++){
          const z=(j-1)*1.99;
          for(let k=0;k<5-j;k++)p.push(box(0,-.21+k*.32,z,1.23,.3,1.86-.27*k,k%2?gold:"#ffbc43",.8));
        }
        for(const s of [-1,1])arch(0,s*2.43,4.52,.27);
        p.push(box(0,4.47,0,.45,.28,5.73,wood),beam(0,2,-2.41,0,4.47,0,.15,gold),
          box(0,3.6,.28,.085,1.68,.085,gold),box(0,2.69,.28,.61,.53,.72,copper));
      }else if(i===1){
        for(const s of [-1,1]){
          arch(0,s*2.19,4.53,.61);
          for(let j=0;j<7;j++)p.push(box(0,.28+.58*j,s*1.01,.4,.51,1.76,gold));
        }
        p.push(box(0,4.74,0,.83,.48,5.51,gold),beam(.36,0,-2.05,.36,4.4,2.05,.22,red),
          beam(-.36,0,-2.05,-.36,4.4,2.05,.22,red));
      }else if(i===2){
        for(let j=0;j<5;j++){
          const z=(j-2)*1.04,h=1.1+j*1.12;
          p.push(box(0,h*.5,z,1.67,h,.94,j%2?iron:wood),box(0,h,z,1.82,.15,1,red));
          for(let k=0;k<2+j*2;k++)p.push(box(0,.25+k*.5,z,1.69,.124,.63,cream,1));
        }
      }else if(i===3){
        p.push(box(0,.46,0,1.55,1.69,3.09,wood),box(0,2.21,0,1.43,1.86,2.57,iron),
          box(0,2.2,0,1.46,1.46,2.11,fire,1),box(0,2.18,0,1.5,.81,.81,cream,1));
        for(const s of [-1,1])p.push(box(0,3.89,s*1.87,.15,8,.15,copper),box(0,7.94,s*1.87,.26,.31,.27,glass,1));
      }else{
        for(let j=-2;j<=2;j++)p.push(M.moved(M.lathe({profile:[[.58,-.4],[.46,3],[.01,6-Math.abs(j)]],
          segments:6,color:j%2?glass:cream,emissive:.88}),0,0,j*1.18));
      }
      landmarks.push(mesh(...p));yield;
    }
    const hamlet=[];
    for(let i=0;i<5;i++){
      const z=1.51*i,h=.74+rand()*.92;
      hamlet.push(box(0,h*.5-.31,z,.98,h,1.28,i%2?wood:iron),
        box(0,h-.33,z,1.21,.21,1.48,copper),box(0,h-.16,z,.84,.23,1.21,wood),
        box(0,h*.44-.11,z-.24,1.01,.24,.26,cream,1),box(0,h*.44-.11,z+.24,1.01,.24,.26,amberSky,1));
    }
    hamlet.push(box(0,-.89,3,2,1.21,8.3,iron));
    const town=mesh(...hamlet),pole=mesh(box(0,.66,0,.116,4.71,.116,wood),
      box(0,2.79,0,.15,.093,1.08,copper),box(0,3.06,0,.19,.33,.18,amberSky,1));
    const wave=[];
    for(let j=0;j<58;j++)wave.push(box(rand()*11,-1.41+rand()*.13,rand()*21,.094,.035,.14+rand()*1.18,j%5?glass:cream,.79));
    const glints=mesh(...wave);
    const water=mesh(box(0,-1.62,0,65,.15,232,"#0e253c",.77));add(root,water,0,0,60);
    yield;
    for(const s of [-1,1]){
      distant.push(add(root,skies[0],s*31,2,0,-s*pi/2));
      for(let j=0;j<4;j++){
        banks.push(add(root,town,s*22,0,0));ripples.push(add(root,glints,s*7,0,0,s<0?pi:0));
        isles.push(add(root,landmarks[0],s*13,0,0));
      }
      for(let j=0;j<6;j++)posts.push(add(root,pole,s*6.23,0,0));
    }
    // Brass-lit rock cuttings hide the change of sky at each chapter boundary.
    const tunnel=[];
    for(const side of [-1,1]){
      tunnel.push(box(side*4,1,0,.43,12,17,iron));
      for(let j=-2;j<=2;j++){
        tunnel.push(box(side*3.71,1,j*3.5,.27,8,.29,copper),
          box(side*3.51,1.96,j*3.5,.18,1.17,.3,cream,.89));
      }
    }
    const cutting=add(root,mesh(...tunnel));
    cutting.visible=false;
    yield;
    // Wrap each row outside both panes. Relative speeds convey distance.
    const pass=(nodes,spacing,offset,p,distance)=>{
      const span=nodes.length*spacing*.5;
      for(let j=0;j<nodes.length;j++)nodes[j].position.z=p.z-span*.5+((distance-p.z+span*4+j*spacing)%span)+offset;
    };
    return (p,distance,chapter,elapsed,calm)=>{
      const offset=(elapsed+21)%42-21;
      cutting.visible=!calm && elapsed>21 && Math.abs(offset)<4;
      if(cutting.visible)cutting.position.z=p.z+offset*6.2;
      for(let j=0;j<2;j++){distant[j].geometry=skies[chapter];distant[j].position.z=p.z+2*Math.sin(distance*.012);}
      for(let j=0;j<isles.length;j++)isles[j].geometry=landmarks[chapter];
      pass(banks,28,-4,p,distance*.38);
      pass(isles,46,0,p,distance*.74);
      pass(ripples,21,-8,p,distance*.65);
      pass(posts,16,0,p,distance);
      for(let j=0;j<ripples.length;j++)ripples[j].glow=.61+.26*Math.sin(distance*1.2+j*5);
    };
  };
  // A brass-edged travelling desk. Its hinges are on the window side.
  const archive=function* (root,glow){
    const trunk=add(root,null,-2.24,1.37,120,pi/2);
    const base=[box(0,-.73,0,1.31,1.26,.84,wood),box(0,-.071,0,1.47,.113,.95,gold),
      box(0,.156,0,1.14,.316,.73,"#803521"),box(0,.315,0,1.16,.028,.749,gold),
      box(0,.332,0,1.04,.018,.63,red),box(0,.11,.427,.38,.046,.068,wood)];
    const top=[box(0,.101,.365,1.14,.198,.73,"#a7512d"),box(0,.204,.365,1.15,.031,.742,copper)];
    for(const s of [-1,1]){
      base.push(box(s*.19,.11,.389,.054,.063,.13,gold),box(s*.399,.156,0,.085,.33,.757,wood),
        box(s*.399,.242,.393,.107,.146,.041,gold),box(s*.399,.242,.42,.05,.04,.016,iron));
      top.push(box(s*.399,.106,.365,.085,.249,.764,wood),box(s*.399,.06,.763,.093,.115,.02,gold));
      for(const k of [-1,1]){
        base.push(box(s*.53,.049,k*.333,.1,.1,.096,gold));
        top.push(box(s*.53,.174,.365+k*.333,.1,.1,.096,gold));
      }
    }
    add(trunk,mesh(...base));
    const lid=add(trunk,mesh(...top),0,.34,-.365);
    board(trunk,0,.247,.387,0,.491,.151,"6102");
    add(lid,panel(.644,.595,256,224,(c,W,H)=>{
      c.fillStyle="#f6deb3";c.fillRect(0,0,W,H);c.fillStyle=wood;c.textAlign="center";
      c.font="bold 24px Georgia,serif";c.fillText("The Night Mail",128,35);
      c.fillRect(12,45,232,3);c.font="bold 18px monospace";c.fillText("SATURDAY   JAN 03",128,72);
      c.fillStyle="#a93c21";c.font="bold 26px Georgia,serif";c.fillText("BLOCK ZERO",128,112);
      for(let i=0;i<9;i++)for(let j=0;j<3;j++)c.fillRect(14+j*78,133+i*9,65-i%3*6,3);
    }),0,-.012,.365).rotation.x=pi/2;
    const ingot=mesh(box(0,0,0,.243,.064,.393,gold,.79));
    for(let j=-1;j<=1;j++)add(trunk,ingot,.285*j,.366,0);
    yield;
    // Front is +Z in the desk frame. Amber phosphor, stacked in-tray,
    // a green glass banker's shade, coiled cable and individually keyed rows.
    const desk=add(root,null,0,0,123.26,pi),bakelite="#b5a487",bone="#e5cda4";
    desk.visible=false;
    const d=[box(0,.94,0,2.72,.106,1.25,wood),box(0,.881,0,2.72,.028,1.26,gold),
      box(0,.995,0,2.61,.013,1.15,"#194039"),box(0,1.087,-.187,1.34,.16,.73,bakelite),
      box(0,1.21,-.223,.74,.127,.54,iron),box(0,1.681,-.231,1.187,.876,.682,bakelite),
      box(0,1.681,.127,1.22,.907,.127,bone),box(-.044,1.7,.195,1.035,.743,.038,iron),
      box(.556,1.426,.21,.049,.033,.03,glass,1),box(.34,1.101,.189,.495,.035,.048,iron),
      box(-.566,1.1,.186,.05,.025,.023,fire,1),box(-.033,1.036,.411,1.21,.049,.34,bakelite)];
    for(const s of [-1,1]){
      d.push(box(s*1.08,.426,0,.457,.852,1.12,wood));
      for(let j=0;j<3;j++)d.push(box(s*1.08,.17+j*.254,.568,.387,.221,.053,copper),
        box(s*1.08,.17+j*.254,.606,.144,.028,.043,gold));
      for(let j=0;j<6;j++)d.push(box(s*.596,1.555+j*.066,-.24,.013,.025,.352,iron));
    }
    for(let j=0;j<4;j++)for(let k=0;k<14;k++){
      if(j===3 && k>=4 && k<=9)continue;
      d.push(box((k-7)*.08+.015*j,1.07,.298+j*.074,.068,.043,.057,k===13?copper:bone));
    }
    d.push(box(0,1.07,.52,.454,.043,.057,bone),drum(-.997,1,.175,.176,.052,gold),
      drum(-.997,1.05,.175,.039,.519,copper),box(-.997,1.58,.175,.476,.045,.06,gold),
      box(-.997,1.534,.175,.361,.078,.179,cream,1),
      M.moved(M.turnedZ(drum(0,-.23,0,.131,.46,"#178c68",.85),pi/2),-.997,1.656,.175));
    for(let j=0;j<5;j++)d.push(M.moved(M.turnedY(box(0,0,0,.414,.036,.572,j%2?bone:wood),j*.045),.949,1.025+.036*j,-.121));
    for(let j=0;j<7;j++)d.push(ring(.672+j*.037,1.045,.346,.036,.008,iron));
    for(const s of [-1,1]){
      for(let j=0;j<7;j++){
        const h=2.46-j*.163;
        d.push(box(s*(.439+j*.219),h*.5,-1.453,.128,h,.103,copper),
          box(s*(.439+j*.219),h,-1.453,.14,.084,.133,gold));
      }
      d.push(box(s*1.04,.77,-1.391,1.5,.066,.113,gold));
    }
    add(desk,mesh(...d));yield;
    add(desk,glow,-.997,1.49,.313).scale.x=.48;
    add(desk,panel(.998,.697,512,352,(c,W,H)=>{
      const phosphor=c.createRadialGradient(243,168,18,243,168,285);
      phosphor.addColorStop(0,"#362315");phosphor.addColorStop(1,"#100f0d");c.fillStyle=phosphor;c.fillRect(0,0,W,H);
      c.fillStyle="#ffbd64";c.shadowBlur=6;c.shadowColor="#e17128";
      c.font="bold 34px monospace";c.fillText("BLOCK 0   /   GENESIS",26,53);
      c.font="22px monospace";
      const rows=["03 JAN 2009     18:15:05 UTC","VERSION  1     NONCE  2083236893","HASH",
        "000000000019d6689c085ae165831e93","4ff763ae46a2a6c172b3f1b60a8ce26f",">"];
      for(let j=0;j<rows.length;j++)c.fillText(rows[j],26,97+j*43);
      c.shadowBlur=0;c.fillStyle="#0003";
      for(let j=0;j<H;j+=4)c.fillRect(0,j,W,1);
    }),-.044,1.7,.218);
    const cursor=add(desk,mesh(box(0,0,0,.028,.009,.007,fire,1)),-.44,1.42,.223);
    return {desk,update(dt,t,open,calm){
      lid.rotation.x=calm?(open?-1.58:0):BL.math.damp(lid.rotation.x,open?-1.58:0,7,dt);
      cursor.visible=calm || t%1<.63;
    }};
  };
  const firebox=(root,glow,lite)=>{
    const grate=[],flames=[],ember=mesh(box(0,0,0,.015,.036,.012,cream,1)),sparks=[];
    for(let j=-6;j<=6;j++){
      const x=.14*j;
      grate.push(box(x,.144,-2.78,.115,.078+.017*(j%3),.087,wood),
        box(x,.128,-2.71,.041,.048,.03,gold),box(x,.795,-2.71,.041,.048,.03,gold));
    }
    for(const y of [.12,.8])grate.push(box(0,y,-2.753,1.85,.068,.042,copper));
    add(root,mesh(...grate));
    const tongue=mesh(M.lathe({segments:5,profile:[[.068,0],[.054,.26],[0,.49]],color:"#ffcf55",emissive:1}));
    for(let j=0;j<12;j++)flames.push(add(root,tongue,(j-5.5)*.14,.172,-2.804));
    if(!lite)for(let j=0;j<11;j++)sparks.push(add(root,ember));
    const meal=add(root,null,-.892,.94,-3.185),bowl=[];
    bowl.push(drum(0,0,0,.234,.024,gold),M.lathe({segments:16,profile:[[.104,.02],[.196,.144],[.19,.163],[.17,.163],[.155,.128]],color:cream,emissive:.6}),
      drum(0,.13,0,.171,.023,"#b93b13"),beam(.07,.145,.019,.23,.347,.015,.025,gold));
    for(let j=0;j<11;j++)bowl.push(box(Math.sin(j*4)*.103,.158,Math.cos(j*3)*.098,.034,.025,.029,j%2?"#699734":fire));
    add(meal,mesh(...bowl));
    const tea=add(meal,mesh(drum(0,0,0,.115,.017,cream),drum(0,.017,0,.08,.135,cream),
      drum(0,.153,0,.068,.003,wood),ring(.081,.091,0,.044,.009,gold)),.36,0,0);
    const bill=add(meal,null,.38,.144,0,.1);
    board(bill,0,0,0,0,.263,.262,"IOU","2 AT DAWN");
    const steam=[];
    for(let j=0;j<3;j++)steam.push(add(meal,glow));
    return (time,braking,calm,supper)=>{
      const t=calm?0:time;
      meal.visible=supper>=7;tea.visible=supper===8;bill.visible=supper===7;
      if(meal.visible)for(let j=0;j<steam.length;j++){
        const u=(t*.62+j/3)%1,n=steam[j];
        n.position.x=.042*Math.sin(8*u+j);n.position.y=.205+.44*u;
        n.scale.x=.067+u*.042;n.scale.y=.177;n.glow=1-u;
      }
      for(let j=0;j<flames.length;j++){
        const f=flames[j];
        f.scale.y=.64+.16*Math.sin(t*7+j*6.7)+.14*Math.cos(t*13+j*3.5)+.19*braking;
        f.rotation.z=.069*Math.sin(t*4+j);
      }
      for(let j=0;j<sparks.length;j++){
        const u=(t*.91+j*.618)%1,n=sparks[j];
        n.visible=!calm;n.position.x=.797*Math.sin(j*4.27)+u*.12;n.position.y=.182+u*.56;
        n.position.z=-2.733;n.glow=1-u*u;
      }
    };
  };
  const E=BL.pokerExhibits;
  const build=function* (parent,lite,stamps){
    const root=add(parent,null,cab),coaches=[],exhibits=[],guests=[];
    root.visible=false;
    const {carpet,spill,medal,floorPanel}=BL.pokerRailway;
    const runner=carpet(2.64,5),glow=spill(2.2,2.2),halo=spill(3.2,2.3);
    const needles=[],dial=panel(.73,.73,192,192,c=>{
      c.translate(96,96);
      for(const [radius,color] of [[96,copper],[90,gold],[83,iron],[76,cream]]){
        c.fillStyle=color;c.beginPath();c.arc(0,0,radius,0,2*pi);c.fill();
      }
      c.rotate(-2.32);
      for(let k=0;k<21;k++){
        c.fillStyle=k>15?red:iron;c.fillRect(-2,-72,4,k%5?9:20);c.rotate(.232);
      }
      c.rotate(-2.552);c.fillStyle=iron;c.font="bold 21px Georgia,serif";c.textAlign="center";c.fillText("PSI",0,42);
    },true);
    const needle=mesh(box(0,.085,0,.022,.28,.026,red),box(0,0,0,.065,.065,.037,iron));
    const brass=[];
    for(const s of [-1,1]){
      for(let j=0;j<3;j++){
        const x=s*(1.75+j*.27);
        brass.push(beam(x,.1,-4.61,x,2.4+j*.27,-4.61,.145,copper),beam(x,2.4+j*.27,-4.61,s*2.91,2.4+j*.27,-4.61,.145,gold));
        for(const y of [.42,1.65,2.31])brass.push(box(x,y,-4.61,.205,.094,.207,gold));
      }
      brass.push(box(s*1.31,1.1,-4.22,.12,2.2,.14,copper),box(s*1.31,1.36,-4.21,.23,.62,.18,fire,1));
    }
    for(let j=-1;j<=1;j++){
      add(root,dial,j*.84,1.68,-4.13);
      needles.push(add(root,needle,j*.84,1.68,-4.08));
    }
    brass.push(box(0,1.54,-4.43,2.59,1,.52,iron),box(0,2.07,-4.42,2.76,.082,.65,gold),
      box(0,.92,-2.84,2.53,.077,.125,gold),box(0,.46,-2.847,1.79,.64,.079,fire,1));
    for(let j=-6;j<=6;j++)brass.push(box(j*.14,.46,-2.79,.061,.72,.08,iron));
    add(root,mesh(...brass));add(root,halo,0,.49,-2.73);
    yield;
    const cabDetail=add(root,null),stoke=firebox(cabDetail,glow,lite);yield;
    const brake=add(root,mesh(box(0,.53,0,.1,1.06,.1,gold),box(0,1.06,0,.67,.22,.24,red,1)),0,.66,-3.13);
    const gauge=board(root,0,2.55,-4.77,0,3.91,1,"EMERGENCY BRAKE","PULL TO STOP THE TRAIN");
    yield;
    const driver=yield* clerk(root,-1.96,0,-3.71,.49,0);yield;
    const clock=board(root,0,3.24,4.79,pi,4.68,.62,chapters[0]);
    const echo=board(root,0,2.91,124.78,pi,4.2,.79,"NEXT CAR","INTEREST DUE");
    yield;
    const archiveRoom=add(root,null);
    const accountant=yield* clerk(archiveRoom,1.99,0,123.49,pi+.24,12),keeper=accountant.root;yield;
    const vault=yield* archive(archiveRoom,glow),genesis=vault.desk;
    keeper.visible=false;
    const benches=mesh(box(0,.47,0,.91,.21,1.83,red),box(0,.23,0,.74,.47,1.64,wood),
      box(.4,.97,0,.19,1.08,1.83,red),box(.4,1.51,0,.23,.07,1.88,gold));
    const upholstery=[];
    for(let j=-3;j<=3;j++){
      upholstery.push(box(.296,1,j*.244,.04,.89,.226,"#7f2632"),box(.266,1.08,j*.244,.041,.048,.048,gold));
    }
    for(const s of [-1,1])upholstery.push(box(0,.66,s*.91,.96,.127,.062,gold),box(0,.55,s*.91,.88,.18,.097,wood));
    const piping=mesh(...upholstery);
    const fixtures=[],curves=[];
    for(const s of [-1,1]){
      fixtures.push(box(s*2.36,3.47,0,.83,.44,9.9,wood),box(s*1.94,3.28,0,.088,.115,10,gold),
        box(s*1.46,3.74,0,.07,.075,10,gold),box(s*2.24,3.18,0,.59,.066,9.9,cream,1));
      for(let j=0;j<8;j++){
        const a=j*pi/16,b=a+pi/16;
        curves.push(beam(s*(1.33+.54*(1-Math.cos(a))),2.28+.58*Math.sin(a),-4.76,
          s*(1.33+.54*(1-Math.cos(b))),2.28+.58*Math.sin(b),-4.76,.093,gold));
      }
      for(let j=-1;j<=1;j++){
        if(s<0 && j===0)continue;
        const z=j*2.39;
        fixtures.push(box(s*2.69,2,z,.29,2.21,.24,wood),box(s*2.52,1.97,z,.061,2.06,.044,gold),
          box(s*2.67,2.95,z,.46,.19,.48,gold),box(s*2.67,1,z,.43,.15,.42,copper));
      }
    }
    const finery=mesh(...fixtures),arches=mesh(...curves);
    const {dress,pendant}=yield* outfitting();
    yield;
    const clockFace=medal(.88,true);
    yield;
    const kit={frame:E.casework(),face:clockFace,hand:needle,gear:E.cog(.464,16),seal:mesh(
      ring(0,0,0,.122,.024,gold),M.turnedZ(box(0,0,0,.148,.148,.055,glass,1),pi/4))};
    yield;
    for(let i=0;i<cars.length;i++){
      const z=i*10,car=add(root,null,0,0,z),accent=E.palette[i],p=[];
      coaches.push(car);dress(car,i);
      add(car,finery);if(i)add(car,arches);
      for(const z of [-2.5,2.5]){
        floorPanel(car,runner,0,.035,z);
        const x=z<0?-1.62:1.62;
        add(car,pendant,x,3.11,z);
        if(!lite){
          add(car,glow,x,3.19,z+.35);add(car,glow,x,3.19,z-.35,pi);
          floorPanel(car,halo,0,.044,z);
        }
      }
      p.push(box(0,-.13,0,6,.26,10,wood),box(0,3.91,0,6,.2,10,accent),
        box(0,.012,0,2.84,.024,10,red),box(0,3.72,0,.047,.044,9.94,gold,.81));
      for(const s of [-1,1]){
        p.push(box(1.35*s,.029,0,.05,.01,10,gold),box(s*2.94,.47,0,.16,.94,10,accent),
          box(s*2.94,3.43,0,.16,.84,10,accent),box(s*2.85,.95,0,.26,.09,10,gold),
          box(s*2.78,3.1,0,.37,.17,10,copper),box(s*2.18,1.68,-4.93,1.63,3.36,.14,wood),
          box(s*(i?1.39:2.54),1.61,-4.82,.1,3.22,.11,gold));
        for(let j=-2;j<=2;j++)if(s>0 || j)p.push(box(s*2.87,2,j*2.39,.19,2,.12,copper));
      }
      p.push(box(0,3.35,-4.93,6,.93,.14,wood));
      if(!i || i===12)p.push(box(0,1.89,i?4.94:-4.94,6,3.8,.15,blue));
      if(i){
        board(car,0,3.35,-4.84,0,4,.69,"BACK  /  "+cars[i-1].toUpperCase());
        board(car,0,3.35,-5.02,pi,4,.69,i+"  /  "+cars[i].toUpperCase());
      }
      add(car,benches,2.28,0,-1.18);add(car,piping,2.28,0,-1.18);
      if(!i){
        p.push(box(0,.47,-3.57,2.43,.94,1.39,iron),box(0,1.15,-4.24,2.3,.44,.2,copper));
        board(car,-2.41,2,0,pi/2,2.42,.69,"WHISTLE");
      }else{
        if(i<12){
          const exhibit=exhibits[i]=E.fit(car,i,kit),punched=!!(stamps&(1<<(i-1)));
          exhibit.set(punched?E.cases[i][5]:E.start(i),punched);
          if(i===9 || i===7 || i===10){
            yield;
            guests[i]=yield* clerk(car,2.25,0,3.14,-pi/2,i);
          }
          yield;
        }
      }
      add(car,mesh(...p));yield;
    }
    const vista=yield* shoreline(root,lite);
    // The final carriage opens its own rose when every machine has been signed.
    const crown=add(root,null,0,1.45,124.48,pi);
    crown.scale.x=crown.scale.y=crown.scale.z=.76;
    add(crown,medal(2.24));
    const orbit=add(crown,null);
    for(let j=0;j<11;j++){
      const a=2*pi*j/11;
      add(orbit,kit.seal,1.29*Math.cos(a),1.29*Math.sin(a),.045);
    }
    crown.visible=false;
    const reveal=()=>{
      crown.visible=true;echo("NIGHT SERVICE","ELEVEN PUNCHES");
    };
    if(stamps===E.sealMask)reveal();
    const draw=(p,distance,chapter,braking,calm,height,dt,elapsed,speaker,supper,opening)=>{
      archiveRoom.visible=p.z>89;
      if(archiveRoom.visible)vault.update(dt,elapsed,opening || genesis.visible,calm);
      if(crown.visible)orbit.rotation.z=distance*.047;
      for(let j=0;j<3;j++)needles[j].rotation.z=1.12-j*.79-braking*1.45+.12*Math.sin(distance+j);
      for(let j=0;j<coaches.length;j++){
        const dz=Math.abs(p.z-j*10);
        coaches[j].visible=dz<31;
        if(dz<13 && guests[j])guests[j].pose(elapsed,calm,speaker===j,0,Math.atan((p.z-j*10-3.14)*.21)*.48);
        if(dz<13 && exhibits[j])exhibits[j].update(dt,distance*.24,height,calm);
      }
      vista(p,distance,chapter,elapsed,calm);
      cabDetail.visible=driver.root.visible=p.z<16;
      if(driver.root.visible)stoke(elapsed,braking,calm,supper);
      if(driver.root.visible)driver.pose(elapsed,calm,speaker===0,braking,-.077);
      if(keeper.visible && p.z>106)accountant.pose(elapsed,calm,speaker===12);
      brake.rotation.x=braking*1.42;
    };
    return {root,draw,reveal,exhibits,gauge,clock,echo,keeper,genesis};
  };
  BL.pokerCarriages={build,chapters};
})();
