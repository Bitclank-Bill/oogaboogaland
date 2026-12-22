// The night ledger. Visitor-operated models share the carriage display and
// the local ticket. No model changes real money or the live chain.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,R=BL.pokerRailway,F=BL.pokerFixes.fixes,pi=Math.PI;
  const {mesh,box,beam,ring,drum,add,panel,board,gold,copper,iron,cream,glass,red,wood}=R;
  const ink="#10161e",walnut="#412127",brass="#c99049",porcelain="#f5e7c8",jade="#18796b",amber="#ffae47";
  // Cars 1, 2 and 5 ask their own question (poker-fixes.js).
  const cases=[null,
    [F[1].question],
    [F[2].question],
    ["The trust fund","Retire one worker. Each worker pays $1 and each retiree gets $4. Use reserves to fill the gap.","Seven workers paid $7 toward $12 in benefits. Redeeming $5 in Treasuries closes this gap but draws down reserves."],
    ["Hospital costs","Cover five East beds and three West beds. Each team covers up to three in one ward. Medicare pays $2 per occupied bed here.","Eight beds cost $16. At $3 per bed the same care costs $24. More spending need not buy more care."],
    [F[5].question],
    ["Fed reserves","Move a $4 Treasury bond from a bank to the Fed. Credit the bank’s reserves. Each light is $1.","The Fed holds the bond and owes the bank $4 more in reserves. No new cash went to Treasury."],
    ["The bill market","A dealer offers a U.S. bill paying $100 in a year. Wait for a 25% return and bid before Gil. Prices are fictional.","You earn $20 on $80 if paid in full. Lower prices raise yields. That can make new U.S. borrowing costlier."],
    ["Stock sale","A U.S. saver sells stock for $30. Set the original cost to $10 and the model tax rate to 20%.","The $20 gain brings in $4. Selling for $10 instead leaves no gain to tax. A slump can hit receipts."],
    ["House committee","Win five of nine votes on a U.S. spending bill. Promise at most $2. Tap again to withdraw an offer.","Two promises won the vote. Both chambers must still agree before the bill goes to the president."],
    ["Supper prices","At $2 a meal, $6 bought three plates. Walk to the tail and spend the same $6 at the new price.","At $3 each you served two. Your $6 bought one fewer meal. A menu alone cannot measure U.S. inflation."],
    ["The block clock","A minute passes in Washington. Which hand waits for proof of work? Advance a minute, then add a simulated block.","The middle hand counts blocks. Bitcoin’s subsidy halves every 210,000 blocks regardless of U.S. debt."]
  ];
  // The cabinet animates from the same balances the visitor can spend.
  const controls=(i,root,button,change)=>{
    let paint;
    const key=(name,run)=>{
      const b=button(name,()=>{run();paint();});root.append(b);return b;
    };
    const slide=(name,min,max,step,value,set)=>{
      const n=document.createElement("input");
      n.type="range";n.className="rail-lever";n.min=min;n.max=max;n.step=step;n.value=value;
      n.setAttribute("aria-label",name);root.append(n);
      n.addEventListener("input",()=>{set(+n.value);paint();});
      return n;
    };
    if(i===3){
      let retired=0,fund=0;
      const retire=key("Retire",()=>retired=1),pay=key("Add 1",()=>fund++);
      paint=()=>{
        retire.disabled=!!retired;pay.disabled=!retired || fund===5;
        change(8-retired+fund,8-retired+fund+" PAID",8-retired+" workers · "+(2+retired)+" retirees · $"+(8-retired+fund)+" of $"+(8+4*retired)+" paid",fund===5,retired?"Redeem $"+(5-fund)+" more from reserves.":"Move a worker into retirement.",retired);
      };
    }else if(i===4){
      let east=0,west=0;
      const a=key("East +1",()=>east++),b=key("West +1",()=>west++);
      key("Recall",()=>{east=west=0;});
      paint=()=>{
        a.disabled=b.disabled=east+west===3;
        const x=Math.min(5,east*3),y=Math.min(3,west*3);
        change(x+y,x+y+" BEDS","East "+x+"/5 · West "+y+"/3 · "+(3-east-west)+" teams free · $"+2*(x+y),x+y===8,"Recall and send two east and one west.",x);
      };
    }else if(i===6){
      let step=0;
      const bond=key("Buy bond",()=>step=1),credit=key("Credit 4",()=>step=2);
      paint=()=>{
        bond.disabled=step>0;credit.disabled=step!==1;
        change(step,step===1?"BOND IN":step?"$10":"$6","Fed bonds +$"+(step?4:0)+" · Bank reserves $"+(step===2?10:6),step===2,step?"Credit the selling bank.":"Move the bond first.");
      };
    }else if(i===7){
      let price=95,sold="";
      const wait=key("Wait",()=>{if(price===80)sold="Gil";else price=price===95?90:80;});
      const bid=key("Bid now",()=>sold="You");
      key("Relist",()=>{price=95;sold="";});
      paint=()=>{
        wait.disabled=bid.disabled=!!sold;
        change(price,sold||price+" ASK",(sold?sold+" won":"Gil & Fig waiting")+" · $"+price+" · "+(price===95?"5.3":price===90?"11.1":"25")+"%",sold==="You" && price===80,sold?"Relist and bid at 80.":"Wait for 80, then bid.",sold==="You"?1:sold?2:0);
      };
    }else if(i===8){
      let basis=0,rate=0;
      const cost=slide("Original cost in dollars",0,20,5,0,n=>basis=n);
      const taxRate=slide("Model tax rate",0,40,10,0,n=>rate=n);
      root.classList.add("rail-tax");
      for(const input of [cost,taxRate]){
        const name=document.createElement("span");
        name.textContent=input===cost?"Cost":"Tax rate";input.before(name);
      }
      paint=()=>{
        const gain=30-basis,tax=gain*rate/100;
        change(tax,"$"+tax+" TAX","Cost $"+basis+" · Gain $"+gain+" · Rate "+rate+"% · Tax $"+tax,basis===10 && rate===20,"Set the upper slider to 10 and the lower to 20.",basis);
      };
    }else if(i===9){
      let deal=0;
      const offers=["Rail 2","Food 1","Care 1"].map((name,k)=>key(name,()=>deal^=1<<k));
      paint=()=>{
        const votes=3+(deal&1)+(deal>>1&1)+(deal>>2),cost=votes-3+(deal&1);
        for(let j=0;j<3;j++)offers[j].setAttribute("aria-pressed",String(!!(deal&1<<j)));
        change(votes,votes+" YES",votes+" yes · "+(9-votes)+" no · $"+cost+" of $2 promised",votes===5 && cost===2,"Rail alone uses $2. Try two smaller promises.");
      };
    }else if(i===10){
      let price=2,n=0;
      const tail=key("Walk to tail",()=>price=3),serve=key("Buy plate",()=>n++);
      paint=()=>{
        tail.disabled=price===3;serve.disabled=price===2 || n===2;
        change(n,n+" SERVED","$"+price+" per plate · $"+(6-price*n)+" left · "+n+" served",n===2,price===2?"Visit the tail first.":"Buy another meal.");
      };
    }else{
      let minutes=0,blocks=0;
      const time=key("+1 minute",()=>minutes++),tick=key("+1 block",()=>blocks++);
      paint=()=>{
        tick.disabled=!minutes || !!blocks;time.disabled=!!minutes;
        change(minutes,blocks+" BLOCK",minutes+" min · "+blocks+" simulated blocks · "+(blocks?"Middle moved":"Middle waiting"),!!blocks,"Move the time hand first.",blocks);
      };
    }
    paint();
  };
  const palette=["#153345","#185047","#512634","#293e65","#10525b","#173454","#513259",
    "#1f4749","#692f2f","#332456","#70283b","#112e4a","#2d223b"];
  const sealMask=(1<<11)-1;
  const initial=[0,0,2,8,0,0,0,95,0,3,0,0],solved=[0,14,6,12,8,2,2,80,4,5,2,1];
  const settled=[0,6,0,1,5,0,0,1,10,0,0,1];
  const turn=(g,x,y,z,a)=>M.moved(M.turnedZ(g,a),x,y,z);
  const plate=(x,y,z,r,d,c)=>M.moved(M.turnedX(drum(0,0,0,r,d,c,.57,20),pi/2),x,y,z);
  // Deep enamel, engine-turned guilloché and a fine stamped maker's border.
  const enamel=color=>panel(3.28,2.03,512,320,(c,W,H)=>{
    c.translate(W/2,H/2);
    const wash=c.createRadialGradient(0,0,22,0,0,258);
    wash.addColorStop(0,color);wash.addColorStop(1,"#0b1019");c.fillStyle=wash;c.fillRect(-256,-160,512,320);
    c.strokeStyle="#f9c78235";c.lineWidth=.9;
    for(let j=0;j<48;j++){
      c.rotate(pi/24);c.beginPath();c.ellipse(0,0,62,187,0,0,2*pi);c.stroke();
    }
    for(const r of [121,126,129]){c.beginPath();c.arc(0,0,r,0,pi*2);c.stroke();}
    for(let j=0;j<72;j++){c.rotate(pi/36);c.fillStyle="#e7b47188";c.fillRect(-1,131,2,j%3?5:11);}
    for(const d of [5,11,14]){c.strokeStyle="#b78048";c.strokeRect(d-256,d-160,512-2*d,320-2*d);}
  });
  const casework=()=>{
    const p=[box(0,.43,0,3.68,.86,.91,walnut),box(0,.9,0,3.83,.13,1.05,gold),
      box(0,.98,0,3.88,.09,1.07,ink),box(0,2,-.438,3.55,2.05,.11,wood),
      box(0,3.03,-.03,3.91,.127,1.02,brass),box(0,3.15,-.05,4.02,.16,1,walnut)];
    for(const y of [.1,.79,3.23])p.push(box(0,y,.43,3.83,.052,.094,gold));
    for(const s of [-1,1]){
      const x=s*1.72;
      p.push(box(s*1.31,.46,.461,.81,.51,.034,brass),box(s*1.31,.46,.488,.76,.46,.04,iron),
        turn(box(0,0,0,.237,.237,.04,gold),s*1.31,.46,.528,pi/4),plate(s*1.31,.46,.55,.078,.05,copper));
      p.push(drum(x,1,.29,.094,1.98,brass),drum(x,1,.29,.117,.17,copper),drum(x,2.83,.29,.127,.17,copper));
      for(const y of [1.06,1.21,2.79,2.96])p.push(drum(x,y,.29,.146,.048,gold));
      for(let j=0;j<5;j++){
        const u=x+s*(.034-j*.108);
        p.push(beam(u,2.89,.31,x,2.42+j*.108,.31,.031,gold));
      }
    }
    // Fluted jambs and a warm picture light recessed behind the brass
    // pelmet. Keep its bottom edge above the moving models.
    for(const s of [-1,1]){
      for(let j=-2;j<=2;j++){
        const a=j*.6;
        p.push(box(s*1.72+.094*Math.sin(a),2,.29+.094*Math.cos(a),.016,1.45,.014,cream,.52));
      }
      for(let j=0;j<3;j++){
        const x=s*(1.039+.27*j);
        p.push(box(x,.446,.515,.026,.399,.04,brass),box(x,.446,.551,.042,.029,.034,cream));
      }
      for(const y of [.25,.673])p.push(box(s*1.312,y,.526,.744,.019,.037,gold));
    }
    for(const y of [1.064,2.92])p.push(box(0,y,-.311,3.21,.027,.042,brass));
    for(let k=-10;k<=10;k++){
      p.push(box(k*.177,3.137,.471,.108,.087,.057,k%2?brass:copper));
      if(k%2)p.push(box(k*.177,3.139,.501,.042,.051,.021,cream,.92));
    }
    p.push(box(0,2.979,.071,2.93,.058,.249,porcelain,1),
      box(0,2.957,.219,3.19,.078,.051,brass),box(0,3.222,.477,4.02,.028,.051,gold));
    const cabinet=mesh(...p);cabinet.tintedMetal=.38;return cabinet;
  };
  // Each case faces the aisle. Local +z points at the glass, local y=1 is the shelf.
  const fit=(car,i,kit)=>{
    const data=cases[i],stage=add(car,null,-4.09,0,0,pi/2),p=[],parts=[];
    add(stage,kit.frame);add(stage,enamel(palette[i]),0,2,-.371);
    add(stage,kit.relief,0,2,.502);
    const read=board(stage,0,.46,.482,0,1.78,.58,data[0].toUpperCase());
    const seal=add(stage,kit.seal,F[i]?1.45:0,F[i]?3.36:2.76,F[i]?.4:-.25);
    if(F[i]){
      const {plate:name,build}=F[i],gauge=BL.pokerFixes.gauge(stage,kit.fix),machine=build(stage,kit.fix);
      let stamped=false;
      const label=words=>read(name,words);
      const reset=punched=>{
        stamped=punched;seal.visible=stamped;machine.clear();machine.snap();gauge.set(BL.pokerLedger.deficit);gauge.snap();
        label(punched?"TICKET PUNCHED":"TAKE A GUESS");
      };
      return {machine,gauge,label,reset,update(dt,t,h,calm){machine.animate(dt,t,calm);gauge.update(dt,t,calm);},
        stamp(){stamped=seal.visible=true;},get stamped(){return stamped;}};
    }
    const piece=(g,x,y,z)=>{const n=add(stage,g,x,y,z);parts.push(n);return n;};
    let animate;
    if(i===3){
      for(let j=0;j<3;j++){
        const x=j-1;
        p.push(box(x,1.46,0,.77,.9,.44,wood),box(x,1.5,.22,.68,.64,.038,brass),box(x,1.6,.25,.55,.068,.044,ink),
          box(x,1.17,.28,.63,.071,.13,gold),plate(x,1.35,.26,.073,.05,iron));
        for(const d of [-1,1])p.push(box(x+d*.316,1.51,.252,.021,.738,.044,gold),plate(x+d*.252,1.712,.253,.028,.03,cream));
        p.push(box(x,1.926,0,.81,.067,.481,copper),box(x,1.975,0,.736,.031,.375,gold));
        piece(mesh(box(0,0,0,.64,.43,.06,porcelain),beam(-.3,.2,.04,0,-.023,.04,.016,copper),
          beam(.3,.2,.04,0,-.023,.04,.016,copper),plate(0,-.03,.06,.056,.034,red)),x,2.22,.1);
      }
      animate=(v,t)=>{for(let j=0;j<3;j++){
        parts[j].visible=j<2+aux;parts[j].position.y=1.77+.58*BL.math.clamp((v-4*j)/4,0,1)+.03*Math.sin(t*2+j);
      }};
    }else if(i===4){
      const bed=mesh(box(0,0,0,.43,.16,.32,jade),box(0,.1,0,.42,.053,.32,cream),box(-.12,.18,0,.143,.14,.19,copper),
        box(.075,.17,0,.26,.14,.33,glass,1),box(-.233,.096,0,.032,.259,.366,brass),
        box(.233,.057,0,.032,.199,.366,brass),box(.06,.219,0,.048,.06,.34,porcelain));
      for(const side of [-1,1])board(stage,side*.809,2.802,0,0,.804,.168,side<0?"EAST":"WEST");
      for(let j=0;j<8;j++){
        const x=j<5?-1.31+j%3*.5:.31+(j-5)*.5;
        piece(bed,x,j>=3 && j<5?1.85:1.3,.1);
      }
      for(const x of [-.82,.82])p.push(box(x,2.41,0,.48,.14,.08,red),box(x,2.41,0,.14,.48,.08,red));
      p.push(box(0,1.97,-.15,.057,1.89,.32,gold));
      animate=(v,t)=>{for(let j=0;j<8;j++){
        const lit=j<5?j<aux:j-5<Math.round(v)-aux;
        parts[j].glow=lit?1.46:.07;parts[j].position.y=(j>=3 && j<5?1.85:1.3)+(lit?.04*Math.sin(t*3+j):0);
      }};
    }else if(i===6){
      // A purchased Treasury moves from the bank to the Fed. The ten lamps
      // show the bank’s dollar balance in its Fed account.
      for(const side of [-1,1]){
        const x=side*.76;
        p.push(box(x,2.1,-.12,1.33,1.23,.15,walnut),box(x,2.1,-.03,1.24,1.14,.06,ink));
        board(stage,x,2.56,.052,0,1.14,.235,side<0?"FED":"BANK");
        for(const d of [-1,1])p.push(drum(x+d*.632,1.46,.055,.036,1.28,brass));
      }
      p.push(box(0,1.5,.084,2.98,.066,.14,gold),box(0,2.734,.084,2.98,.081,.14,copper));
      const paper=[box(0,0,0,.99,.6,.045,gold),box(0,0,.034,.93,.54,.027,porcelain),
        plate(-.324,0,.06,.093,.023,jade),ring(-.324,0,.083,.075,.012,brass)];
      for(let j=0;j<4;j++)paper.push(box(.115,.124-.082*j,.061,.465,.022,.02,wood));
      const note=piece(mesh(...paper),.76,2,.145);
      const lamp=mesh(plate(0,0,0,.082,.042,glass),ring(0,0,.045,.087,.011,brass));
      for(let j=0;j<10;j++)piece(lamp,(j-4.5)*.272,1.24,.16);
      animate=v=>{
        note.position.x=.76-1.52*Math.min(1,v);
        for(let j=1;j<=10;j++)parts[j].glow=j<=6+Math.round(4*Math.max(0,v-1))?1.5:.045;
      };
    }else if(i===7){
      for(let j=0;j<3;j++){
        const x=j-1;
        p.push(box(x,1.28,0,.68,.48,.39,j===1?jade:red),box(x,1.77,0,.49,.48,.38,copper),
          box(x,2,0,.54,.13,.45,walnut),box(x-.23,1.88,0,.11,.24,.42,walnut));
        for(const side of [-1,1])p.push(box(x+side*.095,1.79,.2,.11,.1,.044,cream),box(x+side*.095,1.79,.23,.053,.07,.03,ink));
        p.push(box(x,1.438,.206,.047,.164,.028,cream),plate(x,1.389,.238,.028,.02,gold));
        p.push(box(x,1.056,.22,.86,.135,.34,walnut),box(x,1.132,.22,.872,.029,.361,brass));
        piece(mesh(box(0,0,0,.044,.49,.047,brass),plate(0,.26,0,.17,.072,gold),ring(0,.26,.082,.127,.011,copper)),x+.29,1.55,.27);
      }
      animate=(v,t)=>{for(let j=0;j<3;j++){
        const raised=aux?j===(aux===1?1:0):j!==1;
        parts[j].position.y=1.48+(raised?.55+.085*Math.sin(t*4+j):0);
        parts[j].rotation.z=(95-v)*.033;parts[j].glow=raised?1.5:.3;
      }};
    }else if(i===8){
      p.push(box(0,1.22,0,2.47,.42,.73,wood),box(0,1.47,0,2.64,.12,.8,gold),
        box(0,1.92,-.18,2.26,.85,.37,iron),box(0,2.39,-.18,2.4,.14,.44,copper));
      for(let k=-3;k<=3;k++)for(let j=0;j<2;j++)p.push(drum(k*.29,1.47,.12+j*.19,.093,.14+j*.061,cream));
      for(let k=-1;k<=1;k++){
        p.push(plate(k*.69,1.99,.029,.285,.053,"#122e36"));
        for(let j=0;j<12;j++)p.push(turn(box(0,.196,0,.014,.053,.029,gold),
          k*.69,1.99,.092,j*pi/6));
      }
      for(let k=-1;k<=1;k++)piece(mesh(ring(0,0,0,.255,.04,gold),box(0,.14,0,.046,.22,.073,porcelain)),k*.69,1.99,.123);
      animate=v=>{for(let j=0;j<3;j++)parts[j].rotation.z=-(j===0?aux:j===1?v:30-v)*.31;};
    }else if(i===9){
      for(let j=0;j<9;j++){
        const x=(j%3-1)*.78,y=1.31+Math.floor(j/3)*.53;
        p.push(plate(x,y,-.13,.234,.18,brass),ring(x,y,.071,.218,.018,gold),plate(x,y,.039,.19,.021,ink));piece(mesh(plate(0,0,0,.184,.11,jade),box(0,0,.118,.176,.047,.06,cream)),x,y,.078);
      }
      animate=v=>{for(let j=0;j<9;j++){parts[j].rotation.z=j<Math.round(v)?pi/2:0;parts[j].glow=j<Math.round(v)?1.45:.21;}};
    }else if(i===10){
      for(let j=0;j<3;j++){
        const x=j-1;
        p.push(drum(x,1,.03,.13,.5,brass),drum(x,1.44,.03,.46,.08,porcelain),drum(x,1.52,.03,.412,.032,gold),
          drum(x,1.58,.03,.28,.15,red),drum(x,1.73,.03,.22,.06,cream),drum(x,1.79,.03,.12,.067,amber));
        piece(mesh(M.lathe({profile:[[.43,0],[.4,.11],[.31,.26],[.15,.34],[0,.34]],segments:16,color:brass,emissive:.54}),
          drum(0,.35,0,.084,.087,gold),drum(0,.016,0,.44,.037,gold),drum(0,.279,0,.261,.023,cream)),x,1.58,.03);
      }
      animate=v=>{for(let j=0;j<3;j++)parts[j].position.y=1.55+.67*BL.math.clamp(v-j,0,1);};
    }else{
      for(let j=0;j<3;j++){
        const x=j-1;
        add(stage,kit.face,x,1.94,0);
        piece(kit.hand,x,1.94,.056);
        p.push(box(x,1.29,0,.64,.065,.24,brass),drum(x,1.31,-.046,.123,.264,brass),
          ring(x,1.94,-.014,.453,.031,gold),plate(x,1.94,.067,.042,.038,brass));
        for(const d of [-1,1])p.push(beam(x+d*.23,1.31,0,x+d*.302,1.626,0,.048,copper));
      }
      animate=(v,t,h)=>{for(let j=0;j<3;j++){
        parts[j].rotation.z=j===1?-(aux<0?h*pi/30:aux*1.3):-(aux<0?t:v*2)*(j===0?1:.53);
        parts[j].glow=j===1 && aux===1?2:1;
      }};
    }
    if(p.length)add(stage,mesh(...p));
    let index=initial[i],value=index,stamped=false,aux=0;
    const update=(dt,t,h,calm)=>{
      value=calm?index:value+(index-value)*(1-Math.exp(-8*dt));
      animate(value,t,h);
    };
    const set=(k,label,extra=0)=>{
      index=k;aux=extra;
      read(data[0].toUpperCase(),label);
    };
    const reset=punched=>{
      stamped=punched;seal.visible=stamped;
      set(punched?solved[i]:initial[i],punched?"TICKET PUNCHED":"",i===11?-1:punched?settled[i]:0);
      value=index;
    };
    return {set,reset,update,get stamped(){return stamped;}};
  };
  BL.pokerExhibits={cases,controls,palette,sealMask,fit,casework};
})();
