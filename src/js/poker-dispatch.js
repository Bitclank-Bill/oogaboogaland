// Station 21. Pure exhibit arithmetic. No money, background mining or writes to the room.
(() => {
  "use strict";
  const BL=window.BL, {edge,cab}=BL.pokerRailway;
  const subsidy=h=>Math.floor(5e9/2**Math.floor(h/210000));
  const issued=h=>{
    let sats=0;
    for(let n=0;n<=h && subsidy(n);n+=210000)sats+=subsidy(n)*Math.min(210000,h-n+1);
    return sats/1e8;
  };
  // FY24 final Treasury results, billions. Growth changes the illustrative tax base.
  // Support is a game score, not an empirical model of voters.
  const budget=([tax,spend,interest,growth])=>{
    const receipts=Math.round((4919+tax)*(1+growth/100)),outlays=6752+spend+interest;
    const gap=outlays-receipts, support=Math.max(0,100-Math.ceil((Math.max(0,tax)+Math.max(0,-spend))*.035));
    return {receipts,outlays,gap,support,balanced:gap<=0 && support>=35};
  };
  const weather=["Cheap hydro","Heat wave","Retarget","Halving","Expensive power"];
  // Five fast shifts. Heat limits productive rigs. Relative difficulty divides the
  // expected share of blocks, and the fee component survives the halving.
  const shift=(round,[power,cooling,rigs,pool,validate],helpers)=>{
    const heat=round===1?2:0,rate=round===4?1.55:1;
    const active=Math.min(rigs,Math.max(0,power-cooling),Math.max(0,cooling*3-heat));
    const difficulty=round>=2?1.25:1,subsidy=round>=3?1.5625:3.125;
    const gross=active*(subsidy+.5)*(pool?.98:1)/difficulty;
    const cost=power*rate*.57+rigs*.16;
    const net=validate===1?gross-cost+helpers*.5:-cost;
    return {active,difficulty,subsidy,net,ok:active>=3 && net>0 && validate===1};
  };
  // Physical footplates. Nearby visitors provide one distinct operator per plate
  // via their ordinary player poses. A visitor cannot operate two at once.
  const staff=(actors,train)=>{
    let mask=0;
    for(const a of actors){
      if(Math.abs(a.y)>.7)continue;
      if(train){
        if(Math.abs(a.x-cab)<1.26 && Math.abs(a.z-10)<1.5)mask|=1;
        if(Math.abs(a.x-cab)<1.26 && Math.abs(a.z-80)<1.5)mask|=2;
      }else{
        const j=Math.round((a.z-3.4)/6.3);
        if(j>=0 && j<5 && Math.abs(a.z-3.4-j*6.3)<1.1 && Math.abs(a.x-edge-35.45)<1)mask|=1<<j;
      }
    }
    return mask;
  };
  // The station, bridge and foundry share one floor. Sample every sill crossed,
  // including on diagonals between two different rectangles.
  const clear=(ax,az,bx,bz,r)=>{
    const aisle=ax>cab-4;
    if(aisle){
      if(Math.abs(bx-cab)>1.78-r || bz< -2.84+r || bz>122.55-r)return false;
      const seam=5+10*Math.floor((Math.min(az,bz)+5+r)/10);
      if(seam<=Math.max(az,bz)+r && Math.max(Math.abs(ax-cab),Math.abs(bx-cab))>1.32-r)return false;
      return true;
    }
    const a=ax-edge,b=bx-edge;
    if(b>36.2-r || bz>41.86-r || bz< -6.38+r)return false;
    if(b>=6+r && b<=14-r && bz>=-6.38+r && bz<=7.91-r && !(b<9.64+r && bz< -4.65+r) ||
       b>=27.28+r && bz>=.14+r || bz>=2+r && bz<=6-r){
      for(const x of [0,6,14,27]){
        if(Math.min(a,b)>x+r || Math.max(a,b)<x-r)continue;
        const z=a===b?bz:az+(bz-az)*BL.math.clamp((x-a)/(b-a),0,1);
        if(z<2+r || z>6-r)return false;
      }
      return true;
    }
    return false;
  };
  BL.pokerDispatch={clear,subsidy,issued,staff,budget,shift,weather};
})();
