// The two displays instance the same image surface. Only the cloth unrolls,
// so a moving bottom bar never stretches a frame of the shared tab.
(() => {
  "use strict";
  const BL = window.BL;
  const { bevelBox, box, cached, lathe, merge, moved, noShadow, turnedZ } = BL.models;
  const width = 5.6, scale = width / BL.bedroomLaptop.width, height = BL.bedroomLaptop.height * scale;
  const top = 3.91, centre = top - (height + .16) / 2;
  const clothX = -3.51, cabinetDepth = .31;
  const black = "#181b25", metal = "#424956", brass = "#c18b50";
  const block = (w, h, d, color, x = 0, y = 0, z = 0) =>
    bevelBox({ w, h, d, color, emissive: .11, offset: { x, y, z } });
  const disc = (profile, color, towards, emissive = .12) =>
    turnedZ(lathe({ profile, segments: 24, color, emissive }), towards * -Math.PI / 2);
  const hardware = cached(() => {
    const body = [block(.59, .29, .91, "#bfc1bf"), block(.6, .065, .9, metal, 0, -.09),
      block(.38, .16, .36, metal, .22, .18), block(.11, .38, .47, black, .35, .12),
      disc([[0, .28], [.129, .28], [.129, .36], [.105, .38], [0, .38]], black, -1),
      disc([[.087, .38], [.102, .38], [.102, .387], [.087, .387]], brass, -1),
      disc([[0, .382], [.084, .382], [.066, .391], [0, .396]], "#2c465d", -1)];
    for (const side of [-1, 1]) for (let i = 0; i < 7; i++)
      body.push(block(.012, .116, .013, black, -.295, .031, side * (.19 + .031 * i)));
    const speaker = [block(cabinetDepth, 1.25, .58, "#623c2c"), block(.038, 1.19, .53, black, .158),
      block(.08, 1, .3, metal, -.175), block(.016, .027, .122, brass, .18, -.524)];
    for (const [y, r] of [[-.19, .217], [.296, .124]]) {
      speaker.push(moved(disc([[0, .176], [r, .176], [r, .2], [.9 * r, .212], [0, .212]], metal, 1), 0, y, 0),
        moved(disc([[0, .213], [.88 * r, .213], [.82 * r, .238], [.69 * r, .24], [.3 * r, .217], [0, .217]], "#101218", 1), 0, y, 0),
        moved(disc([[0, .217], [.31 * r, .217], [.23 * r, .236], [0, .244]], y > 0 ? brass : "#373c49", 1), 0, y, 0));
    }
    return {
      body: noShadow(merge(...body)), speaker: noShadow(merge(...speaker)),
      lamp: noShadow(disc([[0, .39], [.08, .39], [.065, .403], [0, .407]], "#ceefff", -1, 1)),
      roller: noShadow(merge(block(.31, .19, width + .46, metal), block(.20, .06, width + .24, black, .01, -.082))),
      cloth: noShadow(merge(box({ w: .026, h: height + .16, d: width + .16, color: black }),
        box({ w: .01, h: height, d: width, color: "#e0dbcf", emissive: .24, offset: { x: .016 } }))),
      rail: noShadow(block(.087, .063, width + .22, black))
    };
  });
  const build = (screen, picture, wallEnd) => {
    // Centre each cabinet between the cloth and the cut corner. Keep its
    // front level with the cloth so the gaps line up from either seat.
    const speaker = (wallEnd + (width + .16) / 2) / 2, speakerX = clothX - cabinetDepth / 2;
    const kit = hardware();
    picture(kit.body, 3.32, 3.72, 0, 0);
    const lamp = picture(kit.lamp, 3.32, 3.72, 0, 0);
    picture(kit.roller, -3.55, top + .09, 0, 0);
    const cloth = picture(kit.cloth, clothX, top, 0, 0);
    const rail = picture(kit.rail, clothX, top, 0, 0);
    const image = picture(screen.geometry, -3.48, centre, 0, Math.PI / 2);
    image.scale.x = image.scale.y = scale;
    lamp.visible = image.visible = cloth.visible = false;
    let travel = 0;
    return { on: false, image, left: picture(kit.speaker, speakerX, centre, speaker, 0),
      right: picture(kit.speaker, speakerX, centre, -speaker, 0),
      step(dt) {
        const target = this.on ? 1 : 0;
        if (travel === target) return;
        travel = BL.math.clamp(travel + (this.on ? dt : -dt) / 1.35, 0, 1);
        const t = travel * travel * (3 - 2 * travel);
        lamp.visible = this.on;
        image.visible = travel === 1;
        cloth.visible = travel > 0;
        cloth.scale.y = t;
        cloth.position.y = top - (height + .16) * t / 2;
        rail.position.y = top - (height + .16) * t;
      }
    };
  };
  BL.bedroomProjector = { build };
})();
