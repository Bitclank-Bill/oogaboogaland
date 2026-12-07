// December decorations for the Ember Den's public gaming floor.
(() => {
  "use strict";
  const BL = window.BL, M = BL.models, S = BL.scene, G = BL.pokerGlazing;
  const gold = "#efc26b", red = "#cf2338", pine = "#285c43", light = "#fff0bc";
  const tau = Math.PI * 2, pack = BL.pokerMarble.staticMesh;
  const box = (w, h, d, color, x, y, z) => M.box({ w, h, d, color, offset: { x, y, z } });
  const lathe = (profile, color, segments, emissive = 0) => M.lathe({ profile, color, segments, emissive });
  const bead = (x, y, z, r, color, glow = 0) => M.moved(lathe(
    [[0,-r],[r*.82,-r*.54],[r,0],[r*.82,r*.54],[0,r]], color, 6, glow), x, y, z);

  // The tree and its skirt share one footprint in the arrival corner, clear of the cashier.
  const december = Object.freeze([Object.freeze({
    x: G.SIDE_X - 6.25, z: G.END_Z - 3.1, hx: 2.2, hz: 2.2
  })]);
  const empty = Object.freeze([]);
  const treesFor = (date = new Date()) => date.getUTCMonth() === 11 ? december : empty;

  // A faceted star stands proud of both faces so it catches the light from the aisle.
  const star = r => {
    const g = M.geometry(), front = M.pushVert(g, 0, 0, .31*r), back = M.pushVert(g, 0, 0, -.31*r);
    const ring = Array.from({ length: 10 }, (_, i) => {
      const a = Math.PI/2 + i*tau/10, size = i%2 ? .45*r : r;
      return M.pushVert(g, size*Math.cos(a), size*Math.sin(a), 0);
    });
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i+1)%ring.length], ink = BL.math.hexToRgb(i%2 ? gold : "#ffe6a2");
      M.face(g, [front,a,b], ink, { emissive: .55 }); M.face(g, [back,b,a], ink, { emissive: .55 });
    }
    return g;
  };

  // A folded velvet band with gold along its hem. Each cross section has a front and
  // a back so the fabric keeps its colour under the vault from either approach.
  // Each row is a centre point followed by the vector from that point to the hem.
  const ribbon = rows => {
    const g = M.geometry(), colors = [gold,"#ef3544","#bd132b","#93132b","#bb1e34",gold].map(BL.math.hexToRgb);
    const rings = rows.map(([x,y,z,wx,wy,wz], i) => {
      const before = rows[Math.max(0,i-1)], after = rows[Math.min(rows.length-1,i+1)];
      const dx=after[0]-before[0], dy=after[1]-before[1], dz=after[2]-before[2];
      const nx=dy*wz-dz*wy, ny=dz*wx-dx*wz, nz=dx*wy-dy*wx;
      const fold=.25*Math.hypot(wx,wy,wz)/(Math.hypot(nx,ny,nz)||1);
      return [[1,0],[.80,.30],[0,1],[-1,0],[0,-1],[.80,-.30]].map(([w,n]) =>
        M.pushVert(g,x+w*wx+n*fold*nx,y+w*wy+n*fold*ny,z+w*wz+n*fold*nz));
    });
    for (let i=1;i<rings.length;i++) for (let j=0;j<6;j++) {
      const k=(j+1)%6;
      M.face(g,[rings[i-1][j],rings[i-1][k],rings[i][k],rings[i][j]],colors[j],{emissive:.25});
    }
    return g;
  };

  const bow = (size,lite) => {
    const p=[], steps=lite ? 8 : 14;
    for (const side of [-1,1]) {
      const loop=[];
      for (let i=0;i<=steps;i++) {
        const a=tau*i/steps, spread=(1-Math.cos(a))/2;
        loop.push([side*size*spread, size*(.22*Math.sin(a)+.26*spread),
          size*.28*Math.sin(a), 0, size*(.09+.16*spread), 0]);
      }
      p.push(ribbon(loop),ribbon([
        [0,0,0,size*.10,0,0],
        [side*size*.16,-size*.29,size*.10,size*.12,0,0],
        [side*size*.19,-size*.60,size*.03,size*.14,0,side*size*.04],
        [side*size*.36,-size*.89,size*.12,size*.15,side*size*.09,0]
      ]));
    }
    p.push(M.bevelBox({w:.34*size,h:.30*size,d:.31*size,bevel:.07*size,color:red,emissive:.31}));
    return M.merge(...p);
  };

  // A red or gilt glass ornament with a brass cap, bright shoulder and pointed finial.
  const ornament = (r,color,lite) => M.merge(
    lathe([[0,-1.32*r],[.19*r,-.98*r],[.70*r,-.75*r],[r,-.20*r],[.98*r,.29*r],
      [.71*r,.71*r],[.22*r,.87*r]],color,lite ? 6 : 10,.36),
    lathe([[.24*r,.85*r],[.24*r,1.03*r],[0,1.03*r]],gold,6,.36),
    lathe([[.98*r,.28*r],[.94*r,.37*r]],gold,lite ? 6 : 10,.48)
  );

  const fir = (height,footprint,lite) => {
    const radius=footprint*.91, topper=.51, crown=height-2*topper, bottom=.82;
    const p=[lathe([[0,0],[footprint,0],[footprint*.88,.11],[.36,.25],[.28,bottom+.22]],"#b51e32",lite?16:28,.24)];
    const foliage=M.geometry(), layers=10, tips=lite?10:16, step=(crown-bottom)/layers;
    const greens=["#154430","#1d5438","#276243","#20583b"].map(BL.math.hexToRgb);
    const radiusAt=f=>radius*(1-f)**.79;
    // The shoulders of neighbouring tiers overlap. The ribbons follow their outer
    // silhouette; the skirts and the dark undersides stay visible between windings.
    for (let k=0;k<layers;k++) {
      const f=k/layers, y=bottom+k*step, phase=k*.48, skirt=[], neck=[];
      const shoulder=radiusAt((k+1)/layers)*.90;
      const underside=M.pushVert(foliage,0,y+.16,0);
      for (let j=0;j<2*tips;j++) {
        const a=phase+j*tau/(2*tips), c=Math.cos(a), s=Math.sin(a);
        const reach=radiusAt(f)*(j%2 ? .91 : 1);
        skirt.push(M.pushVert(foliage,reach*c,y+(j%2 ? .16 : 0),reach*s));
        neck.push(M.pushVert(foliage,shoulder*c,Math.min(crown,y+1.13*step),shoulder*s));
      }
      for (let j=0;j<skirt.length;j++) {
        const n=(j+1)%skirt.length;
        M.face(foliage,[skirt[j],neck[j],neck[n],skirt[n]],greens[(k+(j%2))%4]);
        M.face(foliage,[skirt[j],skirt[n],underside],greens[0]);
      }
    }
    p.push(foliage);
    const around=(f,a,pad=0)=>[(radiusAt(f)+pad)*Math.cos(a),bottom+f*(crown-bottom),(radiusAt(f)+pad)*Math.sin(a)];
    // Two strings of lamps wind around the whole tree. Points of warm white alternate
    // with ruby bulbs; big glass ornaments occupy the gaps between strings.
    for (let strand=0;strand<2;strand++) {
      const count=lite?80:136;
      let last;
      for (let i=0;i<count;i++) {
        const f=.018+.945*i/(count-1), a=tau*5.4*f+strand*Math.PI, at=around(f,a,.024);
        const r=(i%3 ? .074 : .092)*(1-.36*f), color=i%5===2 ? "#ff5650" : i%3 ? light : "#ffcc6a";
        if(last) p.push(M.beam(...last,...at,.019,gold,.36));
        p.push(bead(...at,r,color,1));
        last=at;
      }
    }
    // A broad red ribbon winds the other way. Gold piping along its edge stays
    // visible in the low-detail model and from the far end of the gaming floor.
    const rows=[], sections=lite?66:110;
    for (let i=0;i<=sections;i++) {
      const f=.025+.90*i/sections, a=-tau*3.4*f+.8;
      rows.push([...around(f,a,.075),0,.17-.075*f,0]);
    }
    p.push(ribbon(rows));
    const ornamentColors=["#cb1531","#fb443e",gold,"#94182d"];
    for (let row=0;row<8;row++) {
      const f=.047+row*.116, n=Math.max(4,Math.round((lite?11:17)*(1-.59*f)));
      for (let j=0;j<n;j++) {
        const a=tau*j/n+row*1.73, at=around(f,a,.064), r=(.156+.035*(j%3))*(1-.54*f);
        p.push(M.moved(ornament(r,ornamentColors[(row+j)%4],lite),...at));
      }
    }
    for (let i=0;i<7;i++) {
      const f=.11+i*.118, a=2.35+i*2.4, at=around(f,a,.13);
      p.push(M.moved(M.turnedY(bow(.35-.13*f,lite),Math.PI/2-a),...at));
    }
    // Turn the star's face toward the front door.
    p.push(M.moved(M.turnedY(star(topper),1.25),0,height-topper,0));
    for (const [dx,dz,w,color] of [[-.53,.37,.43,red],[.29,.52,.36,"#b82334"],[.56,-.25,.32,"#cc9147"],[-.51,-.34,.34,"#26533d"]]) {
      const x=dx*radius, z=dz*radius, side=w*radius, y=side*.38;
      p.push(box(side,2*y,side,color,x,y+.06,z),box(side*.15,2*y+.012,side+.008,gold,x,y+.06,z),
        box(side+.008,2*y+.018,side*.15,gold,x,y+.06,z));
    }
    return pack(M.merge(...p));
  };

  const swag = lite => {
    const p=[], steps=lite?10:18, rows=[];
    for (let i=0;i<=steps;i++) {
      const t=i/steps, at=[(t-.5)*8.5,-.78*4*t*(1-t),0];
      if(i) p.push(M.beam(...rows[i-1].slice(0,3),...at,.25,i%2?pine:"#18472e"));
      p.push(bead(at[0],at[1]-.13,.12,.058,light,.95));
      rows.push([...at,0,.115,0]);
    }
    p.push(M.moved(ribbon(rows),0,-.17,.16));
    for(const x of [-3.96,3.96]) p.push(M.moved(bow(.54,lite),x,0,.16));
    return pack(M.merge(...p));
  };

  const wreath = lite => {
    const p=[M.turnedX(M.torus(.60,.16,pine,.10,lite?12:20,5),Math.PI/2)];
    for(let i=0;i<12;i++) {
      const a=i*tau/12;
      p.push(bead(.60*Math.cos(a),.60*Math.sin(a),.14,.076,i%3?red:gold,.32));
    }
    p.push(M.moved(bow(.43,lite),0,-.48,.19));
    return pack(M.merge(...p));
  };

  // A pair of velvet swags hangs from each selected transverse rib. Gold cords tie
  // into the vault at its real height. Pendants stay high over the public aisle.
  const canopy = lite => {
    const p=[], halfSpan=8.6, height=8.15, sag=1.55;
    for(const x of [-halfSpan,0,halfSpan]) {
      const roof=BL.pokerVault.surfaceAt(x,lite)-.34;
      p.push(M.beam(x,height,0,x,roof,0,.055,gold,.34),
        M.moved(lathe([[.07,-.13],[.21,-.04],[.23,0]],gold,8,.32),x,roof,0));
    }
    for(const side of [-1,1]) {
      const rows=[], steps=lite?12:22;
      const hem=t=>height-4*sag*t*(1-t);
      for(let i=0;i<=steps;i++) {
        const t=i/steps;
        rows.push([side*halfSpan*t,hem(t),0,0,.34+.10*Math.sin(t*Math.PI),0]);
      }
      p.push(ribbon(rows));
      for(const [t,drop,r,color] of [[.30,1.07,.34,red],[.53,.67,.27,gold],[.76,1.20,.41,"#dc2738"]]) {
        const x=side*halfSpan*t, y=hem(t)-.29;
        p.push(M.beam(x,y,0,x,y-drop,0,.029,gold,.40),M.moved(ornament(r,color,lite),x,y-drop-r,0));
      }
      p.push(M.moved(bow(.68,lite),side*halfSpan,height,.04));
    }
    p.push(M.moved(bow(1.02,lite),0,height,.10),
      M.beam(0,height-.36,0,0,height-1.61,0,.036,gold,.44),
      M.moved(star(.50),0,height-2.09,0));
    return pack(M.merge(...p));
  };

  const menorah = () => {
    const brass = "#cca45d", p = [lathe([[0,0],[.31,0],[.31,.05],[.23,.10],[.07,.15],[.05,.85]],brass,12)];
    for (let i=-4;i<=4;i++) {
      const d=Math.abs(i), x=i*.20, cupY=d ? .72 : .89;
      if (d) {
        const base=.19+(4-d)*.115, bend=.13;
        p.push(M.beam(0,base,0,x*.75,base+.10,0,.048,brass),
          M.beam(x*.75,base+.10,0,x,base+.10+bend,0,.048,brass),
          M.beam(x,base+.10+bend,0,x,cupY,0,.048,brass));
      }
      p.push(M.moved(lathe([[.04,0],[.083,.075],[.074,.10]],brass,8),x,cupY,0),
        M.moved(lathe([[.042,0],[.042,.22],[0,.22]],i%2 ? "#a9c6da" : "#fff2d5",8),x,cupY+.08,0),
        M.moved(lathe([[0,0],[.030,.035],[.018,.076],[0,.12]],light,6,.95),x,cupY+.30,0));
    }
    return pack(M.merge(...p));
  };

  const build = (trees, lite) => {
    const root = S.createNode();
    if (!trees.length) return root;
    const put = (geometry, x, y, z, yaw = 0) => {
      const n=S.createNode({geometry,position:{x,y,z}}); n.rotation.y=yaw; S.addChild(root,n);
    };
    const tree=trees[0], vault=BL.pokerVault, height=vault.surfaceAt(tree.x,lite)-.45;
    put(fir(height,tree.hx,lite),tree.x,0,tree.z);
    const ceiling=canopy(lite);
    for (const z of vault.RIBS) if (Math.abs(z)<=18) put(ceiling,0,0,z);
    const greens = swag(lite), ring = wreath(lite);
    for (const side of [-1,1]) {
      const wall = side<0 ? G.WEST_X : G.SIDE_X, yaw = -side*Math.PI/2;
      for (const bay of [-3,-2,1,2]) {
        const z = (bay+.5)*8.5;
        put(greens,wall-side*.25,5.6,z,yaw);
        if (bay===-2 || bay===2) put(ring,wall-side*.28,4.27,z,yaw);
      }
    }
    // A single nine-light hanukkiah, between the trays on the green marble bar.
    put(menorah(),9.15,1.02,-33.52);
    return root;
  };
  BL.pokerHoliday = Object.freeze({ treesFor, build });
})();
