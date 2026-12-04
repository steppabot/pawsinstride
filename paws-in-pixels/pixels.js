/* Scene positions use the same logical grid at every handheld size. */
(() => {
  'use strict';
  const water = { light:'#d6fbf2', surface:'#60d7ef', side:'#408abe', edge:'#33496d' };
  const ballColors = ['#fff3ab', '#ffc45c', '#ed695b', '#633b50'];
  const heartColors = ['#ffd5b7', '#fa9397', '#e76480', '#b9476c'];
  const ink = {o:0, '+':1, x:2, '#':3};
  const breeds = [
    {id:'corgi', name:'Corgi'},
    {id:'labrador', name:'Labrador'},
    {id:'dachshund', name:'Dachshund'},
    {id:'cane-corso', name:'Cane Corso'},
    {id:'poodle', name:'Poodle'},
    {id:'german-shepherd', name:'German Shepherd'},
    {id:'goldendoodle',name:'Goldendoodle'},
    {id:'rottweiler',name:'Rottweiler'}
  ];

  // Each row is a handmade strip of LCD pixels. Join adjacent marks once so
  // the animated device only submits the short solid runs in each drawing.
  function sprite(rows) {
    const marks = [];
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length;) {
        const mark = row[x];
        let end = x+1;
        while (end < row.length && row[end] === mark) end++;
        if (mark in ink) marks.push([x,y,end-x,ink[mark]]);
        x = end;
      }
    });
    return marks;
  }

  const dogs = {
    corgi:{
      width:35, height:25, bodyAt:[2,11], headAt:[13,0], tailAt:[0,13], tail:'tuft',
      coat:['#fff3d6','#e99548','#b96039','#49303a'], eyeY:10, eyeXs:[4,13],
      body:sprite([
        '....##########',
        '..##++++++++++###',
        '.#+++++++++++++++##',
        '#++++xxx+++++++++++#',
        '#+++++xx+++++++++++o#',
        '#+++++++++++++ooooo#',
        '#+++++x++++++oooooo#',
        '.#++++++xoo+oooooox#',
        '.#+++x+++oooooooxx+#',
        '..#+++#++xxxx##+++#',
        '..#oo+#oo+#...#oo+#',
        '.#ooo#ooo+#..#ooo+#',
        '.##########..######'
      ]),
      head:sprite([
        '.##.............##',
        '.#x#...........#x#',
        '.#+o#.........#o+#',
        '.#+oo#.......#oo+#',
        '.#+oo+#.....#+oo+#',
        '.#xo+++#####+++ox#',
        '..#x+++++o+++++x#',
        '..#++++++o++++++#',
        '.#++++++ooo++++++#',
        '.#++xx++ooo++xx++#',
        '#+++##++ooo++##+++#',
        '#+++##++ooo++##+++#',
        '#x+++ooooooooo+++x#',
        '.#x+oooo###oooo+x#',
        '..#oooxoo#ooxooo#',
        '...#oooxxoxxooo#',
        '....##ooooooo##',
        '......#######'
      ])
    },
    labrador:{
      width:38, height:28, bodyAt:[4,12],headAt:[17,1],tailAt:[4,14],tail:'straight',
      coat:['#ffe0a1','#e5b667','#b7804c','#503a3c'], eyeY:7, eyeXs:[9,15],
      body:sprite([
        '......###########',
        '....##+++++++++++###',
        '...#++++oooooooo++++#',
        '..#++++ooooooooo+++++#',
        '.#++++oooooooooo++++++#',
        '.#++++oooooooooo+++++x#',
        '.#+++++oooooooo+++++xx#',
        '.#++++++ooooo++++++xx#',
        '..#++++x+++++++xxxx+##',
        '..#+x++xx++++xx#x+++#',
        '..#+x++#+xxxx+#.#+++#',
        '..#ox++#.+#..+#.#o++#',
        '..#ox++#.+#..+#.#o++#',
        '.#oo++xx##..#oo#oo++#',
        '.#######....#########'
      ]),
      head:sprite([
        '.......######',
        '.....##oooooo###',
        '...##++oooooooo+##',
        '..#xxx++oooooooo++##',
        '.#xxxx++++ooo++++x+x#',
        '#xx++xx#+++++++++#xx#',
        '#x++++x#++o++++o+#x+x#',
        '#x++++x#o##o++o###x+x#',
        '#x+++xx#+##++++##x+x#',
        '#xx++x#++++ooooo+#+x#',
        '#xx++x#+++ooooooo#+x#',
        '.#xxx#+++ooo####oo##',
        '.#xxx#++ooooo##ooo#',
        '..###++oooooo#ooox#',
        '.....#++ooooxo#oo#',
        '......#++ooo++++#',
        '.......##+++++##',
        '.........#####'
      ])
    },
    dachshund:{
      width:42,height:23,bodyAt:[3,11],headAt:[22,0],tailAt:[4,13],tail:'up',
      coat:['#f0ba77','#ae6d46','#77473d','#3d2c36'], eyeY:6,eyeXs:[9,15],
      body:sprite([
        '.....################',
        '...##xxxxxxxxxxxxxxxx###',
        '..#x+++++++++++++++xx++x#',
        '.#x++++xxxxxxxxxx+++++xxx#',
        '#xx+++xxxxxxxxxxxxxx+++xx#',
        '#xx+xxxxxxxxxxxxxxxx++xx#',
        '#x++++xxxxxxxxxx++++xxx#',
        '.#x++x+++++++++++xx+xx#',
        '..#+xx##########x++x+#',
        '..#o+x#x+#......#o+xx#',
        '.#oo+x#++#.....#oo+xx#',
        '.#########.....#######'
      ]),
      head:sprite([
        '......#######',
        '....##xxx++++##',
        '...#xx++++++xxx#',
        '..#x+++++xxxxx++#',
        '.#x+++xxxxxx++++x#',
        '#xx++xx#x+oxxxx+ox#',
        '#x++xxx#x##xxxx##x#',
        '#x++xxx#x##xxxx##+##',
        '#x++xxx#xxxxx+++++++##',
        '#x++xxx#xx+++++++oo+x##',
        '#xx++xx#xx++++++ooo+###',
        '.#xxx+x#xx+++x+++++++#',
        '.#xxxx#xxx++++x#######',
        '..#xxx#++x+++++++##',
        '...###+xx++++++##',
        '.....##xxxxxxx#',
        '.......#######'
      ])
    },
    'cane-corso':{
      width:40,height:30,bodyAt:[3,11],headAt:[16,0],tailAt:[4,14],tail:'straight',
      coat:['#b3bdc7','#738197','#495469','#283043'], eyeY:8,eyeXs:[8,15],
      body:sprite([
        '......#############',
        '....##xxxxx++xxxxxx###',
        '..##xx+++++++++++xxxxx#',
        '.#xx++xxxxxxxxxx+++xxxx#',
        '#xx++xxxxxxxxxxxxx++xx+#',
        '#xx++xxxxxxxxxxxxxx+xx+#',
        '#xx++xxxxxxxxxxxxxx+xx+#',
        '#xxx+xxxxxxxxxxxxooxxx+#',
        '#xxx+xxxxxxxxxxxo+xxxx#',
        '.#xx+xxxxxx++x++xxx+xx#',
        '.#xxx+xxx++++xxx+xx++x#',
        '..#xx+xxx####x#x+xx++x#',
        '..#x++xx#..#xx##+xx+x#',
        '..#x++xx#..#xx#.#xx+x#',
        '..#x++xx#..#xx#.#xx+x#',
        '.#x+++xx#.#xxx##x+++x#',
        '.#xxxxx##.#####xxxxx##',
        '..#####........#####'
      ]),
      head:sprite([
        '......###########',
        '....##xx+++++++xx##',
        '..##xxx+++++++xxx+x##',
        '.#xxx+x++xxx++xx+xxx#',
        '#xxxx#x++xxx++xx#xxx#',
        '#xxx#xx++xxxx++xx#xxx#',
        '#xxx#x++++xx++++x#xxx#',
        '#xx#xxx+++xx+++xxx#xx#',
        '.#x#xxx+##xxxx+##x#x#',
        '..#xxxx+##xxxx+##xx#',
        '..#xxxxxx+++++xxxxx#',
        '..#xxx++xx+++xx++xx#',
        '..#xx+++######+++xx#',
        '...#x++++x##x++++x#',
        '...#x+++++##+++++x#',
        '....#x+++x##x+++x#',
        '.....#xx##++##xx#',
        '......#xx++++xx#',
        '.......########'
      ])
    },
    poodle:{
      width:39, height:32, bodyAt:[6,11], headAt:[18,0], tailAt:[7,13], tail:'pom',
      coat:['#fff5e9','#dbd3d8','#a498ac','#473e51'], eyeY:8, eyeXs:[7,11],
      body:sprite([
        '...................#',
        '................###+###',
        '..#####.......#oo+++++##',
        '.##oooo######oo++++++++#',
        '#+o+++++ooooo+++++++++++#',
        '#o++++++++++++++++++++++#',
        '#+++++++++++++++++++++++#',
        '##+++++++xxxxxx+++++++++#',
        '..##+++########xx++++++#',
        '...##+##x##....##+++++##',
        '....#+##x#.....#x###++#',
        '....#+##x#.....#x#.#++#',
        '...#+###x#.....#x#.#++#',
        '...ooo#####....###.ooo#',
        '..ooooo#x+x#..#xxxooooo#',
        '.#+ooo+x#xx#..#xx#+ooo+x#',
        '..#+xxx#xxx#...####+xxx#',
        '..#########...####.####',
        '..#+##..#.....####.#+##',
        '.##+++#...........##+++#',
        '.######...........######'
      ]),
      head:sprite([
        '......##.##.##......',
        '....##oo#oo#oo##....',
        '...##oooooooooo##...',
        '..#ooo+oooooo+ooo#..',
        '..#ooooo++++ooooo#..',
        '.#oo++oooooooo++oo#.',
        '..#oo+++oooo+++oo#..',
        '..#x++xx+oo+xx++x#..',
        '.#o+++x##oo##x+++o#.',
        '#oo+++x##++##x+++oo#',
        '#o++x+x+oooo+x+x++o#',
        '#++oo+x+oooo+x+oo++#',
        '#o+++x+xoooox+x+++o#',
        '.#oo++#xo##ox#++oo#.',
        '#+++x+#oo##oo#+x+++#',
        '.#++xx#.o++o.#xx++#.',
        '.#x++#...##...#++x#.',
        '..###..........###..'
      ])
    },
    'german-shepherd':{
      width:42,height:30,bodyAt:[5,12],headAt:[21,0],tailAt:[7,17],tail:'brush',
      coat:['#ffe0a5','#d59959','#51464a','#282832'], eyeY:10,eyeXs:[5,12],
      body:sprite([
        '.................######',
        '.............####xx++++###',
        '........#####xxxxxxxx+++++#',
        '.....###xxxxxxxxxxxxxx++oo+#',
        '...##+xxxxxxxxxxxxxxxx++ooo#',
        '..#++++xxxxxxxxxxxxxx+++ooo#',
        '.#++++++xxxxxxxxxxx++++oooo#',
        '.#++++++++xxxxxxx+++++oooo+#',
        '#++++++x++++++++++++++ooo++#',
        '#++++++x+++++++++++++++o++#',
        '.#++++x+++xxxx++++++x++++#',
        '..#++x++x#######xxxx#o++#',
        '..#+x++x#.......##x+#o++#',
        '..#+++##.........#x+#o++#',
        '.#+++#+#.........#x+#o++#',
        '#++++#x+#........#x+#o++#',
        '#++o+##x+#......#xx+#+oo+#',
        '######.###......####.#####'
      ]),
      head:sprite([
        '.#...............#',
        '.##.............##',
        '.#+#...........#+#',
        '.#++#.........#++#',
        '.#ox+#.......#+xo#',
        '.#ox++#######++xo#',
        '.#xx+++++++++++xx#',
        '..#x+oo+++++oo+x#',
        '..#++o+++++++o++#',
        '.#++oo++xxx++oo++#',
        '.#++o##+xxx+##o++#',
        '.#+++##+xxx+##+++#',
        '#o+++++xxxxx+++++o#',
        '.#oo+++xxxxx+++oo#',
        '..#oo+xx###xx+oo#',
        '...#o+xx###xx+o#',
        '....#++xx#xx++#',
        '.....#o+xxx+o#',
        '......#o+++o#',
        '.......#####'
      ])
    }
  };

  const tufts = [sprite(['..##.','.#o+#','#+o+#','#+++#','.##..']),sprite(['.##..','#o+#.','#+++#','.##..'])];
  const pompoms = [
    sprite(['..###','.#ooo#','#oo+o+#','#o++++#','.#++x#','..###x#','.....#+#','......#+#','.......#+#','........##']),
    sprite(['...###','..#ooo#','.#oo+o+#','.#o++++#','..#++x#','...###x#','......#+#','.......#+#','........+#','........##'])
  ];
  // Trailing shepherd tail, broad near its base and tipped in charcoal.
  const brushTails = [
    sprite([
      '.........###', '........#++#', '.......#++x#', '......#++x#',
      '....##+++x#', '..##++++x#', '.#xx++xx#', '##xxxx##', '.#####'
    ]),
    sprite([
      '.........###', '........#++#', '.......#++x#', '.....##++x#',
      '..###+++x#', '.#x++++x#', '#xxxxx##', '.#####'
    ])
  ];
  const heart = sprite(['.##.##.','#o+#+x#','#++++x#','.#++x#.','..#x#..','...#...']);
  const picture = sprite(['...##.##...','...++#++...','....###....','..#######..','..#+++++#..','..#######..']);
  const ball = sprite(['..###..','.#o++#.','#oo+++#','#++#+x#','#++xox#','.#xox#.','..###..']);

  // Keep the chosen coat when a sprite is still loading or unavailable.
  const corso = dogs['cane-corso'];
  dogs.rottweiler = {...corso, coat:['#ffecd9','#414556','#252532','#12111c','#e89144','#ac522e'],
    head:corso.head.map(([x,y,w,shade]) => [x,y,w,
      shade===1 && (y===6 || (y>=11 && !(y===11 && x===10))) ? 4 : shade]),
    body:corso.body.map(([x,y,w,shade]) => [x,y,w,
      shade===0 ? 4 : y>=13 && shade!==3 ? (shade===1 ? 4 : 5) : shade])
  };
  dogs['black-lab']={...dogs.labrador,coat:['#787888','#434353','#292634','#131220']};
  dogs['chocolate-lab']={...dogs.labrador,coat:['#c28356','#95543c','#67362e','#301c26']};
  dogs.goldendoodle={...dogs.labrador,head:dogs.poodle.head,eyeXs:dogs.poodle.eyeXs,
    eyeY:dogs.poodle.eyeY,coat:['#ffd99d','#df9d57','#b97040','#523338']};

  // Young dogs have a shorter body and a proportionally larger head.
  const stages = {
    puppy: {body:1, head:1.35},
    junior:{body:1.5, head:1.7},
    adult: {body:2, head:2}
  };
  for(const dog of Object.values(dogs)){
    dog.feet=dog.bodyAt[1]+dog.body.at(-1)[1]+1;
    dog.headHeight=dog.head.at(-1)[1]+1;
    dog.headWidth=Math.max(...dog.head.map(([x,,w])=>x+w));
  }
  const droppings=sprite([
    '.....##....','.....#+#...','...##++#...','..#o++xx#..','...#xxx##..',
    '.##+++++x#.','#o++++xxxx#','#++xxxxxxx#','.#########.'
  ]);
  const earth=['#dbab73','#a87048','#885339','#62423c'];
  const suds=['#edfff7','#c8f2eb','#9ddfdc','#5eabb9'];
  const foam=sprite(['..###.##.','.#oo+#oo#','#++oo+oo#','.x+++xx#.']);
  const bubble=sprite(['.###.','#o++#','#o++#','#++x#','.###.']);
  const handBrush=sprite([
    '.......###.','......#o++#','.....#o++#.','....#o++#..','...#o++#...',
    '..#o++#....','.##+x#.....','#++++x#....','#o+o+x#....','.#x#x#.....'
  ]);
  const brushColors=['#ffdc91','#de9b54','#bb7050','#835346'];
  const layers = new WeakMap();
  const W=160, H=88, resolution=3;
  const roomImages = new Map();
  const decodedRooms = new WeakSet();

  // Safari can report a picture as loaded before it can be drawn, so wait for decode().
  function paintedRoom(light) {
    if (!roomImages.has(light)) {
      const image = new Image();
      image.onload = () => {
        const ready = () => { decodedRooms.add(image); window.dispatchEvent(new Event('pocket-art-ready')); };
        (image.decode ? image.decode() : Promise.resolve()).then(ready, ready);
      };
      roomImages.set(light, image);
      image.src = 'pup-art/room-' + light + '.webp';
    }
    const image = roomImages.get(light);
    return decodedRooms.has(image) && image.complete && image.naturalWidth ? image : null;
  }
  function rect(g,x,y,w,h,color) {
    g.fillStyle=color;g.fillRect(x,y,w,h);
  }
  function stamp(g, shape, x, y, scale, colors) {
    for (const [sx,sy,width,shade] of shape) {
      const left=Math.round(sx*scale), top=Math.round(sy*scale);
      rect(g,x+left,y+top,Math.round((sx+width)*scale)-left,Math.round((sy+1)*scale)-top,colors[shade]);
    }
  }
  function line(g, x, y, endX, endY, c) {
    const dx=Math.abs(endX-x),dy=-Math.abs(endY-y);
    const mx=x<endX?1:-1,my=y<endY?1:-1;
    let e=dx+dy;
    for (;;) {
      rect(g,x,y,1,1,c);
      if (x===endX && y===endY) break;
      const twice=e*2;
      if(twice>=dy){e+=dy;x+=mx;}
      if(twice<=dx){e+=dx;y+=my;}
    }
  }

  const roomLights = {
    day: {
      wall:'#ffe5b5', floor:'#edb884', sky:'#75c7dd', horizon:'#a3dcd8',
      cloud:'#fff4d6', sun:'#ffdf83', hedge:'#76a77c', hedgeBase:'#57907b'
    },
    dawn: {
      wall:'#ffe4c7', floor:'#e9b98f', sky:'#b6b5d8', horizon:'#ffce99',
      cloud:'#f8ded5', sun:'#fff1bc', hedge:'#869579', hedgeBase:'#647f70', tint:'#be737b12'
    },
    dusk: {
      wall:'#f3cba5', floor:'#dda77d', sky:'#9c85b6', horizon:'#ffad86',
      cloud:'#eab1ba', sun:'#ffdb91', hedge:'#707988', hedgeBase:'#596979', tint:'#7d4c6e23'
    },
    night: {
      wall:'#d8baa4', floor:'#d4a17d', sky:'#2d395f', horizon:'#43577b',
      cloud:'#677b97', hedge:'#36596a', hedgeBase:'#2b485b', tint:'#32385846'
    }
  };

  function renderRoom(g,light) {
    const paint=(x,y,w,h,color)=>rect(g,x,y,w,h,color);
    const scene=roomLights[light], ivory='#fff4d6', sand='#eed09c';
    const trim='#985e4f', wood='#d99766', edge='#bd7b59';
    paint(0,0,W,H,scene.wall);

    paint(10,8,37,29,sand);
    paint(8,6,37,29,trim);
    paint(9,7,35,26,'#f2b57d');
    paint(11,9,31,22,scene.sky);
    paint(11,20,31,11,scene.horizon);
    if(light==='night') {
      // A few individual pixels keep the crescent legible behind the muntins.
      paint(34,11,2,1,'#fff3cb'); paint(33,12,2,4,'#fff3cb');
      paint(34,15,4,2,'#fff3cb'); paint(38,14,1,2,'#fff3cb');
      for(const [x,y] of [[14,12],[19,17],[23,11],[29,15],[40,10]])paint(x,y,1,1,'#e9e9d3');
      paint(13,22,8,1,scene.cloud);
    }else if(light==='day'){
      paint(13,16,13,2,scene.cloud); paint(15,14,8,3,scene.cloud); paint(18,12,4,3,scene.cloud);
      paint(33,10,4,4,scene.sun);
    }else{
      const sunX=light==='dawn'?15:33;
      paint(sunX+1,21,4,1,scene.sun); paint(sunX,22,6,3,scene.sun);
      paint(sunX+1,25,4,1,scene.sun);
      paint(13,15,9,1,scene.cloud); paint(17,14,7,1,scene.cloud);
      paint(30,17,9,1,scene.cloud);
    }
    const hedge=[4,6,7,5,3,4,7,6];
    hedge.forEach((height,i)=>paint(11+i*4,31-height,Math.min(4,31-i*4),height,scene.hedge));
    paint(11,29,31,2,scene.hedgeBase);
    paint(26,9,2,23,trim);paint(11,20,31,1,trim);
    paint(27,9,1,23,'#f2b57d');
    paint(6,32,41,2,'#f5ba83');paint(6,34,41,1,trim);paint(9,35,35,1,sand);

    // Framed needlework breaks the wall above the planter.
    paint(119,11,15,14,sand);
    paint(117,9,15,14,trim);paint(118,10,13,12,'#f2b57d');paint(119,11,11,10,ivory);
    stamp(g,picture,119,13,1,[ivory,'#f2b57d','#cc8067','#ad665e']);

    paint(0,52,W,2,ivory);paint(0,54,W,2,'#e7bf8f');paint(0,56,W,1,edge);
    paint(0,57,W,31,scene.floor);
    for(const [y,seams] of [[63,[16,95,139]],[73,[8,47,125]],[84,[29,89,154]]]){
      paint(0,y,W,1,wood);paint(0,y+1,W,1,'#f7cb98');
      for(const seam of seams)paint(seam,y-5,1,5,wood);
    }
    for(const [x,y] of [[2,61],[14,70],[136,78],[60,82],[108,60]])paint(x,y,7,1,'#f7cb98');

    const green='#477760', leaf='#79a868', shoot='#aac478';
    paint(139,38,2,13,green);
    for(const [x,y,w,h] of [[132,36,6,2],[135,38,5,2],[139,34,2,6],[141,34,2,5],[143,31,3,3],[145,29,2,3],[141,41,3,3],[144,39,4,2],[147,37,3,2],[132,42,5,2],[136,44,4,2],[136,31,2,6],[134,28,2,4]])paint(x,y,w,h,green);
    for(const [x,y,w] of [[132,35,4],[134,36,3],[145,29,2],[143,31,2],[147,37,3],[134,28,2],[132,42,4]])paint(x,y,w,1,leaf);
    paint(134,28,1,1,shoot);paint(146,29,1,1,shoot);
    paint(132,58,16,1,wood);
    paint(132,49,16,3,trim);paint(133,49,14,2,'#f4976c');paint(134,52,12,5,'#d87958');
    paint(144,52,2,5,'#b36750');paint(135,57,10,2,'#b36750');paint(136,52,2,4,'#ffb888');

    // A sea-glass woven rug anchors the paws against the warmer planks.
    const teal='#588f88', mint='#99cbbb', thread='#c5dfbf';
    for(let i=0;i<10;i++){
      const inset=Math.max(0,6-i)+Math.max(0,i-7)*2;
      paint(25+inset,67+i,107-2*inset,1,i===0||i===9?teal:mint);
    }
    paint(32,69,94,1,thread);paint(32,74,94,1,thread);
    for(let x=33;x<124;x+=10){paint(x,71,2,1,thread);paint(x+2,72,2,1,thread);}
    for(const y of [70,72,74]){paint(23,y,4,1,teal);paint(131,y,4,1,teal);}
    // Only the room layer is toned. Coats, care items and animations retain their original colors.
    if(scene.tint)paint(0,0,W,H,scene.tint);
  }

  // Cache the lit room at the same resolution as the hand-painted background.
  // Dog, floor mess and interaction items are always drawn above this layer.
  const festiveRooms = new WeakMap();
  function festiveRoom(canvas, painting, light, name) {
    if (typeof name !== 'string' || !window.ChristmasTree || !window.ChristmasWindow) return painting;
    let room = festiveRooms.get(canvas);
    if (!room) {
      const layer = canvas.ownerDocument?.createElement('canvas');
      if (!layer) return painting;
      layer.width = W*resolution;
      layer.height = H*resolution;
      const context = layer.getContext('2d');
      if (!context) return painting;
      room = {layer,context};
      festiveRooms.set(canvas,room);
    }
    if (room.light !== light || room.name !== name) {
      const ctx = room.context;
      const letter = name.normalize('NFC').match(/[\p{L}\p{N}]/u)?.[0] || '';
      ctx.clearRect(0,0,room.layer.width,room.layer.height);
      ctx.drawImage(painting,0,0,room.layer.width,room.layer.height);
      // If the picture didn't make it into the cached room, don't keep a see-through room:
      // show the plain room this time and build the decorated one again on the next frame.
      if (!roomPainted(ctx)) {
        room.light = null;
        if ((room.retries = (room.retries || 0) + 1) <= 40) {
          requestAnimationFrame(() => window.dispatchEvent(new Event('pocket-art-ready')));
        }
        return painting;
      }
      room.retries = 0;
      ctx.save();
      window.ChristmasTree.draw(ctx,light,Array.from(letter.toUpperCase())[0] || '',painting);
      ctx.restore();
      ctx.save();
      window.ChristmasWindow.draw(ctx,light);
      ctx.restore();
      room.name = name;
      room.light = light;
    }
    return room.layer;
  }

  function roomPainted(ctx) {
    try { return ctx.getImageData(1,1,1,1).data[3] > 0; } catch { return true; }
  }

  function backdrop(canvas,g,light,holidayName) {
    const painting = paintedRoom(light);
    if (painting) {
      const room = festiveRoom(canvas,painting,light,holidayName);
      // An opaque room first, so an earlier pup can never show through.
      if (room !== painting) g.drawImage(painting, 0, 0, W, H);
      g.drawImage(room, 0, 0, W, H);
      return;
    }
    let room=layers.get(canvas);
    if(!room){
      const layer=canvas.ownerDocument?.createElement('canvas');
      if(!layer){renderRoom(g,light);return;}
      layer.width=W;layer.height=H;
      const context=layer.getContext('2d');
      if(!context){renderRoom(g,light);return;}
      room={layer,context,light:null};
      layers.set(canvas,room);
    }
    if(room.light!==light){
      renderRoom(room.context,light);
      room.light=light;
    }
    g.drawImage(room.layer,0,0);
  }

  function tail(g, type, x, y, phase, coat, scale) {
    const step=phase%4<2?0:1;
    if(type==='tuft'){
      stamp(g,tufts[step],x-Math.round(scale),y-Math.round(step*scale),scale,coat);return;
    }
    if(type==='pom'){
      stamp(g,pompoms[step],x-Math.round(8*scale),y-Math.round(8*scale),scale,coat);return;
    }
    if(type==='brush'){
      stamp(g,brushTails[step],x-Math.round(10*scale),y,scale,coat);return;
    }
    const curve=type==='up'||step===1?[[1,3],[-1,2],[-3,0],[-4,-2],[-4,-4]]:[[1,3],[-1,3],[-3,2],[-5,1],[-6,0]];
    for(const [dx,dy] of curve)rect(g,x+Math.round(dx*scale),y+Math.round(dy*scale),Math.round(3*scale),Math.round(2*scale),coat[3]);
    for(const [dx,dy] of curve.slice(0,3))rect(g,x+Math.round(dx*scale),y+Math.round(dy*scale),Math.round(2*scale),Math.round(scale),coat[1]);
  }

  function bowl(g, dog, wet, motion, scale) {
    const cx=dog.bowlX;
    const width=13+3*scale;
    const rimY=dog.bowlY;
    const floor=rimY+4+scale;
    const face=wet?'#679ec4':'#cd8263';
    const shade=wet?'#477296':'#a35d4e';
    const glint=wet?'#badcf1':'#fbd0a0';
    const edge=wet?'#344c68':'#694854';
    g.save();
    g.translate(cx,0);
    function facet(points,color) {
      g.fillStyle=color;
      g.beginPath();
      g.moveTo(points[0][0],points[0][1]);
      for(const [x,y] of points.slice(1))g.lineTo(x,y);
      g.closePath();
      g.fill();
    }
    const base=width/2, rim=base*.77;
    facet([[-rim,rimY],[rim,rimY],[base,floor-1],[base-.7,floor],[base-2,floor+.65],
      [-base+2,floor+.65],[-base+.6,floor],[-base,floor-1]],edge);
    facet([[-rim+.7,rimY+.55],[rim-.7,rimY+.55],[base-1.2,floor-1.1],
      [base-2.8,floor-.25],[-base+2.2,floor-.25],[-base+1,floor-1]],face);
    facet([[rim-2,rimY+.55],[rim-.8,rimY+.55],[base-1.3,floor-1.1],
      [base-3,floor-.35],[base-4,floor-.35]],shade);
    facet([[-rim+1.5,rimY+.7],[-rim+3,rimY+1],[-base+3.3,floor-1.1],
      [-base+1.9,floor-1.3]],glint);
    function oval(rx,ry,y,fill) {
      g.fillStyle=fill;
      g.beginPath();
      g.ellipse(0,y,rx,ry,0,0,Math.PI*2);
      g.fill();
    }
    oval(rim+.1,1.8,rimY,edge);
    oval(rim-.6,1.3,rimY,glint);
    oval(rim-1.3,.95,rimY,wet?'#345f89':'#805239');
    if(wet) {
      rect(g,-rim+1.8,rimY,2.4,.4,'#8fc3df');
      if(motion.ripple>=0) {
        // A ring sets off from the tongue just after it strikes the water.
        const wave=motion.ripple;
        g.save();
        g.beginPath();
        g.ellipse(0,rimY,rim-1.2,1,0,0,Math.PI*2);
        g.clip();
        g.strokeStyle='#c3f0f6';
        g.globalAlpha=.95*(1-wave);
        g.lineWidth=.48;
        g.beginPath();
        g.ellipse(0,rimY,.65+wave*(rim-.5),.3+wave*1.25,0,0,Math.PI*2);
        g.stroke();
        g.restore();
      }
    } else {
      // The two high pieces disappear as the pup takes each mouthful.
      const kibble=[[-.67,.25],[.46,.35],[.12,.35],[-.3,-.35],[.60,-.65],[.13,-1.45]];
      const count=kibble.length-Math.min(2,motion.bites);
      for(let i=0;i<count;i++) {
        const [x,y]=kibble[i];
        morsel(g,x*rim,rimY+y,.84);
      }
    }
    g.restore();

    if(wet && motion.lap>.08) {
      // Taper the stroke from the lips and curl the tip forward at full reach.
      const reach=motion.lap, size=dog.unit;
      const tipX=dog.mouthX+(cx-dog.mouthX)*reach;
      const tipY=dog.mouthY+(rimY-dog.mouthY)*reach;
      const bend=tipX-.55*size*reach, middle=(dog.mouthY+tipY)/2;
      g.save();
      g.lineCap='round';
      function tongueLine(color,width) {
        g.strokeStyle=color;
        g.lineWidth=width*size;
        g.beginPath();
        g.moveTo(dog.mouthX,dog.mouthY);
        g.quadraticCurveTo(bend,middle,tipX,tipY);
        g.stroke();
      }
      tongueLine('#844650',2.05);
      tongueLine('#ed9b9d',1.24);
      g.restore();
    } else if(!wet && motion.carry>.03) {
      morsel(g,dog.mouthX,dog.mouthY+.2*dog.unit,dog.unit*(.45+.7*motion.carry));
    }
  }

  function morsel(g,x,y,size) {
    g.save();
    g.translate(x,y);
    g.scale(size,size);
    rect(g,-1.6,-.8,3.2,1.6,'#704537');
    rect(g,-1.1,-1.35,2.1,2.5,'#986239');
    rect(g,-.9,-1.1,1.35,.85,'#e8ac69');
    g.restore();
  }

  function drawRoom(canvas,g,light,count,holidayName) {
    backdrop(canvas,g,Object.hasOwn(roomLights,light)?light:'day',holidayName);
    if(count>=1){
      rect(g,12,80,12,1,'#bd7b59');
      stamp(g,droppings,12,72,1,earth);
    }
    if(count>=2){
      rect(g,25,86,12,1,'#bd7b59');
      stamp(g,droppings,25,78,1,earth);
    }
  }

  function sparkle(g,x,y) {
    rect(g,x,y-2,1,5,suds[0]);rect(g,x-2,y,5,1,suds[0]);
  }

  function wash(g,x,width,scale,phase) {
    const height=Math.round(5+scale*4), bottom=72, top=bottom-height;
    // Waterline, rounded enamel sides and a pair of little feet.
    rect(g,x+5,bottom-1,width-9,2,'#508c85');
    rect(g,x+6,bottom-1,3,3,water.edge);rect(g,x+width-10,bottom-1,3,3,water.edge);
    rect(g,x+2,top+2,width-4,height-4,water.edge);
    rect(g,x+4,top+3,width-8,height-4,water.side);
    rect(g,x+5,top+3,width-10,height-6,'#74cedb');
    rect(g,x+5,bottom-2,width-10,2,water.edge);
    rect(g,x,top,width,3,water.edge);rect(g,x+1,top,width-2,2,suds[1]);
    rect(g,x+8,top+5,Math.round(width/4),1,suds[1]);
    for(let i=0;i<3;i++) {
      const fx=x+3+Math.round(i*(width-14)/2);
      stamp(g,foam,fx,top-3-((phase+i)%4<2?1:0),1,suds);
    }
    for(let i=0;i<3;i++){
      const rise=(phase+i*3)%8;
      const bx=i===1?x+width-1:x-4+i*5;
      stamp(g,bubble,bx+(rise%3===0?1:0),top-7-rise*2,1,suds);
    }
  }

  function sweep(g,phase){
    const stroke=[0,3,7,10,11,8,4,1][phase%8];
    // Blue dustpan on the near floor, brush moving debris toward the lip.
    rect(g,9,80,11,2,water.edge);rect(g,9,77,2,3,water.side);
    rect(g,11,78,8,2,water.surface);rect(g,5,75,5,2,water.edge);
    stamp(g,handBrush,19+stroke,69+Math.floor(stroke/4),1,brushColors);
    sparkle(g,13+(phase%3)*5,67+(phase%2)*2);
  }

  function originalDog(g, key, stage, action, phase, meal) {
    const dog=Object.hasOwn(dogs,key)?dogs[key]:dogs.corgi;
    const scale=stage.body, headScale=stage.head;
    const care=action==='eat'||action==='drink', play=action==='play';
    const beat=phase%8;
    const jump=play ? Math.round([0,1,3,4,2,0,0,0][beat]*scale):0;
    const width=Math.round(dog.width*scale);
    const x=Math.floor((W-width)/2)+(care?-3:0)+(play?[0,1,2,3,3,2,1,0][beat]:0);
    const y=Math.max(2,70-Math.round(dog.feet*scale)-jump);
    const bodyX=x+Math.round(dog.bodyAt[0]*scale);
    const bodyY=y+Math.round(dog.bodyAt[1]*scale);
    const hx=x+Math.round((dog.headAt[0]+(care?1:0))*scale-(headScale-scale)*dog.headWidth/2);
    let hy=y+Math.round(dog.headAt[1]*scale-(headScale-scale)*dog.headHeight*.75);
    if(care){
      const faceHeight=Math.round(dog.headHeight*headScale);
      hy=65-faceHeight-(action==='eat'?Math.round(meal.lift*5*scale):2);
    }else{
      hy=Math.max(1,hy-(!play&&beat===5?1:0));
    }
    const headRight=hx+Math.round(dog.headWidth*headScale);
    rect(g,bodyX-1,69,Math.round(width*.69),2,'#508c85');
    rect(g,bodyX+3,71,Math.round(width*.54),1,'#70aea1');
    tail(g,dog.tail,x+Math.round(dog.tailAt[0]*scale),y+Math.round(dog.tailAt[1]*scale),phase,dog.coat,scale);
    stamp(g,dog.body,bodyX,bodyY,scale,dog.coat);
    stamp(g,dog.head,hx,hy,headScale,dog.coat);
    const blinking=!care&&!play&&phase%21===14;
    for(const ex of dog.eyeXs){
      const left=Math.round(ex*headScale), top=Math.round(dog.eyeY*headScale);
      const rowHeight=Math.round((dog.eyeY+1)*headScale)-top;
      if(blinking){
        const w=Math.round((ex+2)*headScale)-left;
        rect(g,hx+left,hy+top,w,rowHeight,dog.coat[1]);
        rect(g,hx+left,hy+top+rowHeight,w,Math.round((dog.eyeY+2)*headScale)-top-rowHeight,dog.coat[3]);
      }else{
        rect(g,hx+left,hy+top,Math.round((ex+1)*headScale)-left,rowHeight,dog.coat[0]);
      }
    }
    const snoutX=key==='dachshund'?dog.headWidth-3:(dog.eyeXs[0]+dog.eyeXs[1])/2+1;
    const mouthX=hx+Math.round((snoutX+2)*headScale);
    const mouthY=hy+Math.round(dog.headHeight*headScale)-.5;
    return {left:x, width, right:headRight, top:hy, feetY:70-jump, mouthX, mouthY, unit:scale,
      bowlX:mouthX+1, bowlY:65.5};
  }

  function drawDog(g, {breed='corgi', stage='adult', action='idle', time=0, meal}={}, useSprite=true) {
    return (useSprite && window.PocketDogArt?.draw(g,{breed,stage,action,time,meal})) ||
      originalDog(g,breed,stages[stage] || stages.adult,action,Math.floor(time*4),
        meal || ((action==='eat'||action==='drink') && window.PocketMealMotion.sample(action,time)));
  }

  function draw(canvas, state={}) {
    if(!canvas)return;
    if(canvas.width!==W*resolution)canvas.width=W*resolution;
    if(canvas.height!==H*resolution)canvas.height=H*resolution;
    const g=canvas.getContext('2d');
    if(!g)return;
    g.setTransform(resolution,0,0,resolution,0,0);
    g.imageSmoothingEnabled=false;
    const key=String(state.breed||'corgi').trim().toLowerCase().replace(/[ _]+/g,'-');
    const stageName=Object.hasOwn(stages,state.stage)?state.stage:'adult';
    const stage=stages[stageName], scale=stage.body;
    const action=({feed:'eat',water:'drink',eating:'eat',drinking:'drink',playing:'play'})[state.action]||state.action||'idle';
    const time=Number.isFinite(state.time)?Math.max(0,state.time):0;
    const phase=Math.floor(time*4), beat=phase%8;
    // The brush collects the outer pile on its outward pass and the near pile on its return.
    let onFloor=state.mess;
    if(action==='clean'){
      if(time>=1.85) onFloor=0;
      else if(time>=1.05) onFloor=Math.min(1,onFloor);
    }
    drawRoom(canvas,g,state.light,onFloor,state.holidayName);
    // Center the paws and their care items on the woven area of the rug.
    g.save();
    g.translate(0,5);
    const meal = action==='eat'||action==='drink' ? window.PocketMealMotion.sample(action,time) : null;
    const dog = drawDog(g,{breed:key,stage:stageName,action,time,meal});

    if(meal){
      bowl(g,dog,action==='drink',meal,scale);
    }else if(action==='play'){
      const flight=[0,5,10,13,13,9,4,0][beat];
      stamp(g,ball,Math.min(145,dog.right+2+beat),63-flight,1,ballColors);
      if(beat===4||beat===5)stamp(g,heart,Math.min(145,dog.right+3),Math.max(5,dog.top-2),1,heartColors);
    }else if(action==='bath'){
      wash(g,Math.round(dog.left)-2,Math.round(dog.width)+4,scale,phase);
    }else if(action==='clean'){
      sweep(g,phase);
    }
    g.restore();
  }

  window.PocketPixels=Object.freeze({draw,drawRoom,drawDog,breeds:Object.freeze(breeds)});
})();
