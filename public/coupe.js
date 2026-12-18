// Side view, 196 x 64. Pass wheel rotation in radians and body movement in pixels.
function drawCoupe(ctx, wheelAngle = 0, squat = 0) {
  const ink = '#110f20', deep = '#272039', steel = '#49506a';
  const red = '#ef3021', paint = '#ff4927', shine = '#ff8c53', glint = '#ffd99d';
  const wine = '#67132d', shade = '#ad1924', dark = '#380e28';
  const ice = '#cbf4ff', milk = '#fff4d1', gray = '#a8a8a6';
  const bodyY = Math.max(-1, Math.min(2, Math.round(squat)));
  function box(c, x, y, w, h = 1) {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  }
  // Scan-convert at pixel centers to keep the diagonals crisp at any integer scale.
  function shape(c, ...v) {
    let top = 64, bottom = -1;
    for (let i = 1; i < v.length; i += 2) {
      top = Math.min(top, v[i]);
      bottom = Math.max(bottom, v[i]);
    }
    for (let y = Math.floor(top); y < bottom; y++) {
      const xs = [];
      for (let i = 0, j = v.length - 2; i < v.length; j = i, i += 2) {
        const a = v[i + 1], b = v[j + 1];
        if ((a > y + .5) === (b > y + .5)) continue;
        xs.push(Math.round(v[i] + (v[j] - v[i]) * (y + .5 - a) / (b - a)));
      }
      xs.sort((a,b) => a - b);
      for (let i = 1; i < xs.length; i += 2) box(c, xs[i-1], y, xs[i] - xs[i-1]);
    }
  }
  function disc(c, x, y, r) {
    for (let k = -r; k <= r; k++) {
      const u = Math.floor(Math.sqrt((r + .35) ** 2 - k * k));
      box(c, x - u, y + k, u * 2 + 1);
    }
  }
  ctx.save();
  ctx.translate(0, bodyY);
  // Silhouette and body folds
  shape(ink, 5,21, 10,18, 30,17, 56,5, 66,2, 88,2, 99,4, 131,21, 167,24,
    185,28, 191,32, 191,38, 194,40, 194,50, 196,54, 195,57, 167,57, 162,55,
    146,55, 141,58, 51,58, 43,54, 27,54, 17,55, 2,50, 1,37, 4,34, 3,25);
  shape(shade, 5,23, 10,20, 32,18, 65,5, 94,5, 130,23, 166,26, 185,30,
    189,32, 189,39, 192,41, 192,52, 170,53, 137,52, 61,52, 19,51, 4,47, 3,38, 6,34);
  shape(red, 6,23, 32,18, 127,22, 169,26, 185,30, 187,35, 191,40, 191,45, 171,44,
    142,42, 127,45, 66,45, 48,41, 24,41, 4,44, 4,38, 7,34);
  shape(paint, 8,21, 33,18, 60,9, 106,12, 130,22, 167,25, 187,30, 172,31,
    138,29, 86,29, 34,26, 7,28);
  shape(shine, 8,20, 32,18, 56,8, 52,13, 33,21, 8,22);
  shape(shine, 126,22, 168,25, 185,29, 164,27, 133,25);
  shape(glint, 132,22, 168,25, 183,28, 164,26, 132,23);
  // Roof and glass
  shape(paint, 29,19, 57,6, 66,3, 87,3, 99,5, 129,22, 98,19);
  shape(shine, 40,14, 58,5, 65,3, 88,3, 100,5, 98,7, 87,5, 65,5);
  box(glint,65,3,24);
  shape(ink, 42,19, 60,8, 67,6, 91,6, 99,8, 126,23, 44,22);
  shape('#264062', 47,19, 62,10, 68,8, 89,8, 98,10, 119,21, 49,20);
  shape('#4679a0', 49,18, 64,9, 89,8, 98,10, 114,19, 82,16);
  shape('#82c5db', 51,17, 64,9, 88,8, 98,10, 103,13, 88,11, 64,11);
  shape(ice, 64,9, 88,8, 94,9, 62,10);
  shape('#639dbe', 75,9, 83,9, 72,19, 66,19);
  shape('#639dbe', 85,9, 87,9, 77,19, 75,19);
  shape(ink, 64,21, 68,7, 72,7, 69,21);
  shape('#18283f', 76,20, 76,17, 78,16, 77,12, 83,12, 84,16, 88,18, 88,21);
  shape('#18283f', 100,21, 104,17, 107,17, 111,20, 119,18, 122,22);
  shape(ice, 99,6, 128,21, 125,21);
  shape(steel, 43,21, 111,22, 114,23, 50,22);
  // Rear spoiler, tail lamps, bumper, exhaust
  shape(ink, 6,21, 5,15, 2,14, 1,11, 22,11, 24,14, 13,15, 16,20);
  box(red,3,12,18,2);
  box(shine,3,12,18);
  box(shade,7,14,3,5);
  box(glint,9,20,22);
  shape(dark, 4,24, 22,24, 19,31, 5,33);
  box('#fc433f',5,25,14,3);
  box('#ff9d70',6,25,11);
  box('#ff9526',6,29,6,2);
  box('#ad2344',13,29,5,2);
  box(wine,5,34,17);
  box(shine,4,37,12);
  box(wine,5,41,8,2);
  shape(wine,4,46, 22,48, 20,53, 4,49);
  box(ink,1,50,12,4);
  box(gray,1,50,9);
  box(steel,2,51,5,2);
  box(ink,2,51,2,2);
  // Door and reflections
  shape(shine, 21,24, 112,25, 155,27, 134,28, 59,26);
  box(glint,24,24,31);
  box(glint,112,26,20);
  shape('#d42620', 56,33, 120,36, 143,33, 134,43, 68,44, 59,41);
  shape(shade, 58,37, 65,41, 121,42, 139,36, 134,44, 65,45);
  shape(wine, 65,22, 64,35, 68,48, 66,47, 63,36, 64,22);
  shape(wine, 120,24, 123,34, 121,46, 118,49, 120,46, 122,34, 119,24);
  box(wine,68,48,51);
  box(wine,70,28,9,2);
  box(dark,71,28,7);
  box(shine,71,30,7);
  box(ink,126,36,8,2);
  box(shine,126,38,6);
  box('#ffb445',135,31,5,2);
  box(glint,136,31,4);
  shape(wine, 51,49, 133,49, 142,43, 140,56, 51,56);
  shape(red, 52,50, 138,50, 141,46, 139,54, 53,55);
  box(shine,58,50,78);
  box(dark,54,55,87);
  // Side mirror
  box(ink,111,19,10,5);
  box(ink,109,18,9,5);
  box(shade,110,19,8,3);
  box(paint,110,19,7,2);
  box(glint,111,19,5);
  // Nose, headlight and chin spoiler
  shape(ink, 168,29, 187,30, 190,33, 190,38, 175,36);
  shape(steel, 171,30, 186,31, 189,34, 189,36, 176,34);
  shape(ice, 172,30, 185,31, 189,34, 182,34, 176,33);
  box(milk,181,32,6,2);
  box('#ffaa32',174,31,3,2);
  box(wine,174,38,16);
  box(shine,174,40,17);
  shape(dark, 175,43, 193,43, 192,51, 176,51);
  box(ink,184,44,8,6);
  box(steel,185,45,7);
  box(steel,185,48,7);
  box('#ffba46',177,45,5,3);
  box(glint,178,45,4);
  shape(red,171,50, 192,51, 194,54, 172,55);
  box(shine,174,52,18);
  box(steel,172,55,22);
  for (const x of [37,156]) {
    shape(wine,x-19,44, x-16,36, x-10,30, x-4,28, x+5,28, x+12,31, x+17,37,
      x+19,46, x+18,55, x-18,54);
    shape(paint,x-19,43, x-15,35, x-9,30, x+5,29, x+12,32, x+17,38, x+18,46,
      x+17,53, x-17,53);
    shape(shine,x-16,37, x-10,31, x-5,29, x+5,29, x+11,31, x+14,34, x+5,31, x-7,31);
    box(glint,x-6,29,11);
    for (let dy = -16; dy < 0; dy++) {
      const w = Math.floor(Math.sqrt(16.5 ** 2 - dy * dy));
      box(ink, x-w, 48+dy, w*2+1);
    }
    box(ink,x-16,46,33,9);
  }
  ctx.restore();
  // Tires, brake rotors and five-spoke wheels
  for (const x of [37,156]) {
    disc(ink,x,48,15);
    disc(deep,x,48,14);
    disc(ink,x,48,12);
    disc(gray,x,48,11);
    disc(milk,x,48,10);
    disc(steel,x,48,9);
    disc(ink,x,48,8);
    disc(steel,x,48,6);
    box(red,x+4,45,3,6);
    for (let i = 0; i < 5; i++) {
      const angle = wheelAngle + i * Math.PI * .4;
      for (let r = 3; r <= 9; r++) {
        let u = x + Math.round(Math.sin(angle)*r), v = 48 - Math.round(Math.cos(angle)*r);
        box(gray,u-1,v,3,2);
        box(milk,u-1,v-1,3,2);
      }
    }
    disc(milk,x,48,3);
    disc(steel,x,48,1);
  }
}
