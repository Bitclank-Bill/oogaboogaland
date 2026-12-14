// A cutaway dilution refrigerator. Dimensions here describe the enlarged exhibit.
// One radial loom repeats around the plates. The 100 lamps double as a shot counter.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,tau=Math.PI*2;
  const brass="#edac53",copper="#bc5c2e",gold="#ffe598",dark="#512b25",cyan="#69faff";
  const steps=[[0,3.2,.28],[.63,2.92,.38],[2.19,2.48,.32],[3.77,2.08,.3],
    [5.23,1.73,.26],[6.71,1.38,.32],[7.38,.81,.24]];
  const pack=(parts,metal=.46)=>{
    const g=M.merge(...parts);
    g.tintedMetal=metal;g.castShadow=false;
    return BL.pokerMarble.staticMesh(g);
  };
  const box=(x,y,z,w,h,d,color,emissive)=>M.box({w,h,d,color,emissive,offset:{x,y,z}});
  const buildSteps=function* (add,lite,slice,cx,top,lower,upper,rx,rz){
    const plates=[],loom=[],pulses=[],segments=lite?28:72;
    const crown=top-7.5,stretch=1.58,wide=1.44,rig=[];
    for(let j=0;j<12;j++){
      const a=j*tau/12,point=(r,h)=>[r*Math.cos(a),h,r*Math.sin(a)];
      rig.push(M.beam(...point(6.65,0),...point(4.32,-7.5),.18,brass,.51),
        M.beam(...point(3.2,0),...point(3.2,-7.5),.13,copper,.51),
        M.beam(...point(3.33,0),...point(3.33,-7.5),.05,cyan,.93));
    }
    for(const h of [-1,-3.8,-6.6])for(const r of [3.21,6.65+h*.31])
      rig.push(M.moved(M.torus(r,.093,h===-3.8?cyan:gold,.77,segments,5),0,h,0));
    add(pack(rig),cx,top);
    const hang=(g,a=0)=>{
      const node=add(g,cx,crown,0,a,wide,wide);node.scale.y=stretch;return node;
    };
    for(let i=0;i<steps.length;i++){
      const [depth,r,h]=steps[i],y=-depth;
      plates.push(M.lathe({segments,profile:[[0,y-h],[r-.08,y-h],[r,y-h+.055],[r,y-h+.095],
        [r-.025,y-h+.12],[r-.025,y-.07],[r,y-.05],[r-.05,y],[0,y]],
        color:t=>t<.11?"#6b3323":t<.28?gold:t<.43?dark:t<.7?copper:brass,emissive:.36}));
      const light=hang(pack([M.moved(M.torus(r-.014,.024,cyan,1,segments,5),0,y-.092,0)],0));
      light.visible=false;pulses.push(light);
      if(i===0)continue;
      const [prev,r0,h0]=steps[i-1],a=-prev-h0,b=y,d=a-b;
      const rod=r*.61;
      loom.push(M.beam(rod,a,0,rod,b,0,.09,brass,.5));
      for(const v of [a-.046,b+.046])loom.push(box(rod,v,0,.15,.09,.15,gold,.51));
      // Independent return bends leave daylight between the wire bundles.
      const wires=lite?3:6;
      for(let j=0;j<wires;j++){
        const u=j/(wires-1)-.5,z=u*r*.32,x=r*.88,X=r0*.88,bend=d*(.16+.11*Math.cos(j*1.4));
        const colour=j===1?"#5adbdc":j%2?gold:"#e7894b",count=lite?3:8;
        let last=[X,a,z];
        for(let k=1;k<=count;k++){
          const t=k/count,s=t*t*(3-2*t),p=[X+(x-X)*s+bend*Math.sin(t*Math.PI),a-d*t,z+.09*Math.sin(t*tau)*d];
          loom.push(M.beam(...last,...p,j===1?.039:.028,colour,j===1?.94:.48));
          last=p;
        }
        const size=Math.min(.069,r*.045),len=Math.min(.19+j%2*.095,d*.28);
        loom.push(box(x,b+len/2,z,size,len,size,j%2?"#e4eff1":brass,.56),
          box(x,b+len,z,size*1.1,.036,size*1.1,dark,.45));
      }
      // Three concentric turns of exposed copper around the central spindle.
      plates.push(M.lathe({segments:16,profile:[[.22,b],[.22,a]],color:dark,emissive:.34}));
      if(!lite)for(let j=1;j<=3;j++)plates.push(M.moved(M.torus(.255,.043,brass,.65,24,5),0,b+d*j/4,0));
      yield* BL.buildTasks.pause(slice);
    }
    // The last board is visible edge-on from the gallery and face-on from below.
    plates.push(box(0,-7.72,0,1.04,.2,1.04,brass,.65),box(0,-7.896,0,.90,.192,.90,"#087d9c",.94));
    for(let j=-3;j<=3;j++){
      for(const sign of [-1,1]){
        plates.push(box(j*.115,-7.9,sign*.452,.068,.15,.024,cyan,1),
          box(sign*.452,-7.9,j*.115,.024,.15,.068,cyan,1));
      }
      for(let k=-3;k<=3;k++)plates.push(box(j*.115,-7.996,k*.115,.092,.008,.092,(k+j)%2?cyan:"#a4fff7",1));
    }
    hang(pack(plates));
    const cable=pack(loom,.35),bundles=lite?9:14;
    for(let i=0;i<bundles;i++)hang(cable,tau*i/bundles);
    yield* BL.buildTasks.pause(slice);
    // A three-axis qubit instrument floats just below the mixing chamber.
    const shell=pack([M.torus(.94,.019,cyan,.98,48,4),
      M.turnedX(M.torus(.94,.013,gold,.98,48,4),tau/4),
      M.turnedZ(M.torus(.94,.013,cyan,.98,48,4),tau/4)],0);
    const globe=add(shell,cx,lower+4.19);
    globe.rotation.z=.54;
    const vector=add(pack([M.beam(0,0,0,0,.98,0,.044,gold,.92),
      M.moved(M.lathe({segments:12,profile:[[0,-.12],[.11,-.04],[.11,.04],[0,.12]],color:gold,emissive:1}),0,.94,0)],0),cx,lower+4.19);
    const shades=["#376478",cyan,"#ff9c3c"].map((c,i)=>pack([
      box(0,0,6.03,.312,.014,.16,c,i?1:.55),
      box(0,crown-lower-6.97*stretch,1.4*wide,.094,.16,.065,c,i?1:.55)
    ],0));
    const lamps=[];
    for(let i=0;i<100;i++)lamps.push(add(shades[0],cx,lower+.018,0,Math.PI+i*tau/100));
    add(pack([box(0,0,0,2.3,.024,1,brass,.54),box(0,.012,0,2.2,.016,.9,"#113044",.43)]),cx,lower+.013,-7.5);
    const plaque=BL.poolModels.carve("QUANTUM",{cell:.068,joined:true,color:cyan,emissive:.93}).geometry;
    const {min,max}=BL.scene.boundsOf(plaque);
    M.moved(plaque,-(min[0]+max[0])/2,-(min[1]+max[1])/2,-min[2]);
    const label=add(pack([plaque],0),cx,lower+.035,-7.5,Math.PI);
    label.rotation.x=-Math.PI/2;label.scale.z=.09;
    // Act is also available looking down through the rail or standing below the chip.
    const near=(x,y,z)=>Math.abs(y-lower)<.65 ? Math.hypot(x-cx,z)<=8.9 :
      Math.abs(y-upper)<.65 && Math.hypot((x-cx)/rx,z/rz)<1.24;
    const panel=document.getElementById("den-quantum"),find=s=>panel.querySelector(s);
    const gates=panel.querySelectorAll("[data-gates]"),zeros=find("[data-zeros]"),ones=find("[data-ones]"),note=find("[data-result]");
    let pilot=null,n=1,pulse=-1,turn=0;
    const select=count=>{
      n=count;
      for(const button of gates)button.setAttribute("aria-pressed",+button.dataset.gates===n);
      zeros.textContent="0 → —";ones.textContent="1 → —";
      note.textContent=n===1?"|0⟩ → H → Measure. Expect about half of each reading.":"|0⟩ → H → H → Measure. Expect all zeros.";
      for(const lamp of lamps)lamp.geometry=shades[0];
      pulse=-1;
      for(const ring of pulses)ring.visible=false;
    };
    const measure=()=>{
      // Identical preparation on each shot. Compute the two real amplitudes once.
      let a=1,b=0;
      for(let i=0;i<n;i++){
        const next=(a+b)*Math.SQRT1_2;
        b=(a-b)*Math.SQRT1_2;a=next;
      }
      let count=0;
      const cut=Math.round(b*b*65536);
      for(let i=0;i<100;i++)if(BL.math.randomInt(65536)<cut)count++;
      for(let i=0;i<100;i++)lamps[i].geometry=shades[i<100-count?1:2];
      zeros.textContent="0 → "+(100-count);ones.textContent="1 → "+count;
      note.textContent=n===1?"One H makes 0 and 1 equally likely. The split varies. Try two gates before measuring.":
        "The second H cancels the amplitude for 1. With no measurement between gates, every trial returns to 0.";
      pulse=0;
    };
    const click=e=>{
      const button=e.target.closest("button");
      if(!button)return;
      if(button.dataset.gates)select(+button.dataset.gates);
      else if(button.hasAttribute("data-measure"))measure();
      else if(button.hasAttribute("data-topic"))find("[data-answer]").textContent=[
        "Signatures use secret keys. A sufficiently powerful future quantum computer could threaten today’s signatures where public keys are known. This one-qubit simulation cannot.",
        "Mining searches for a low header hash. Quantum search could speed up guesses, but every block must still satisfy the target and all other rules.",
        "New signature schemes would need review, adoption and a plan to move funds. A second H gate only changes our experiment."
      ][+button.dataset.topic];
      else panel.close();
    };
    const key=e=>{
      if(e.key==="Escape"){e.preventDefault();panel.close();}
      e.stopPropagation();
    };
    const release=()=>{
      panel.removeEventListener("keydown",key);
      panel.removeEventListener("click",click);panel.removeEventListener("close",release);
      if(pilot)pilot.setMenuOpen(false,false);
      pilot=null;
    };
    const use=(p,x,y,z)=>{
      if(!near(x,y,z))return false;
      if(panel.open)return true;
      pilot=p;pilot.controls.reset();pilot.setMenuOpen(true,false);
      panel.addEventListener("keydown",key);panel.addEventListener("click",click);panel.addEventListener("close",release);
      select(1);panel.showModal();return true;
    };
    const update=(dt,calm)=>{
      if(!calm)turn+=dt*.21;
      globe.rotation.y=turn;vector.rotation.y=turn;
      vector.rotation.z=n===1?tau/4:0;
      if(pulse<0)return;
      pulse=calm?2:pulse+dt;
      for(let i=0;i<pulses.length;i++)pulses[i].visible=pulse>=i*.16 && pulse<i*.16+.32;
      if(pulse>1.4)pulse=-1;
    };
    const close=()=>{if(panel.open)panel.close();};
    return {near,use,update,close,get open(){return panel.open;},dispose(){close();release();}};
  };
  BL.pokerQuantum=Object.freeze({buildSteps});
})();
