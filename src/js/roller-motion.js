// Time-parametric cabin and recovery poses. Only the room creates trips and encounters.
(() => {
  "use strict";
  const BL=globalThis.BL=globalThis.BL || {};
  // The deck's floor, level with the casino's cornice; a caught Ooga is tossed `toss` metres over the straight line
  // from the deck's ledge to the roof pane, up over the end of the hall's glass roof and down through it.
  const height=9.9,toss=11,board=3000,doors=1000,travel=5500,exit=1300;
  const gateReach=210,gatePull=1250;
  const createTrip=(from,to,start,boarding)=>{
    // close starts the final door interval. On ascent it ends as the guard finishes the pull.
    const close=start+(boarding?(from===0?gateReach+gatePull-doors:board):0);
    const arrive=close+doors+travel+doors;
    return {from,to,start,close,arrive,end:arrive+exit,riders:[]};
  };
  const canBoard=(trip,floor,now)=>trip.from===floor && now<trip.close-(floor===0?0:950);
  const clamp=t=>Math.max(0,Math.min(1,t));
  const ease=t=>{t=clamp(t);return t*t*(3-2*t);};
  const mix=(a,b,t)=>a+(b-a)*t;
  // Idle patrols walk the deck's outer aisles upright on the shared clock, round and round, stopping a while now and then
  // to look out (`LOOP`: each corner or stop, how long it stops there in ms and which way it faces meanwhile), the two
  // guards half a lap apart. A guard back from a chase (the room's `resume`: `back`, when it set off, and `ax`, `az`, the
  // loop's point it walks to, along its aisle and then its cross aisle) picks the loop up there (`phase`). The room
  // samples the same path once when pursuit starts.
  const {lanes,centerX,crossAisles}=BL.pokerTreasuryLayout.deck;
  const [backAisle,,frontAisle]=crossAisles;
  const WALK=.0011,LOOP=[[lanes[0],frontAisle,0,NaN],[centerX,frontAisle,7000,0],[lanes[4],frontAisle,0,NaN],[lanes[4],backAisle,6000,Math.PI/2],[lanes[0],backAisle,0,NaN]];
  const legs=[];let PERIOD=0;
  for(let i=0;i<LOOP.length;i++){
    const [x,z,hold,face]=LOOP[i],[nx,nz]=LOOP[(i+1)%LOOP.length],walk=Math.hypot(nx-x,nz-z)/WALK;
    legs.push({x,z,hold,face,nx,nz,at:PERIOD,walk});PERIOD+=hold+walk;
  }
  const loopAt=(t,out)=>{
    t=(t%PERIOD+PERIOD)%PERIOD;
    for(const l of legs){
      if(t<l.at+l.hold){out.x=l.x;out.z=l.z;out.moving=false;out.face=l.face;return out;}
      if(t<l.at+l.hold+l.walk){
        const k=(t-l.at-l.hold)/l.walk;
        out.x=mix(l.x,l.nx,k);out.z=mix(l.z,l.nz,k);out.moving=true;out.face=Math.atan2(l.nx-l.x,l.nz-l.z);return out;
      }
    }
    return out;
  };
  // When in the loop a guard walks on from (x, z), a point on it.
  const loopTime=(x,z)=>{
    let best=Infinity,time=0;
    for(const l of legs){
      const dx=l.nx-l.x,dz=l.nz-l.z,k=clamp(((x-l.x)*dx+(z-l.z)*dz)/(dx*dx+dz*dz)),d=Math.hypot(l.x+dx*k-x,l.z+dz*k-z);
      if(d<best){best=d;time=l.at+l.hold+k*l.walk;}
    }
    return time;
  };
  const SPOT={x:0,z:0,moving:false,face:NaN};
  const patrol=(guard,index,now,out=SPOT)=>{
    if(!guard.patrol){out.x=guard.x;out.z=guard.z;out.moving=false;out.face=NaN;return out;}
    if(guard.back){
      const d1=Math.abs(guard.ax-guard.x),d2=Math.abs(guard.az-guard.z),k=(now-guard.back)*WALK;
      if(k<d1+d2){
        out.moving=true;
        if(k<d1){out.x=mix(guard.x,guard.ax,k/d1);out.z=guard.z;out.face=Math.atan2(guard.ax-guard.x,0);}
        else{out.x=guard.ax;out.z=mix(guard.z,guard.az,(k-d1)/d2);out.face=Math.atan2(0,guard.az-guard.z);}
        return out;
      }
    }
    return loopAt(now-(guard.phase ?? -index*PERIOD/2),out);
  };
  const cabin=(trip,now,out)=>{
    const moving=now-trip.close-doors,progress=ease(moving/travel);
    out.y=mix(trip.from,trip.to,progress);
    out.open=1-ease((now-trip.close)/doors)+ease((moving-travel)/doors);
    // The casino guard starts on the departure command, including the boarding window for fellow riders.
    const start=trip.start ?? trip.riders?.[0]?.start ?? trip.close;
    const elapsed=now-start,reach=gateReach,pull=Math.min(gatePull,trip.close+doors-start-reach);
    out.gate=trip.from===0?1-ease((elapsed-reach)/pull):out.y===0?out.open:0;
    out.grab=trip.from===0?ease(elapsed/reach)*(1-ease((elapsed-reach-pull)/460)):0;
    // On the terrace the loose clip travels from the side keeper to the receiving post before descent.
    // On ascent the guard waits for the car to reach deck height before unhooking it.
    const departing=trip.from===height,ropeTime=departing?elapsed:moving-travel;
    const ropePull=departing?Math.min(2400,trip.close+doors-start-reach):1450;
    const sweep=ease((ropeTime-reach)/ropePull);
    out.ropeClosed=departing?sweep:1-sweep;
    out.ropeGrip=ease(ropeTime/reach)*(1-ease((ropeTime-reach-ropePull)/380));
    // Walk to the far clip ahead of arrival, or return to the keeper after letting go.
    out.ropeWalk=departing?sweep*(1-ease((ropeTime-reach-ropePull-380)/1800)):
      (1-sweep)*ease((ropeTime+1800)/1800);
    out.phase=now<trip.close?"boarding":moving<0?"closing":moving<travel?"travel":moving<travel+doors?"opening":"exiting";
    return out;
  };
  const postX=BL.pokerTreasuryLayout.lift.half-.38;
  const stanchion=Object.freeze({x:postX,z:-BL.pokerTreasuryLayout.lift.half-.36,span:2*postX,hook:1.05});
  const ropeClear=(dx,dz,r,closed)=>{
    const {x,z,span}=stanchion;
    if(Math.abs(dz-z)>r+.20 || dx<x-span-r-.20 || dx>x+r+.24)return true;
    const px=dx-x,pz=dz-z;
    const end=.072-span*closed,nearest=Math.max(Math.min(-.072,end),Math.min(Math.max(-.072,end),px));
    return Math.hypot(px-nearest,pz)>r+.04 && Math.hypot(px,pz)>r+.19 && Math.hypot(px+span,pz)>r+.17;
  };
  const walking=(trip,p,now)=>now>=p.start+900 && now<trip.end;
  // The handrails and doors bound the walking floor. Keep the operator's corner clear.
  const operator=Object.freeze({x:1.50,z:0,controlX:1.26,controlZ:-.74}),gateEdge=1.12;
  // Sweep the body's width through the fixed ice and the folding gate, in either direction.
  const frontClear=(ax,az,bx,bz,y,h,r,gate)=>{
    const L=BL.pokerTreasuryLayout.lift,front=L.z+L.half,near=front-L.thickness-r,far=front+r;
    if(y>=height || y+h<=0 || Math.max(az,bz)<near || Math.min(az,bz)>far)return true;
    const dz=bz-az,dx=bx-ax;
    const x0=dz?ax+dx*clamp((near-az)/dz):ax,x1=dz?ax+dx*clamp((far-az)/dz):bx;
    const left=Math.min(x0,x1)-L.x-r,right=Math.max(x0,x1)-L.x+r;
    if(left>=L.half || right<=-L.half)return true;
    return y>=0 && y+h<=L.doorTop && left>=-L.doorHalf && right<=mix(-L.doorHalf,gateEdge,gate);
  };
  const cabinClear=(x,z,r=.30)=>{
    const lift=BL.pokerTreasuryLayout.lift,dx=x-lift.x,dz=z-lift.z;
    return Math.abs(dx)<=1.94-r && Math.abs(dz)<=2.10-r && Math.hypot(dx-operator.x,dz-operator.z)>.49+r &&
      (Math.abs(dx-operator.controlX)>.17+r || Math.abs(dz-operator.controlZ)>.18+r);
  };
  const rider=(trip,p,now,out)=>{
    const walk=ease((now-p.start)/900);
    const lift=BL.pokerTreasuryLayout.lift,x=lift.x+p.dx,z=lift.z+p.dz;
    out.x=mix(p.x,p.walkX ?? x,walk);
    out.z=mix(p.z,p.walkZ ?? z,walk);
    out.y=mix(trip.from,trip.to,ease((now-trip.close-doors)/travel));
    out.tilt=0;
  };
  // A catch, as the room times it and every page shows it. A guard grabs an Ooga on the deck by the ankle where it
  // stands (`GRIP`); one hovering over the deck it beams up to (`a.beam`: four `BEAM` legs, out where it stands, in at
  // the Ooga, out again with it held, in on the deck under it). Then it drags the Ooga behind it on three limbs along
  // `a.path` to the ledge (`DRAG` metres a millisecond), swings it over its head (`WINDUP`) and lets go: up over the
  // end of the hall's glass roof, down through the pane at (4.1, paneY, -27), onto the floor, where it lies face down
  // stunned (`DOWN` and `DAZE`) and gets up (`UP`) as the catch ends.
  // `out` carries the guard (gx, gy, gz, gh: its feet and heading; speed; air; throw, its arm's swing 0 to 1), the
  // beam (beam 0 to 1 within a leg, -1 for none; beamIn; carry, the Ooga beamed too), how the Ooga is held (drag, by
  // the ankle behind the guard; hug, in the air from behind, the guard `HUG` back of it facing its way, gy its feet
  // level, which a page moves so their middles match) and, once it is free, where it is (x, y, z, its feet, and tilt),
  // down while it lies face down, daze, 0 to 1, while it lies stunned, and lower, 0 to 1, its arms coming down from
  // over its head once the stun is over (`LOWER`), before it gets up (`UP`, the catch's last part).
  const BEAM=220,GRIP=150,DRAG=.0076,WINDUP=450,DOWN=1200,UP=700,LOWER=350,DAZE=3000,HUG=.3,LAUNCH=Object.freeze({x:0,y:height+2.3,z:-42.2});
  const dragStart=a=>a.start+(a.beam?4*BEAM:GRIP);
  const caught=(a,now,out)=>{
    const t=now-a.start;
    out.beam=-1;out.beamIn=out.carry=out.hug=out.drag=out.air=out.down=false;out.throw=out.speed=out.daze=out.lower=0;
    out.gx=a.gx;out.gy=height;out.gz=a.gz;out.gh=a.gh;
    out.x=a.x;out.y=a.y;out.z=a.z;out.tilt=0;
    if(now<a.release){
      if(a.beam && t<4*BEAM){
        const leg=Math.floor(t/BEAM);
        out.beam=(t-leg*BEAM)/BEAM;out.beamIn=(leg&1)===1;out.carry=leg>=2;
        if(leg===3){out.gx=a.path[0][0];out.gz=a.path[0][1];out.drag=true;}
        else if(leg>0){
          // in at the Ooga and out with it: upright behind it, facing the way it faces, arms round it
          const h=Math.atan2(a.x-a.gx,a.z-a.gz);
          out.gh=h;out.gx=a.x-Math.sin(h)*HUG;out.gy=a.y;out.gz=a.z-Math.cos(h)*HUG;out.hug=out.air=true;
        }
        return out;
      }
      out.drag=true;
      if(now<dragStart(a)){out.gx=a.path[0][0];out.gz=a.path[0][1];if(a.beam)out.gh=a.dh;return out;}
      let remaining=(now-dragStart(a))*DRAG,x=a.path[0][0],z=a.path[0][1],h=a.dh;
      for(let i=1;i<a.path.length;i++){
        const [px,pz]=a.path[i],length=Math.hypot(px-x,pz-z);
        if(length<1e-6)continue;
        h=Math.atan2(px-x,pz-z);
        if(length>remaining){x+=(px-x)*remaining/length;z+=(pz-z)*remaining/length;out.speed=DRAG*1000;remaining=0;break;}
        x=px;z=pz;remaining-=length;
      }
      out.gx=x;out.gz=z;out.gh=h;
      out.throw=ease((now-a.release+WINDUP)/WINDUP);
      return out;
    }
    if(now<a.impact){
      const u=clamp((now-a.release)/(a.impact-a.release));
      out.x=mix(LAUNCH.x,4.1,u);out.z=mix(LAUNCH.z,-27,u);
      out.y=mix(LAUNCH.y,a.paneY,u)+4*toss*u*(1-u);
      out.tilt=-Math.PI*(1+2.5*u);
      return out;
    }
    if(now<a.land){
      const u=clamp((now-a.impact)/(a.land-a.impact));
      out.x=mix(4.1,4.5,u);out.z=mix(-27,-26,u);
      out.y=a.paneY*(1-u*(.35+.65*u));
      out.tilt=-Math.PI*3.5;
      return out;
    }
    const up=ease((now-a.end+UP)/UP);
    out.x=4.5;out.z=-26;out.y=0;
    out.tilt=up<1?Math.PI*.5*(1-up):0;out.down=up<1;
    out.lower=ease((now-a.end+UP+LOWER)/LOWER);out.daze=1-out.lower;
    return out;
  };
  BL.rollerMotion={height,toss,board,doors,travel,exit,createTrip,canBoard,gateEdge,stanchion,ropeClear,BEAM,GRIP,DRAG,WINDUP,DOWN,UP,LOWER,DAZE,HUG,LAUNCH,dragStart,patrol,loopTime,WALK,cabin,walking,operator,frontClear,cabinClear,rider,caught};
})();
