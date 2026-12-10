// The terrace's polar bear. Sculpt in metres with the paws planted, then lean its upper body
// into the swipe. Both renderers draw the same continuous casting and swept crystal claws.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,rgb=BL.math.hexToRgb,radius=BL.pokerFloor.MEDALLIONS[0].r,scale=2.10;
  const lean=y=>{const t=Math.max(0,y-1.2);return .34*t+.08*t*t;};
  const model=M.variants(lite=>{
    const step=lite?.065:.034,ox=-1.18,oy=.22,oz=-.83;
    const nx=Math.ceil(2.36/step),ny=Math.ceil(2.83/step),nz=Math.ceil(2.65/step);
    const field=new Float32Array(nx*ny*nz).fill(1);
    // Each cut or mass touches only the cells in its own bounding box. Work in the
    // unbent coordinates so that the jaws, shoulders and wrists share the spine's lean.
    const stamp=(lo,hi,blend,cut,distance)=>{
      const pad=blend+step*2;
      const start=(v,origin)=>Math.max(0,Math.floor((v-pad-origin)/step));
      const end=(v,origin,n)=>Math.min(n-1,Math.ceil((v+pad-origin)/step));
      const x0=start(lo[0],ox),x1=end(hi[0],ox,nx),y0=start(lo[1],oy),y1=end(hi[1],oy,ny);
      for(let j=y0;j<=y1;j++){
        const y=oy+j*step,shift=lean(y),z0=start(lo[2]+shift,oz),z1=end(hi[2]+shift,oz,nz);
        for(let k=z0;k<=z1;k++){
          const z=oz+k*step-shift,base=nx*(j+ny*k);
          for(let i=x0;i<=x1;i++){
            const old=cut?-field[base+i]:field[base+i],d=distance(ox+i*step,y,z);
            const h=Math.max(0,blend-Math.abs(old-d)),v=Math.min(old,d)-h*h/(4*blend);
            field[base+i]=cut?-v:v;
          }
        }
      }
    };
    const oval=(x,y,z,a,b,c,blend=.06,cut=false)=>{
      const r=Math.min(a,b,c);
      stamp([x-a,y-b,z-c],[x+a,y+b,z+c],blend,cut,(px,py,pz)=>{
        const u=(px-x)/a,v=(py-y)/b,w=(pz-z)/c;
        return (Math.sqrt(u*u+v*v+w*w)-1)*r;
      });
    };
    const limb=(a,b,r,s,blend)=>{
      const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],len=Math.hypot(dx,dy,dz);
      const ux=dx/len,uy=dy/len,uz=dz/len,slope=(r-s)/len,side=Math.sqrt(1-slope*slope);
      stamp(a.map((v,i)=>Math.min(v-r,b[i]-s)),a.map((v,i)=>Math.max(v+r,b[i]+s)),blend,false,(x,y,z)=>{
        x-=a[0];y-=a[1];z-=a[2];
        const along=x*ux+y*uy+z*uz,perp=Math.sqrt(Math.max(0,x*x+y*y+z*z-along*along));
        const tangent=along-perp*slope/side;
        if(tangent<0)return Math.sqrt(x*x+y*y+z*z)-r;
        if(tangent>len)return Math.hypot(perp,along-len)-s;
        return perp*side+along*slope-r;
      });
    };
    // Broad plantigrade feet, bent hocks, heavy hips and a high shoulder hump.
    for(const side of [-1,1]){
      const x=.30*side;
      oval(x,.47,.13,.17,.10,.28);
      limb([x,.53,.01],[side*.33,.93,.11],.135,.19,.09);
      limb([side*.33,.93,.11],[side*.27,1.37,-.07],.19,.34,.14);
      for(let i=-2;i<=2;i++)oval(x+i*.057,.457,.32-.013*Math.abs(i),.043,.058,.087,.024);
    }
    limb([0,1.27,-.09],[0,2.05,.08],.47,.50,.17);
    oval(0,1.53,.04,.51,.55,.44,.15);
    oval(0,2.22,-.13,.44,.32,.35,.14);
    limb([0,2.10,.14],[0,2.4,.40],.38,.27,.12);
    oval(0,2.52,.44,.29,.26,.30,.08);
    limb([0,2.55,.60],[0,2.58,.92],.15,.095,.06);
    limb([0,2.39,.55],[0,2.23,.80],.12,.072,.047);
    oval(0,2.41,.76,.092,.077,.185,.025,true);
    for(const side of [-1,1]){
      oval(side*.19,2.74,.36,.085,.080,.045,.047);
      oval(side*.19,2.75,.405,.048,.052,.026,.012,true);
      oval(side*.135,2.655,.61,.102,.046,.095,.045);
      oval(side*.144,2.615,.659,.039,.029,.039,.012,true);
      oval(side*.21,2.46,.47,.112,.133,.14,.041);
      // Overlapping cheek ruffs narrow toward the jaw, under the heavier brow.
      limb([side*.223,2.54,.44],[side*.27,2.43,.405],.079,.041,.036);
      limb([side*.23,2.49,.41],[side*.243,2.365,.355],.085,.036,.043);
      limb([side*.27,2.26,.25],[side*.32,2.09,.31],.16,.13,.08);
      oval(side*.19,1.94,.426,.235,.19,.155,.087);
      oval(side*.24,1.37,.25,.19,.27,.17,.09);
    }
    const claws=M.geometry(),features=M.geometry();
    const sweep=(g,points,color,axis)=>BL.pokerBull.detail(g,points.map(([x,y,z,a,b])=>[x,y,z+lean(y),a,b]),rgb(color),axis,lite?2:4,lite?6:10);
    const arms=[
      [[.42,2.02,.10],[.80,2.12,.30],[.88,2.56,.50]],
      [[-.42,2,.14],[-.70,1.94,.48],[-.72,2.30,.82]]
    ];
    for(const [shoulder,elbow,wrist] of arms){
      limb(shoulder,elbow,.25,.168,.13);
      limb(elbow,wrist,.168,.12,.09);
      const dir=wrist.map((v,i)=>v-elbow[i]),length=Math.hypot(...dir);
      const [ux,uy,uz]=dir.map(v=>v/length);
      const [wx,wy,wz]=wrist;
      oval(wx+.08*ux,wy+.10*uy,wz+.10*uz,.151,.145,.115,.075);
      // The metacarpal pad and separate toe pads face the visitor as the paw opens.
      oval(wx,wy+.085*uy,wz+.10*uz+.085,.113,.087,.052,.026);
      for(let i=-2;i<=2;i++){
        const x=wx+i*.057,y=wy+(.18-.014*Math.abs(i))*uy,z=wz+.16*uz;
        oval(x,y,z,.044,.068,.055,.025);
        oval(x,y+.008,z+.047,.028,.036,.024,.016);
        sweep(claws,[[x,y,z,.027,.027],[x+.009*ux,y+.061*uy,z+.073,.021,.019],
          [x+.012*ux,y+.064*uy,z+.118,.009,.011],[x+.014*ux,y+.047*uy,z+.146,.002,.002]],"#c7e5ed",[1,0,0]);
      }
    }
    for(const side of [-1,1]){
      for(let i=-2;i<=2;i++){
        const x=.30*side+i*.057,z=.37-.014*Math.abs(i);
        sweep(claws,[[x,.46,z,.024,.024],[x,.467,z+.043,.018,.018],[x,.438,z+.10,.002,.002]],"#b6d6e1",[1,0,0]);
      }
      // Upper canines and smaller incisors stay sharp at either mesh resolution.
      sweep(claws,[[side*.073,2.51,.855,.028,.032],[side*.071,2.45,.869,.020,.020],[side*.062,2.388,.891,.002,.002]],"#e3f4f7",[1,0,0]);
      sweep(features,[[side*.091,2.45,.656,.014,.015],[side*.088,2.368,.695,.019,.013],[side*.066,2.29,.742,.012,.009]],"#99c5cd",[1,0,0]);
      sweep(claws,[[side*.058,2.265,.78,.022,.023],[side*.055,2.338,.80,.014,.012],[side*.05,2.38,.807,.002,.002]],"#d5ecf2",[1,0,0]);
      sweep(features,[[side*.142,2.606,.648,.011,.011],[side*.146,2.615,.663,.024,.018],[side*.147,2.624,.673,.012,.009]],"#78acbf",[1,0,0]);
    }
    sweep(features,[[0,2.595,.956,.068,.047],[0,2.601,.997,.077,.045],[0,2.594,1.027,.055,.028]],"#6f9bb0",[1,0,0]);
    // Tiny cutters leave the two nostrils and lip folds readable inside the glass snout.
    for(const side of [-1,1]){
      sweep(features,[[side*.041,2.607,1.011,.012,.011],[side*.048,2.61,1.024,.016,.010],[side*.054,2.612,1.028,.006,.006]],"#6893a4",[1,0,0]);
      for(let i=0;i<3;i++){
        const x=side*(.013+i*.017),y=2.509-.007*i;
        sweep(claws,[[x,y,.935-i*.008,.010,.011],[x,y-.036,.941-i*.008,.003,.003]],"#d6edf2",[1,0,0]);
      }
    }
    // Plane both soles at the same height before extracting the skin. Read the
    // occupied spans of each vertical column so a walker can pass under a paw.
    const soleY=.405,columns=new Uint32Array(nx*nz+1),edges=[];
    for(let k=0;k<nz;k++)for(let i=0;i<nx;i++){
      const column=i+nx*k;
      columns[column]=edges.length;
      let prev=1;
      for(let j=0;j<ny;j++){
        const at=i+nx*(j+ny*k),y=oy+j*step;
        const d=field[at]=Math.max(field[at],soleY-y);
        if((prev<0)!==(d<0))edges.push(y-step+step*prev/(prev-d));
        prev=d;
      }
    }
    columns[nx*nz]=edges.length;
    const spans=Float32Array.from(edges);
    const skin=BL.pokerBull.surface(field,nx,ny,nz,ox,oy,oz,step,rgb("#89c0d2"));
    skin.smooth=true;
    // Preserve the sculpting field for the optical pass. Each tile holds one z slice.
    // The front surface is already rasterized; the shader follows only the ray inside it.
    if(!lite && typeof CanvasRenderingContext2D!=="undefined"){
      const columns=Math.ceil(Math.sqrt(nz)),canvas=document.createElement("canvas");
      canvas.width=nx*columns;canvas.height=ny*Math.ceil(nz/columns);
      const ctx=canvas.getContext("2d"),image=ctx.createImageData(canvas.width,canvas.height);
      for(let k=0;k<nz;k++)for(let j=0;j<ny;j++){
        let pixel=4*((Math.floor(k/columns)*ny+j)*canvas.width+(k%columns)*nx);
        for(let i=0;i<nx;i++,pixel+=4){
          image.data[pixel]=Math.round(128+Math.max(-.635,Math.min(.635,field[i+nx*(j+ny*k)]))*200);
          image.data[pixel+3]=255;
        }
      }
      ctx.putImageData(image,0,0);
      skin.imageSurface={canvas,rect:[0,0,1,1],smooth:true,curve:[-4,step,columns],
        atlasMin:[ox,oy,oz],atlasMax:[nx,ny,nz],version:1};
    }
    claws.smooth=features.smooth=true;
    for(const g of [skin,claws,features]){
      g.carvedIce=true;g.glassGrazing=.70;g.glassOpacity=g===skin?.66:.52;
    }
    return {meshes:[skin,claws,features].map(BL.pokerMarble.staticMesh),soleY,ox,oz,nx,nz,step,columns,spans};
  });
  const build=(deck,add,lite,z)=>{
    const pedestal=add(deck,null,0,0,z),n=lite?24:56;
    const course=(profile,color,segments=n)=>{
      const g=M.lathe({profile,color,segments});
      g.carvedIce=true;g.glassOpacity=.80;g.glassGrazing=.54;
      add(pedestal,BL.pokerMarble.staticMesh(g));
    };
    course([[0,.012],[radius-.10,.012],[radius,.08],[radius,.16],[radius-.13,.22]],"#4c829a");
    course([[radius-.13,.22],[radius-.16,.27],[radius-.08,.33],[radius-.08,.47],[radius-.19,.54],[0,.54]],"#a4ccda",lite?16:32);
    const cast=model(lite),mount=add(pedestal,null,0,.54-cast.soleY*scale,-.39);
    mount.scale.x=mount.scale.y=mount.scale.z=scale;
    for(const mesh of cast.meshes)add(mount,mesh);
    const quote=BL.pokerHall.floatingQuote(deck,0,6.36,z);
    let cosine=1,sine=0;
    // World-space heights. A finite head asks whether the body intersects the
    // casting above stepping height. Ground queries consider only reachable tops.
    const surfaceAt=(x,worldZ,feet,head=-Infinity)=>{
      const dz=worldZ-z;
      if(Math.abs(x)>4 || Math.abs(dz)>4)return -Infinity;
      const lx=cosine*x-sine*dz,lz=sine*x+cosine*dz,base=deck.position.y;
      const r=Math.hypot(lx,lz),stepTop=feet+BL.pilot.WALK.step;
      const platform=r<=radius-.19?.54:r<=radius-.08?.47+.07*(radius-.08-r)/.11:
        r<=radius?.16+.06*(radius-r)/.13:-Infinity;
      let top=base+platform;
      if(top>stepTop){if(head>base)return Infinity;top=-Infinity;}
      const i=Math.round((lx/scale-cast.ox)/cast.step),k=Math.round(((lz-mount.position.z)/scale-cast.oz)/cast.step);
      if(i<0 || k<0 || i>=cast.nx || k>=cast.nz)return top;
      const column=i+k*cast.nx,origin=base+mount.position.y;
      for(let j=cast.columns[column];j<cast.columns[column+1];j+=2){
        const hi=origin+scale*cast.spans[j+1];
        if(hi<=stepTop)top=Math.max(top,hi);
        else if(origin+scale*cast.spans[j]<head)return Infinity;
      }
      return top;
    };
    const update=(yaw,snap,now,camera)=>{
      pedestal.rotation.y=yaw;cosine=Math.cos(yaw);sine=Math.sin(yaw);
      quote(snap,now,camera,yaw+Math.PI);
    };
    return {pedestal,surfaceAt,update};
  };
  BL.pokerIceBear={radius,build};
})();
