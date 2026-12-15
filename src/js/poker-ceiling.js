// The two decks share a transaction stream. The gallery turns the hall's glazed
// channel upside down: code runs along a bed cut up into the slab and down its
// walls to a brass lip and a clear pane. It splits around the refrigerator's
// mount as the hall's splits around the bull.
(()=>{
  "use strict";
  const BL=window.BL,M=BL.models,S=BL.scene,F=BL.pokerFloor,I=BL.pokerIce;
  const tau=2*Math.PI,mesh=BL.pokerMarble.staticMesh;
  const {CHANNEL_HALF,FORK,CODE_BED}=F.gallery;
  // The ceiling can use the whole space between the ice shelves. The bed stays
  // just under the stone of the hall's own channel, and the banks come down past
  // the slab to the first ice for the rest of their depth.
  const half=2.86,spread=half/CHANNEL_HALF,projection=2.12;
  const RISE=1,LIP=.42,LIP_WIDTH=.1,tall=RISE+LIP;
  const bendSteps=lite=>lite?24:64;
  // Only the outer margin and end rows disappear into the slab.
  const glacier=function* (add,lite,slice,cx,top,rear,front){
    const random=BL.math.mulberry32(4186);
    const blue=["#345c78","#527e9a","#6997ae","#93bbce","#b3d7e7","#dff7ff"].map(BL.math.hexToRgb);
    const ice=g=>{
      g.castShadow=false;
      return mesh(I.frosted(I.material(g,lite)));
    };
    for(const side of [-1,1]){
      const n=lite?52:108,m=lite?6:14,skin=M.geometry(),parts=[skin];
      let last;
      for(let i=0;i<=n;i++){
        const t=i/n,z=rear+(front-rear)*t;
        // Start the ice against the brass, so it never covers the channel's wall.
        const edgeX=course(z,half)+LIP_WIDTH-.04+.12*random();
        // Keep the outer facets inside the gallery walls at both suites.
        const limit=10.96+.4*Math.cos(z*.72)+.24*random();
        const width=(limit-edgeX)*Math.pow(Math.sin(t*Math.PI),.45)*
          (.78+.075*Math.sin(t*31)+.06*Math.cos(t*49)+random()*.085)+.4;
        const row=[];
        for(let j=0;j<=m;j++){
          const u=j/m,v=u+(j>0&&j<m?(random()-.5)*.68/m:0);
          const x=side*(edgeX+v*width),Z=z+(i&&i<n&&j?(random()-.5)*.61:0);
          const mount=Math.max(0,1-Math.hypot(x,Z)/8);
          const edge=Math.min(1,m-j,i,n-i);
          const d=.63+.4*random()+.28*Math.sin(v*21+t*12)+mount*.91+.42*(1-t);
          const h=j?-d:-LIP-.02-.16*random();
          row.push(M.pushVert(skin,x,edge?h:.09,Z));
          if(!j){
            // The brass hides this face above the lip. Canvas would sort it in front.
            row.back=M.pushVert(skin,x,lite?-LIP:.09,Z);
            if(i){
              const a=last[0],b=row[0];
              const wall=[a,b,row.back,last.back];
              M.face(skin,side>0?wall:wall.reverse(),blue[3],{emissive:.37});
            }
          }
          if(!i || !j)continue;
          const a=last[j-1],b=last[j],c=row[j],e=row[j-1];
          const shade=Math.min(4,Math.floor(random()*3)+((j+i)%5===0?1:0)+(mount>.4?1:0));
          M.face(skin,side>0?[a,b,c]:[a,c,b],blue[shade],{emissive:.31});
          M.face(skin,side>0?[a,c,e]:[a,e,c],blue[shade+1],{emissive:.31});
        }
        if(last && i>2 && i<n-1){
          const at=k=>skin.verts.slice(k*3,k*3+3);
          if(i%3===1 || Math.abs(z)<6)parts.push(I.icicles([at(last[1]),at(row[1])],7,.44+random()*.86,179+i,lite));
          if(i%5===0 && !lite)parts.push(I.rimeCrust(row.slice(1,m-1).map(at)));
        }
        last=row;
      }
      add(ice(M.merge(...parts)),cx,top);
      yield* BL.buildTasks.pause(slice);
    }
    // Break up the ice jacket into flutes that narrow towards the shaft.
    // Keep the top tucked inside the copper ring and the bottom clear of the rotor.
    const segments=lite?24:72;
    const jacket=M.lathe({segments,profile:[[1.36,-2.48],[1.61,-2.18],[1.73,-1.69],
      [1.76,-1.24],[1.81,-.72],[1.78,-.39],[1.4,0]],color:"#83b0c7",emissive:.31});
    const collar=[jacket],v=jacket.verts;
    for(let i=0;i<segments;i++){
      const a=tau*i/segments,flute=.05*Math.sin(7*a)+.04*Math.cos(13*a)+.1*(random()-.5);
      for(let k=3*(segments+i);k<v.length;k+=3*segments){
        if(v[k+1]>-.5)break;
        const swell=flute+.08*(random()-.5);
        v[k]+=Math.cos(a)*swell;
        v[k+1]+=.13*Math.sin(5*a)+.14*(random()-.5);
        v[k+2]+=Math.sin(a)*swell;
      }
    }
    for(let i=0;i<24;i++){
      const p=t=>{
        const a=t*tau/24;
        return [1.6*Math.cos(a),-1.69+.13*Math.sin(5*a),1.6*Math.sin(a)];
      };
      collar.push(I.icicles([p(i),p(i+1)],6,1.04+random()*.79,330+i,lite));
    }
    // Match every vertex on the inside of the split. The ice thickens
    // between the channel's brass edge and the recessed lip of the flange.
    const inset=M.geometry(),rows=2*FORK*bendSteps(lite)/BL.pokerHall.CODE_LENGTH,cols=lite?4:8;
    for(const side of [-1,1]){
      const noise=BL.math.mulberry32(4189);
      let last,root;
      for(let i=0;i<=rows;i++){
        const z=FORK*(2*i/rows-1),x=course(z,0),r=Math.hypot(x,z),row=[];
        const start=(BL.pokerQuantum.rimRadius-.12)/r;
        const a=Math.atan2(z,side*x),lobes=Math.sin(4*a)**2;
        const ridge=.37+.31*lobes+.09*Math.cos(15*a)+.11*(r-inner);
        for(let j=0;j<=cols;j++){
          const t=j/cols,k=start+(1-LIP_WIDTH/r-start)*t;
          const relief=Math.sin(Math.PI*t)**2*(ridge+.15*(noise()-.5));
          const h=.11*(1-t)+LIP*t+relief;
          row.push(M.pushVert(inset,side*x*k,-h,z*k));
          if(!i || !j)continue;
          const a=last[j-1],b=last[j],c=row[j],d=row[j-1];
          const shade=j<=cols/2?2:1;
          M.face(inset,side>0?[a,b,c]:[a,c,b],blue[shade],{emissive:.3});
          M.face(inset,side>0?[a,c,d]:[a,d,c],blue[shade+1],{emissive:.34});
        }
        // Plant clusters just inside the crest. Leave the axes open so the
        // mounting bolts read through the gaps from either gallery rail.
        if(i%(rows/24)===0){
          const k=row[cols/2]*3,point=inset.verts.slice(k,k+3);
          point[1]+=.15;
          if(root && Math.abs(z-.25)<4.5){
            const mid=Math.atan2(z-.25,course(z-.25,0));
            const growth=Math.sin(4*mid)**2;
            if(growth>.12){
              const length=.45+growth*(.83+.65*random());
              collar.push(I.icicles([root,point],5,length,450+i+side,lite));
            }
          }
          root=point;
        }
        last=row;
      }
    }
    add(ice(M.merge(...collar,inset)),cx,top);
  };
  // The rim includes the proud gold bead. Both banks are concentric arcs,
  // then cubic curves tangent to the arc and to the straight run at FORK.
  // The same curve guides each live packet at its own offset into the lane.
  const inner=BL.pokerQuantum.rimRadius+.8,join=.75,run=Math.sqrt(1-join*join);
  const course=(z,offset,packet,node)=>{
    const d=Math.abs(z);
    if(d>=FORK)return offset;
    const radius=inner+offset,arc=join*radius;
    let x,slope;
    if(d<=arc){
      x=Math.sqrt(radius*radius-d*d);
      slope=-d/x;
    }else{
      const length=FORK-arc,u=(d-arc)/length,t=1-u;
      const h=radius*run-offset,k=2*h-length*join/run;
      x=offset+t*t*(h+k*u);
      slope=t*(t*k-2*(h+k*u))/length;
    }
    if(node)node.rotation.y=packet.turn+Math.atan(Math.sign(packet.lane*z)*slope);
    return x;
  };
  // Rows along the gallery: fine round the split, a tile at a time elsewhere.
  const rowsOf=(rear,front,lite)=>{
    const rows=[],step=BL.pokerHall.CODE_LENGTH,bend=step/bendSteps(lite);
    for(let z=-FORK;z>rear;z-=step)rows.unshift(z);
    rows.unshift(rear);
    for(let i=1;i<=Math.round(2*FORK/bend);i++)rows.push(i*bend-FORK);
    for(let z=FORK+step;z<front;z+=step)rows.push(z);
    rows.push(front);
    return rows;
  };
  // The underside of the slab with the channel cut out of it, about the gallery's
  // centreline. Short faces keep Canvas sorting the opening against its walls.
  const underside=(west,east,rear,front,shelf,lite)=>{
    const g=M.geometry(),margin=inner+half+.25,tints=["#86b4c7","#6596b0","#b2d9e7","#487996"].map(BL.math.hexToRgb);
    const tile=(a,b,c,d)=>{
      const [x,z]=a,ids=[a,b,c,d].map(([x,z])=>M.pushVert(g,x,0,z));
      const tint=lite?Math.sin(x*.47+z*.23)+Math.cos(z*.51-x*.12):0;
      M.face(g,[ids[0],ids[1],ids[2]],tints[tint>0?0:1],{emissive:.29});
      M.face(g,[ids[0],ids[2],ids[3]],tints[tint>.6?2:tint<-.6?3:1],{emissive:.29});
    };
    for(const [from,to] of [[west,-margin],[margin,east]])
      for(let x=from;x<to;x+=4)for(let z=rear;z<front;z+=4){
        const X=Math.min(x+4,to),Z=Math.min(z+4,front);
        tile([x,z],[X,z],[X,Z],[x,Z]);
      }
    tile([-margin,rear],[margin,rear],[margin,rear+shelf],[-margin,rear+shelf]);
    tile([-margin,front-shelf],[margin,front-shelf],[margin,front],[-margin,front]);
    const rows=rowsOf(rear+shelf,front-shelf,lite);
    for(let i=1;i<rows.length;i++){
      const z=rows[i-1],Z=rows[i],a=course(z,half),b=course(Z,half),c=course(z,0),d=course(Z,0);
      tile([-margin,z],[-a,z],[-b,Z],[-margin,Z]);
      tile([a,z],[margin,z],[margin,Z],[b,Z]);
      if(c || d)tile([-c,z],[c,z],[d,Z],[-d,Z]);
    }
    return g;
  };
  // A tile of the bed and its walls. Projecting diagonally across the section
  // keeps the glyphs the same size on both, as the hall's lining does. The light
  // falls off from the lip to the foot of each wall, so the depth reads from
  // either deck. Each row of a side starts with the two edges of the bed.
  const WALL=[.34,.46,.64,.86],FOOT=.7;
  const sheet=(start,length,lite,offset=0)=>{
    const g=M.geometry(),color=[210,199,183],curved=start<FORK && start+length> -FORK;
    const steps=curved?bendSteps(lite):lite?10:1;
    const vertex=(x,h,v)=>M.pushVert(g,(x+h)/projection,v,(x-h)*Math.SQRT1_2);
    const quad=(s,a,b,c,d,k)=>M.face(g,s>0?[a,b,c,d]:[d,c,b,a],color.map(c=>c*k),{emissive:.85*k});
    for(const s of [-1,1]){
      let last,open;
      for(let i=0;i<=steps;i++){
        const v=offset+i*length/steps,a=course(start+v,0),b=course(start+v,half),row=[];
        // The straight runs have no inner wall, and no shadow down the middle.
        for(const u of [0,1,.12,.88])row.push(vertex(s*(a+(b-a)*u),tall/2,v));
        for(let k=1;k<=WALL.length;k++)for(const x of [a,b])row.push(vertex(s*x,tall/2-tall*k/WALL.length,v));
        if(i){
          const inside=a || open;
          quad(s,last[0],last[2],row[2],row[0],inside?FOOT:1);
          quad(s,last[2],last[3],row[3],row[2],1);
          quad(s,last[3],last[1],row[1],row[3],FOOT);
          for(let k=0;k<WALL.length;k++){
            const up=k?2*k+2:0,down=2*k+4;
            quad(s,row[up+1],last[up+1],last[down+1],row[down+1],WALL[k]);
            if(inside)quad(s,last[up],row[up],row[down],last[down],WALL[k]);
          }
        }
        last=row;open=a;
      }
    }
    g.castShadow=false;
    return g;
  };
  // Brass along both banks, its outer cheek closing the step down from the slab,
  // and one clear pane across the opening.
  const glazing=(rear,front,lite)=>{
    const frame=M.geometry(),pane=M.geometry(),rows=rowsOf(rear,front,lite);
    const brass=BL.math.hexToRgb("#b8893b"),bright=BL.math.hexToRgb("#f1b95d"),glass=BL.math.hexToRgb("#bad3d4");
    const foot=-LIP-.035,floor=-LIP-.01,back=lite?-LIP:.02;
    const band=(g,s,a,b,c,d,color,emissive)=>{
      const ids=[a,b,c,d].map(([x,y,z])=>M.pushVert(g,s*x,y,z));
      M.face(g,s>0?ids:ids.reverse(),color,{emissive});
    };
    for(let i=1;i<rows.length;i++){
      const z=rows[i-1],Z=rows[i],a=course(z,0),b=course(Z,0),c=course(z,half),d=course(Z,half);
      const C=course(z,half+LIP_WIDTH),D=course(Z,half+LIP_WIDTH);
      const A=Math.max(0,course(z,-LIP_WIDTH)),B=Math.max(0,course(Z,-LIP_WIDTH));
      for(const s of [-1,1]){
        band(pane,s,[a,floor,z],[c,floor,z],[d,floor,Z],[b,floor,Z],glass,.32);
        band(frame,s,[c,foot,z],[C,foot,z],[D,foot,Z],[d,foot,Z],bright,.72);
        band(frame,s,[c,-LIP,z],[c,foot,z],[d,foot,Z],[d,-LIP,Z],brass,.62);
        band(frame,s,[C,foot,z],[C,back,z],[D,back,Z],[D,foot,Z],brass,.4);
        if(!a && !b)continue;
        band(frame,s,[A,foot,z],[a,foot,z],[b,foot,Z],[B,foot,Z],bright,.72);
        band(frame,s,[a,foot,z],[a,-LIP,z],[b,-LIP,Z],[b,foot,Z],brass,.62);
        band(frame,s,[A,back,z],[A,foot,z],[B,foot,Z],[B,back,Z],brass,.4);
      }
    }
    // Carry the brass across both ends, with its back closed toward the window.
    for(const s of [-1,1]){
      const z=s<0?rear:front,Z=z+s*LIP_WIDTH,w=half+LIP_WIDTH;
      const strip=(y,v,Y,V,color,emissive)=>M.face(frame,
        [[-w,y,v],[w,y,v],[w,Y,V],[-w,Y,V]].map(([x,y,z])=>M.pushVert(frame,s*x,y,z)),color,{emissive});
      strip(foot,z,foot,Z,bright,.72);
      strip(foot,Z,back,Z,brass,.4);
      strip(-LIP,z,foot,z,brass,.62);
    }
    pane.glassOpacity=.065;pane.glassGrazing=.2;
    frame.castShadow=pane.castShadow=false;
    return {frame:mesh(frame),pane:mesh(pane)};
  };
  const buildSteps=function* (add,lite,slice,cx,top,rear,front){
    yield* glacier(add,lite,slice,cx,top,rear,front);
    const trim=glazing(rear,front,lite);
    for(const g of [trim.frame,trim.pane]){
      const node=add(g,cx,top);
      if(lite)node.depthBias=-1.8;
    }
    const roof=top+RISE,middle=roof-tall/2,bed=add(null,cx,middle,0),packets=[];
    const period=BL.pokerHall.CODE_LENGTH;
    const strip=sheet(FORK,period,lite);
    const bind=channel=>{
      const shared=new Map();
      // Share the hall atlas and its scrolling offsets, without the pool's
      // amber wash. Canvas uses the unwashed warm sheet past the fork.
      const warm=channel.surface;
      const stream=warm?.rain?{...warm,rain:{...warm.rain,washScale:0,
        get revision(){return warm.rain.revision;}}}:warm;
      const lay=(surface,start)=>{
        const offset=Math.max(0,rear-start),length=Math.min(period,front-start)-offset;
        if(length<=0)return;
        const straight=length===period && (start>=FORK || start+length<=-FORK);
        let geometry=straight && shared.get(surface);
        if(!geometry){
          const g=straight?strip:sheet(start,length,lite,offset);
          geometry={...g,imageSurface:surface};
          if(straight)shared.set(surface,geometry);
        }
        const node=S.createNode({geometry,position:{x:0,y:0,z:start}});
        node.quaternion=BL.pokerHall.codeRotation();
        node.scale.x=projection*Math.SQRT1_2;
        // Keep the hall's floor, just over the bed, behind it on Canvas.
        if(lite)node.depthBias=-1.5;
        S.addChild(bed,node);
      };
      // Fold the code down each end of the bed, on the rows it meets there. Split
      // at the loop's edge so the texture never clamps to a single row.
      const close=(surface,at,side)=>{
        for(let h=0;h<tall-1e-6;){
          const row=at===0?period:at,band=Math.floor(h*WALL.length/tall+1e-6);
          const span=Math.min((band+1)*tall/WALL.length-h,side<0?row:period-row%period);
          const from=side<0?row-span:row%period,g=M.geometry();
          const ids=[[-half,from],[half,from],[half,from+span],[-half,from+span]]
            .map(([x,v])=>M.pushVert(g,(x+tall/2)/projection,v,0));
          M.face(g,ids,[210,199,183].map(c=>c*WALL[band]),{emissive:.85*WALL[band]});
          g.castShadow=false;
          const n=add({...g,imageSurface:surface},cx-tall/2,
            side<0?roof-h-row:roof-h+row%period,side<0?rear:front);
          n.scale.x=projection;
          if(side>0)n.rotation.x=Math.PI;
          h+=span;at=side<0?row-span:(row+span)%period;
        }
      };
      // The hall's change to ice spans the same split here. Continue full periods to the
      // opposite header and clip the two end tiles without stretching the glyphs.
      for(const {start,surface} of channel.lining){
        if(start>=FORK)continue;
        lay(lite?surface:stream,start);
        if(start<=rear && start+period>rear)close(lite?surface:stream,rear-start,-1);
      }
      let last=FORK;
      for(let start=FORK;start<front;start+=period){lay(stream,start);last=start;}
      close(stream,front-last,1);
      for(const p of channel.packets){
        const node=add(p.n.geometry);
        node.rotation.z=Math.PI;packets.push(node);
        if(lite)node.depthBias=-2.1;
      }
    };
    // Stretch only the straight runs. Translate the whole queue as one
    // piece, leaving room for the final assembly to settle against the glass.
    const queue=F.LOCK_WELL.near+2,shift=rear+3.3-F.LOCK_WELL.near;
    const update=(channel,time,calm,painted)=>{
      if(!painted)channel.paint(time,calm);
      for(let i=0;i<packets.length;i++){
        const n=packets[i],packet=channel.packets[i],p=packet.n;
        n.visible=p.visible;
        if(!n.visible)continue;
        const z=p.position.z;
        n.position.z=z>FORK?FORK+(z-FORK)*(front-.34-FORK)/(channel.birth-FORK):
          z< -FORK?z+shift*Math.min(1,(z+FORK)/(queue+FORK)):z;
        if(Math.abs(z)<FORK){
          n.position.x=cx+Math.sign(packet.lane)*course(z,Math.abs(packet.lane)*spread,packet,n);
        }else{
          // Taper back into the vault queue before the first block docks.
          const fan=Math.min(1,Math.max(0,(z-F.LOCK_WELL.near-2)/5));
          n.position.x=cx+p.position.x*(1+(spread-1)*fan*fan*(3-2*fan));
          n.rotation.y=p.rotation.y;
        }
        n.position.y=roof-(p.position.y-CODE_BED);
        n.scale.x=p.scale.x;n.scale.z=p.scale.z;n.scale.y=p.scale.y;
      }
    };
    return {bind,update,bed,packets};
  };
  BL.pokerCeiling=Object.freeze({buildSteps,underside,RISE,LIP});
})();
