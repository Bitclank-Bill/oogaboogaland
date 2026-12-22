// The popular fixes. Each machine asks "What if we just…?" and answers in three beats: guess, try it by hand, see the
// gauge. Every token is $100 billion of poker-ledger.js, and every gauge starts from what was really borrowed.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,R=BL.pokerRailway,L=BL.pokerLedger,pi=Math.PI;
  const {mesh,box,beam,ring,drum,add,panel,gold,copper,iron,cream,red,wood}=R;
  const ink="#10161e",brass="#c99049",porcelain="#f5e7c8",jade="#18796b",amber="#ffae47";
  const T=L.tokens(),line=id=>L.lines.find(l=>l.id===id).amount,military=line("military"),interest=line("interest");
  const FULL=2400;
  const money=bn=>"$"+(bn/1000).toFixed(2)+" trillion";
  const names=["Social Security","Medicare","Interest","Health","Military","Income aid","Veterans","The rest"];
  const plate=(x,y,z,r,d,c)=>M.moved(M.turnedX(drum(0,0,0,r,d,c,.57,20),pi/2),x,y,z);
  const ease=(dt,rate,calm)=>calm?1:1-Math.exp(-rate*dt);
  // The gauge: a year's borrowing from nothing (STOP) through the amount that holds the debt level with the economy.
  const angle=bn=>pi*(1-BL.math.clamp(bn/FULL,0,1));
  const dial=()=>panel(1.96,1.02,512,266,(c,W,H)=>{
    const x=W/2,y=H-14,r=236;
    c.beginPath();c.arc(x,y,r,pi,0);c.lineTo(W-20,H);c.lineTo(20,H);c.closePath();c.fillStyle="#0c161a";c.fill();
    const arc=(from,to,color)=>{
      c.beginPath();c.arc(x,y,r-22,-angle(from),-angle(to));c.lineWidth=34;c.strokeStyle=color;c.stroke();
    };
    arc(0,L.hold,"#1f8f7c");arc(L.hold,1700,"#d28a35");arc(1700,FULL,"#b5362b");
    for(let bn=0;bn<=FULL;bn+=200){
      const a=-angle(bn),k=bn%1000?r-26:r-42;
      c.beginPath();c.moveTo(x+(r-5)*Math.cos(a),y+(r-5)*Math.sin(a));c.lineTo(x+k*Math.cos(a),y+k*Math.sin(a));
      c.lineWidth=bn%1000?2:5;c.strokeStyle="#ffe9bd";c.stroke();
    }
    c.textAlign="center";c.textBaseline="middle";c.fillStyle="#ffe7b5";
    c.font="bold 31px Georgia,serif";
    c.fillText("STOP",x-136,y-17);c.fillText("HOLD",x,y-r+64);
    c.font="bold 25px Georgia,serif";
    c.fillText("$"+(L.hold/1000).toFixed(1)+"T",x,y-r+94);c.fillText("$2T",x+146,y-50);
    c.fillStyle="#d9b377";c.font="bold 19px Georgia,serif";c.fillText("BORROWED A YEAR",x,y-72);
  },true,1);
  // Shared by the three machines, so each shape is one draw.
  const kit=()=>{
    const back=[box(0,-.05,0,2.12,.12,.3,brass),box(0,-.115,0,2.3,.05,.36,gold)];
    for(let k=0;k<10;k++)back.push(box(0,(k+.5)*.092,-.03,2*Math.sqrt(.96**2-((k+.35)*.092)**2),.093,.07,iron));
    for(let k=0;k<14;k++){
      const a=k*pi/14,b=a+pi/14;
      back.push(beam(.95*Math.cos(a),.95*Math.sin(a),.03,.95*Math.cos(b),.95*Math.sin(b),.03,.062,gold));
    }
    const mark=mesh(...back);
    mark.tintedMetal=.38;
    return {
      dial:dial(),back:mark,
      needle:mesh(box(0,.37,0,.036,.74,.026,porcelain,1),box(0,.74,0,.085,.1,.026,porcelain,1),plate(0,0,.01,.085,.06,gold)),
      guess:mesh(M.turnedZ(box(0,0,0,.12,.12,.04,"#7ff0ee",1),pi/4),box(0,-.12,0,.026,.2,.03,"#7ff0ee",1)),
      token:mesh(drum(0,0,0,.14,.046,gold,.78),drum(0,.046,0,.1,.005,cream,.8)),
      owed:mesh(drum(0,0,0,.14,.046,red,.9),drum(0,.046,0,.07,.006,"#ffd9b0",.9),
        ...[0,1,2,3].map(j=>M.turnedY(box(0,.024,.128,.06,.05,.05,ink),j*pi/2)))
    };
  };
  const gauge=(stage,k)=>{
    const root=add(stage,null,0,3.36,.26);
    add(root,k.back);add(root,k.dial,0,.46,.07);
    const needle=add(root,k.needle,0,.02,.12),guess=add(root,k.guess,0,.02,.1);
    let to=L.deficit,at=to;
    const point=bn=>{
      const a=angle(bn);
      guess.position.x=.86*Math.cos(a);guess.position.y=.02+.86*Math.sin(a);guess.rotation.z=a-pi/2;
    };
    guess.visible=false;
    return {
      set(bn,said=-1){to=bn;guess.visible=said>=0;if(said>=0)point(said);},
      snap(){at=to;},
      update(dt,t,calm){
        at+=(to-at)*ease(dt,2.6,calm);
        needle.rotation.z=angle(at)-pi/2+(calm?0:.012*Math.sin(t*9)*at/FULL);
      }
    };
  };
  // Car 1. Fifty-four tokens in the tray, eight chutes that want seventy-four.
  const chutes=(stage,k)=>{
    const X=j=>(j-3.5)*.385,base=1.34,rise=.058,wants=T.lines,p=[
      box(0,1.17,-.12,3.2,.3,.44,wood),box(0,1.325,-.12,3.24,.03,.48,gold),box(0,1.045,.37,3.14,.03,.3,copper)];
    const lamp=mesh(plate(0,0,0,.052,.04,"#ff5a3c")),lamps=[];
    for(let j=0;j<8;j++){
      const h=wants[j]*rise+.05;
      for(const s of [-1,1])p.push(beam(X(j)+s*.165,base,-.12,X(j)+s*.165,base+h,-.12,.026,copper));
      p.push(box(X(j),base+h,-.26,.36,.03,.05,gold),box(X(j),base+h/2,-.285,.3,h,.02,ink));
      for(let n=5;n<wants[j];n+=5)p.push(box(X(j),base+n*rise,-.268,.3,.008,.012,cream,.7));
      const n=add(stage,lamp,X(j),base+h+.09,-.1);n.glow=1.7;n.visible=false;lamps.push(n);
    }
    add(stage,mesh(...p));
    add(stage,panel(3.12,.34,1024,112,(c,W,H)=>{
      c.fillStyle="#0c161a";c.fillRect(0,0,W,H);c.strokeStyle=gold;c.lineWidth=4;c.strokeRect(3,3,W-6,H-6);
      c.textAlign="center";c.textBaseline="middle";
      for(let j=0;j<8;j++){
        const x=W/2+X(j)/3.12*W;
        c.fillStyle="#ffe7b5";c.font="bold 58px Georgia,serif";c.fillText(wants[j],x,41);
        c.fillStyle="#e2b979";c.font="bold 19px sans-serif";c.fillText(names[j].toUpperCase(),x,89,118);
      }
    },false,1),0,2.71,-.05);
    const total=T.receipts+T.borrowed,coins=[],home=new Int8Array(total),x=new Float32Array(total),y=new Float32Array(total),
      z=new Float32Array(total),wait=new Float32Array(total),level=new Uint8Array(8);
    for(let n=0;n<total;n++)coins.push(add(stage,n<T.receipts?k.token:k.owed));
    const send=(n,j,delay)=>{
      home[n]=j;x[n]=X(j);y[n]=base+level[j]++*rise;z[n]=-.12;wait[n]=delay;coins[n].visible=true;
    };
    const clear=()=>{
      level.fill(0);
      for(let n=0;n<total;n++){
        const loan=n>=T.receipts,s=loan?n-T.receipts:n;
        home[n]=-1;wait[n]=0;x[n]=(s%9-4)*.34;y[n]=1.06+Math.floor(s/9)*.05;z[n]=.37;
        if(loan){coins[n].visible=false;coins[n].position.x=x[n]*.6;coins[n].position.y=3;coins[n].position.z=.2;}
      }
      for(const n of lamps)n.visible=false;
    };
    return {
      clear,
      fill(j,count){
        let sent=0;
        for(let n=T.receipts-1;n>=0 && sent<count;n--)if(home[n]<0)send(n,j,sent++*.035);
      },
      borrow(){
        let n=T.receipts;
        for(let j=0;j<8;j++)while(level[j]<wants[j] && n<total){send(n,j,(n-T.receipts)*.05);n++;}
        for(const l of lamps)l.visible=false;
      },
      // Take the loan back out and light the chutes that go short.
      short(){
        for(let n=T.receipts;n<total;n++)if(home[n]>=0){
          level[home[n]]--;home[n]=-1;coins[n].visible=false;
          coins[n].position.x=0;coins[n].position.y=3;coins[n].position.z=.2;
        }
        for(let j=0;j<8;j++)lamps[j].visible=level[j]<wants[j];
      },
      snap(){for(let n=0;n<total;n++){wait[n]=0;if(coins[n].visible){coins[n].position.x=x[n];coins[n].position.y=y[n];coins[n].position.z=z[n];}}},
      animate(dt,t,calm){
        const f=ease(dt,10,calm);
        for(let n=0;n<total;n++){
          const a=coins[n].position;
          if(!coins[n].visible || !calm && (wait[n]-=dt)>0)continue;
          const over=!calm && Math.abs(x[n]-a.x)>.05;
          a.x+=(x[n]-a.x)*f;a.y+=((over?2.52:y[n])-a.y)*f;
          // Travel in front of the rods, then drop between them.
          a.z+=((over?.3:z[n])-a.z)*f;
        }
      }
    };
  };
  // Car 2. Two columns to compare, and the notes and bonds Treasury owes in the order they fall due, $1 trillion a slip.
  const slips=Math.round(L.notes.owed/1000),turns=[0];
  for(let i=0,sum=0;i<L.notes.due.length;i++)turns.push(Math.round((sum+=L.notes.due[i][0])/1000));
  const loans=(stage,k)=>{
    const X=n=>-.32+n%6*.35,Y=n=>2.56-Math.floor(n/6)*.36,p=[box(.555,2.02,-.2,2.2,1.52,.06,ink)];
    for(let r=0;r<=4;r++)p.push(box(.555,2.74-r*.36,-.1,2.22,.03,.2,gold));
    for(let c=0;c<=6;c++)p.push(box(-.495+c*.35,2.02,-.1,.025,1.46,.18,brass));
    for(const x of [-1.32,-.87]){
      p.push(drum(x,1.3,-.05,.19,.06,gold));
      for(const s of [-1,1])p.push(beam(x+s*.17,1.34,-.05,x+s*.17,2.62,-.05,.028,copper));
      for(let n=1;n<=12;n++)p.push(box(x,1.36+n*.1,-.2,.3,.008,.012,cream,n%5?.5:1));
    }
    add(stage,mesh(...p));
    add(stage,panel(.94,.17,512,92,(c,W,H)=>{
      c.fillStyle="#0c161a";c.fillRect(0,0,W,H);c.strokeStyle=gold;c.lineWidth=3;c.strokeRect(2,2,W-4,H-4);
      c.fillStyle="#ffe7b5";c.font="bold 40px Georgia,serif";c.textAlign="center";c.textBaseline="middle";
      c.fillText("INTEREST",W*.26,H/2,222);c.fillText("MILITARY",W*.74,H/2,222);
    },false,1),-1.095,2.75,-.02);
    // How cheap borrowing hid the growing debt: the average rate, each September since 2001.
    add(stage,panel(3.14,.27,1024,88,(c,W,H)=>{
      const all=L.rates,at=n=>[132+n*(W-264)/(all.length-1),H-13-all[n]/6*(H-25)];
      c.fillStyle="#0c161a";c.fillRect(0,0,W,H);c.strokeStyle=gold;c.lineWidth=3;c.strokeRect(2,2,W-4,H-4);
      c.beginPath();for(let n=0;n<all.length;n++)c.lineTo(...at(n));
      c.strokeStyle="#ffbf62";c.lineWidth=6;c.lineJoin="round";c.stroke();
      c.textAlign="center";c.textBaseline="middle";
      const low=all.indexOf(Math.min(...all));
      for(const [n,x,y] of [[0,68,44],[low,at(low)[0],24],[all.length-1,W-68,44]]){
        const [a,b]=at(n);c.fillStyle="#ffe7b5";c.beginPath();c.arc(a,b,7,0,2*pi);c.fill();
        c.font="bold 27px Georgia,serif";c.fillText(2001+n+(n===low?"  ":""),n===low?x-52:x,n===low?y:y-14);
        c.fillStyle="#ff9d6b";c.fillText(all[n].toFixed(1)+"%",n===low?x+42:x,n===low?y:y+16);
      }
    },false,1),0,1.17,.44);
    const bar=mesh(drum(0,0,0,.135,1,gold,.7,18)),cap=mesh(drum(0,0,0,.15,.04,cream,.8,18));
    const bars=[-1.32,-.87].map(x=>[add(stage,bar,x,1.36,-.05),add(stage,cap,x,1.36,-.05)]);
    const old=mesh(box(0,0,0,.27,.27,.035,porcelain,.6),box(0,.06,.02,.2,.022,.01,jade,.7),box(0,.01,.02,.2,.022,.01,jade,.7),plate(.07,-.07,.022,.036,.02,jade));
    const fresh=mesh(box(0,0,0,.27,.27,.035,"#c2402f",.85),box(0,.06,.02,.2,.022,.01,cream,.9),box(0,.01,.02,.2,.022,.01,cream,.9),
      plate(.07,-.07,.022,.036,.02,amber),box(-.12,-.12,.004,.06,.06,.036,ink));
    const last=turns[turns.length-1],notes=[],next=[],turned=new Float32Array(slips),height=new Float64Array(2);
    for(let n=0;n<slips;n++)notes.push(add(stage,old,X(n),Y(n),-.06));
    for(let n=0;n<last;n++)next.push(add(stage,fresh,X(n),Y(n),-.06));
    let years=0,shown=false;
    const target=n=>!shown?.02:((n?military:interest+L.rolled(years))/1000);
    const pose=()=>{
      for(let n=0;n<2;n++){bars[n][0].scale.y=height[n];bars[n][1].position.y=1.36+height[n];}
      for(let n=0;n<last;n++){
        const u=turned[n],a=notes[n],b=next[n];
        a.visible=u<.6;a.position.y=Y(n)-.5*u;a.position.z=-.06+.7*u;
        b.visible=u>.3;b.position.y=Y(n)+.4*(1-u);b.position.z=-.06+.5*(1-u);
      }
    };
    return {
      clear(){years=0;shown=false;},
      reveal(){shown=true;},
      renew(n){years=n;},
      snap(){for(let n=0;n<2;n++)height[n]=target(n);for(let n=0;n<last;n++)turned[n]=n<turns[years]?1:0;pose();},
      animate(dt,t,calm){
        const f=ease(dt,5,calm);
        for(let n=0;n<2;n++)height[n]+=(target(n)-height[n])*f;
        for(let n=0;n<last;n++)turned[n]+=((n<turns[years]?1:0)-turned[n])*f;
        pose();
      }
    };
  };
  // Car 5. Ten tokens hold up two ships. Take a token and a piece of the fleet goes with it.
  const fleet=(stage,k)=>{
    const p=[],flag=[box(-.32,.6,0,.033,.73,.035,cream),box(-.2,.9,0,.22,.133,.047,amber)],
      funnel=[drum(.28,.67,0,.11,.24,red),box(.28,.793,0,.232,.052,.213,cream),box(.28,.912,0,.258,.044,.251,ink)],
      house=[box(.14,.42,0,.66,.35,.41,cream),box(.14,.64,0,.77,.087,.45,copper)],
      deck=[box(0,.13,0,1.35,.13,.54,red),box(0,.228,0,1.32,.061,.57,gold)],hull=[box(0,0,0,1.14,.16,.47,iron)];
    for(let n=-1;n<=1;n++)house.push(box(.14+n*.2,.46,.22,.124,.14,.034,iron));
    for(let n=-2;n<=2;n++)deck.push(plate(n*.233,.131,.263,.044,.026,ink),ring(n*.233,.131,.297,.048,.008,gold));
    const shapes=[flag,funnel,house,deck,hull].map(a=>mesh(...a)),ships=[-.74,.74].map(x=>add(stage,null,x,1.47,-.06));
    const parts=[],tokens=[],coin=mesh(plate(0,0,0,.115,.05,gold),ring(0,0,.055,.08,.011,brass));
    for(let n=0;n<10;n++){
      parts.push(add(ships[n%2],shapes[Math.floor(n/2)]));
      tokens.push(add(stage,coin,(4.5-n)*.3,1.17,.45));
    }
    // Two keels on the slip, ribs up and no plating yet.
    const keel=[box(0,0,0,1.2,.08,.12,iron)];
    for(let n=-3;n<=3;n++)for(const s of [-1,1])keel.push(beam(n*.17,.02,s*.05,n*.17,.38,s*.2,.03,copper));
    for(const s of [-1,1])keel.push(box(0,.38,s*.2,1.1,.03,.03,brass));
    const yard=[-.74,.74].map(x=>add(stage,mesh(...keel),x,1.6,-.02));
    const bill=mesh(plate(0,0,0,.13,.05,red),plate(0,0,.04,.07,.02,"#ffd9b0"),...[0,1,2,3].map(j=>M.turnedZ(box(0,.12,.01,.05,.05,.07,ink),j*pi/2)));
    const bills=[-.74,.74].map(x=>add(stage,bill,x,2.22,.2));
    for(let n=0;n<4;n++)for(let j=-11;j<=11;j++){
      const a=n*1.85+j*.76;
      p.push(box(j*.139,1.2+n*.047+.048*Math.cos(a),-.24+n*.174,.144,.181,.186,n===3 && j%5===1?"#abd7cf":n%2?jade:"#227895",.54));
    }
    add(stage,mesh(...p));
    const gone=new Float32Array(10);
    let taken=0,building=false,owed=false;
    const pose=t=>{
      for(let n=0;n<10;n++){
        const u=gone[n],s=1-u;
        tokens[n].visible=parts[n].visible=u<.97;
        tokens[n].position.y=1.17+.5*u;tokens[n].scale.x=tokens[n].scale.y=tokens[n].scale.z=s;
        parts[n].scale.x=parts[n].scale.y=parts[n].scale.z=s;
      }
      for(let n=0;n<2;n++){
        ships[n].position.y=1.47+.045*Math.sin(t*1.4+n);ships[n].rotation.z=.04*Math.sin(t+n);
        yard[n].visible=building;bills[n].visible=owed;bills[n].position.y=2.22+.03*Math.sin(t*2+n);
      }
    };
    return {
      clear(){taken=0;building=owed=false;},
      take(n){taken=n;building=n===10;owed=false;},
      cancel(){owed=true;},
      snap(){for(let n=0;n<10;n++)gone[n]=n<taken?1:0;pose(0);},
      animate(dt,t,calm){
        const f=ease(dt,7,calm);
        for(let n=0;n<10;n++)gone[n]+=((n<taken?1:0)-gone[n])*f;
        pose(calm?0:t);
      }
    };
  };
  // What each beat says and asks. `ui` is the control strip in poker-journey.js.
  const playChutes=(ui,m)=>{
    let said=5;
    const share=L.receipts/L.outlays*10,cash=v=>"$"+v.toFixed(2);
    const chosen=[];
    const outcome=kept=>{
      const {given}=BL.pokerDispatch.pour(chosen);
      if(kept){m.short();ui.gauge(0);}
      else{m.borrow();ui.gauge(L.deficit);}
      ui.label(kept?"NOTHING BORROWED":T.borrowed+" TOKENS BORROWED");
      ui.finish(kept?"MODEL":"FACT",kept?"The train stops, and somebody goes without. "+(given[2]<T.lines[2]?"Short-changing interest is a default. ":"")+"In "+L.year+" Washington borrowed instead."
        :"Every chute is full, and "+T.borrowed+" tokens are owed. That is how "+L.year+" went: "+money(L.deficit)+" borrowed.");
    };
    const settle=()=>{
      const {given}=BL.pokerDispatch.pour(chosen),short=[];
      for(let j=0;j<8;j++)if(given[j]<T.lines[j])short.push(names[j]+" "+(T.lines[j]-given[j]));
      ui.clear();ui.say("The tray is empty and you are "+T.borrowed+" short. Now what?");
      ui.tell("","Short: "+short.join(" · "));m.short();ui.label(T.borrowed+" SHORT");
      ui.key("Leave them short",()=>outcome(true));
      ui.key("Borrow "+T.borrowed,()=>outcome(false));
      ui.key("Pour again",pour);
    };
    const pour=()=>{
      chosen.length=0;m.clear();ui.clear("rail-chutes");ui.gauge(L.deficit);ui.label(T.receipts+" TOKENS");
      ui.say("You have "+T.receipts+" tokens. The chutes want "+T.outlays+". Each is $100 billion. Who gets paid first?");
      ui.tell("",T.receipts+" tokens left");
      names.forEach((name,j)=>{
        const b=ui.key(name+" "+T.lines[j],()=>{
          const before=BL.pokerDispatch.pour(chosen);chosen.push(j);
          const now=BL.pokerDispatch.pour(chosen);
          m.fill(j,now.given[j]-before.given[j]);b.disabled=true;
          ui.tell("",now.left+" tokens left");ui.label(now.left+" LEFT");
          if(!now.left)settle();
        });
      });
    };
    ui.say("Of every $10 Washington spends, how much comes from taxes and other receipts?");
    ui.slide("Dollars out of ten",0,10,.5,said,v=>{said=v;ui.tell("",cash(v)+" of every $10");},cash);
    ui.key("Lock it in",()=>{
      pour();ui.tell("FACT","It was "+cash(share)+". You said "+cash(said)+".");
    });
  };
  const playLoans=(ui,m)=>{
    let years=0;
    const due=()=>{const [amount,rate]=L.notes.due[years];return money(amount)+" falls due in fiscal "+(L.year+1+years)+". It pays "+rate.toFixed(1)+"%.";};
    const roll=()=>{
      ui.clear();ui.say("These are Washington’s old loans, $1 trillion a slip. Some come due every year.");
      ui.tell("FACT",due());
      const pay=ui.key("Pay them off",()=>{
        const n=Math.round(L.notes.due[years][0]/100);
        ui.tell("MODEL","That takes "+n+" tokens. You are already "+T.borrowed+" short.");ui.label("NOTHING SPARE");ui.thud();
      });
      const renew=ui.key("Renew them",()=>{
        years++;m.renew(years);
        const extra=Math.round(L.rolled(years));
        ui.gauge(L.deficit+L.rolled(years));ui.label("INTEREST +$"+extra+"BN");
        if(years<L.notes.due.length)ui.tell("MODEL","New rate "+L.notes.renewal.toFixed(1)+"%. Interest is up $"+extra+" billion a year. Next, "+due());
        else{
          pay.disabled=renew.disabled=true;
          ui.finish("MODEL","Interest now costs $"+extra+" billion more a year on the same loans, and you borrow that too. Old cheap loans came due at new prices.");
        }
      });
    };
    const answer=right=>{
      m.reveal();roll();ui.label("$"+(interest/1000).toFixed(2)+"T / $"+(military/1000).toFixed(2)+"T");
      ui.say((right?"Right. ":"")+"Interest cost "+money(interest)+", the military "+money(military)+". Now the old loans come due, $1 trillion a slip.");
    };
    ui.say("Before you pay it off: which cost Washington more last year?");
    ui.key("Interest",()=>answer(true));ui.key("The military",()=>answer(false));
  };
  const playFleet=(ui,m)=>{
    let said=.5;
    const left=n=>L.deficit-military*n/10,trillions=v=>"$"+v.toFixed(1)+" trillion";
    const lift=()=>{
      ui.clear();ui.say("Each token is a tenth of the military. Take them off and watch the gauge.");
      let cancel=null;
      const show=n=>{
        m.take(n);ui.gauge(left(n),said*1000);ui.label("$"+(left(n)/1000).toFixed(2)+"T BORROWED");
        if(cancel)cancel.disabled=n<10;
        if(n<10){ui.tell("MODEL",n+" of 10 gone. Still borrowing "+money(left(n))+" a year.");return;}
        ui.finish("MODEL","No military at all, and we still borrow "+money(left(10))+". You said "+trillions(said)+". That is HOLD, not STOP. The train keeps rolling.");
        if(!cancel)cancel=ui.key("Cancel two half-built ships",()=>{
          m.cancel();ui.thud();ui.tell("MODEL","Cancelled. The yard still sends a bill for the steel it has cut.");
        });
      };
      ui.slide("Military tokens removed",0,10,1,0,show,n=>n+" of 10");
    };
    ui.say("Take away the whole military. How much would Washington still borrow each year?");
    ui.slide("Still borrowed, in trillions",0,2,.1,said,v=>{said=v;ui.gauge(L.deficit,v*1000);ui.tell("",trillions(v)+" a year");},trillions);
    ui.key("Lock it in",lift);
  };
  const [results,,statement,average]=L.sources;
  const fixes={
    1:{question:"What if we just spent what we take in?",plate:"SPEND WHAT WE TAKE IN?",build:chutes,play:playChutes,
      evidence:[["FACT","Receipts, spending and borrowing for fiscal "+L.year+", rounded to $100 billion tokens.",results],
        ["MODEL","Filling chutes in order is our game. Congress and the law decide who is paid."]]},
    2:{question:"What if we just paid it off?",plate:"JUST PAY IT OFF?",build:loans,play:playLoans,
      evidence:[["FACT","Net interest and national defense, fiscal "+L.year+".",results],
        ["FACT","Notes and bonds by due date, and the rate each pays.",statement],
        ["FACT","The brass strip: the average rate on marketable debt each September.",average],
        ["MODEL","Every loan is renewed at "+L.notes.renewal.toFixed(1)+"%, the average on notes sold from July to September "+L.year+". The extra interest is added to the year’s borrowing. Short-term bills and inflation-linked debt are left out."]]},
    5:{question:"What if we just cut the military?",plate:"CUT THE MILITARY?",build:fleet,play:playFleet,
      evidence:[["FACT","National defense spending and borrowing, fiscal "+L.year+".",results],
        ["MODEL","The cut is taken straight off that year’s borrowing. It leaves out what it would do to jobs, taxes and growth."],
        ["MODEL","HOLD is about "+money(L.hold)+" a year. Borrow that much and the debt grows no faster than CBO expects the economy to.",L.sources[4]]]}
  };
  BL.pokerFixes={fixes,kit,gauge,turns,slips};
})();
