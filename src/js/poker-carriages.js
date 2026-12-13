// Build the aisle on first boarding. Moving the scenery around a fixed coach keeps
// passengers in the room's normal coordinate system, including occupied cushions.
(() => {
  "use strict";
  const BL=window.BL, M=BL.models, pi=Math.PI;
  const {cars,cab,add,board,mesh,clerk,beam,box,ring,drum,iron,blue,copper,gold,wood,red,glass,fire,cream}=BL.pokerRailway;
  const chapters=["Gold Mountain","1971 · The gold window closes","The great expansion","3 January 2009 · Genesis","Around 2140 · A fee market"];

  const E=BL.pokerExhibits;
  const build=function* (parent,lite,stamps){
    const root=add(parent,null,cab),coaches=[],exhibits=[],hills=[],views=[],guests=[];
    root.visible=false;
    const {carpet,spill,medal,floorPanel,panel}=BL.pokerRailway;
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
    const brake=add(root,mesh(box(0,.53,0,.1,1.06,.1,gold),box(0,1.06,0,.67,.22,.24,red,1)),0,.66,-3.13);
    const gauge=board(root,0,2.55,-4.77,0,3.91,1,"EMERGENCY BRAKE","PULL TO STOP THE TRAIN");
    const driver=clerk(root,-1.86,0,-3.81,.62,true);
    const clock=board(root,0,3.24,4.79,pi,4.68,.62,chapters[0]);
    const echo=board(root,0,2.91,124.78,pi,4.2,.79,"NEXT CAR","INTEREST DUE");
    const keeper=clerk(root,1.73,0,123.46,pi);
    const genesis=add(root,null,0,0,120);
    add(genesis,mesh(box(0,.5,3.22,2.84,.97,.93,wood),box(0,1.46,3.24,1.34,1.03,.58,iron),
      box(.85,1.12,3.01,.22,.32,.23,cream),box(-.73,1.01,2.91,.59,.044,.43,cream)));
    board(genesis,0,1.49,2.94,pi,1.16,.85,"BLOCK 0","03 / JAN / 2009",fire);
    genesis.visible=keeper.visible=false;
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
    const finery=mesh(...fixtures),arches=mesh(...curves),pendant=mesh(drum(0,0,0,.26,.33,cream,1),drum(0,-.043,0,.3,.06,gold),
      drum(0,.33,0,.33,.08,copper),drum(0,.41,0,.068,.39,gold),drum(0,-.12,0,.095,.081,copper));
    const clockFace=medal(.88,true);
    yield;
    const kit={frame:E.casework(),face:clockFace,hand:needle,gear:E.cog(.464,16),seal:mesh(
      ring(0,0,0,.122,.024,gold),M.turnedZ(box(0,0,0,.148,.148,.055,glass,1),pi/4))};
    yield;
    for(let i=0;i<cars.length;i++){
      const z=i*10,car=add(root,null,0,0,z),accent=E.palette[i],p=[];
      coaches.push(car);
      add(car,finery);if(i)add(car,arches);
      for(const z of [-2.5,2.5]){
        floorPanel(car,runner,0,.035,z);
        const x=z<0?-1.28:1.28;
        add(car,pendant,x,3.04,z);
        if(!lite){
          add(car,glow,x,3.19,z+.35);add(car,glow,x,3.19,z-.35,pi);
          floorPanel(car,halo,0,.044,z);
        }
      }
      p.push(box(0,-.13,0,6,.26,10,wood),box(0,3.91,0,6,.2,10,accent),
        box(0,.012,0,2.84,.024,10,red),box(0,3.72,0,.21,.12,9.94,cream,.93));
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
          if(i===9 || i===7 || i===10)guests.push(clerk(car,2.04,0,3.14,-pi/2));
          yield;
        }else{
          p.push(box(-2.22,.63,0,.84,1.26,1.32,wood),box(-2.22,1.31,0,.96,.11,1.47,gold),
            box(-2.22,1.69,0,.74,.66,1.07,copper),box(-2.22,1.76,0,.76,.08,1.11,gold));
          for(const z of [-.39,.39])p.push(box(-2.22,1.69,z,.767,.687,.093,wood),box(-1.82,1.74,z,.065,.16,.13,gold));
          board(car,-1.82,1.76,0,pi/2,.63,.31,"6102");
        }
      }
      add(car,mesh(...p));yield;
    }
    // Two speeds of scenery, wrapped outside the view. Each chapter has its own
    // skyline and its own small foreground machine, visible through both windows.
    for(let i=0;i<5;i++){
      const p=[box(0,-.84,0,7,.88,12,iron)];
      if(i===0){
        for(let j=0;j<8;j++)p.push(box(0,.31*j,0,2.72-j*.26,.3,1.91,gold,.8));
        p.push(beam(0,0,-4,0,5,-4,.31,wood),beam(0,0,4,0,5,4,.31,wood),box(0,5,0,.43,.45,9,wood));
      }else if(i===1){
        for(const s of [-1,1])p.push(M.turnedY(ring(s*2.07,1.6,0,1.59,.25,gold),pi/2));
        p.push(box(0,1.7,0,.45,4,.18,red));
      }else if(i===2){
        for(let j=0;j<6;j++)p.push(box(0,j*.46,j*1.53-4,1.81,1+j,.98,cream),box(0,j*.46,j*1.53-4,1.85,1+j,.2,red));
      }else if(i===3){
        p.push(box(0,.44,0,2,.92,3.14,wood),box(0,1.71,0,1.4,1.62,2.4,iron),box(0,1.77,0,1.47,1.1,1.99,fire,1));
      }else{
        for(let j=-2;j<=2;j++)p.push(M.moved(M.lathe({profile:[[.72,0],[.6,2],[.01,4-j%2]],segments:5,color:glass,emissive:.89}),0,0,j*1.41));
      }
      views.push(mesh(...p));yield;
    }
    const forest=[],trees=[],rand=BL.math.mulberry32(2140);
    for(let j=0;j<5;j++){
      const x=rand()*2,z=j*3.5,h=2.8+rand()*4;
      trees.push(drum(x,-2,z,.13,2.4,wood,.3,6),
        M.moved(M.lathe({profile:[[1.55,-.78],[.59,h*.43],[1.18,h*.36],[.38,h*.74],[.69,h*.67],[0,h]],
          segments:7,color:j%2?"#22515b":"#1a3d4c",emissive:.36}),x,0,z));
    }
    const firs=mesh(...trees);
    yield;
    for(const s of [-1,1]){
      for(let j=0;j<5;j++)forest.push(add(root,firs,s*15,0,0));
      for(let i=0;i<(lite?5:8);i++)hills.push(add(root,views[0],s*9,0,0));
      const ridge=[];
      for(let i=0;i<22;i++){
        const z=i*9-32,h=9+7*Math.sin(i*4);
        const peak=7+h*.7;
        ridge.push(box(s*31,0,z,3,44,9.05,"#233748"),box(s*16,-8,z,12,13,9.04,"#253441"),
          M.moved(M.lathe({profile:[[9,-2],[4,peak*.68],[.35,peak]],segments:7,color:"#445a75",emissive:.52}),s*24,0,z),
          M.moved(M.lathe({profile:[[4.04,peak*.68],[.35,peak+.05]],segments:7,color:"#c0d8de",emissive:.61}),s*24,0,z));
      }
      add(root,mesh(...ridge));yield;
    }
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
    const draw=(p,distance,chapter,braking,calm,height,dt)=>{
      if(crown.visible)orbit.rotation.z=distance*.047;
      for(let j=0;j<3;j++)needles[j].rotation.z=1.12-j*.79-braking*1.45+.12*Math.sin(distance+j);
      for(let j=0;j<coaches.length;j++){
        const dz=Math.abs(p.z-j*10);
        coaches[j].visible=dz<31;
        if(dz<13 && exhibits[j])exhibits[j].update(dt,distance*.24,height,calm);
      }
      for(let j=0;j<forest.length;j++)forest[j].position.z=p.z-49+((distance*.57-p.z+270+j*18)%90);
      for(let j=0;j<hills.length;j++){
        const h=hills[j];h.geometry=views[chapter];
        h.position.z=p.z-6*hills.length+((distance-p.z+288+j*24)%(24*hills.length/2));
      }
      for(let j=0;j<guests.length;j++)guests[j].rotation.z=calm?0:Math.sin(distance+j)*.15;
      brake.rotation.x=braking*1.42;driver.rotation.z=braking*.48;
    };
    return {root,draw,reveal,exhibits,gauge,clock,echo,keeper,genesis};
  };
  BL.pokerCarriages={build,chapters};
})();
