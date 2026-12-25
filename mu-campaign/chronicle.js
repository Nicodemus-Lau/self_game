/* 穆大陆手记。遗物正文属于前文明，三条考据分别来自三次战役所处的年代。 */
(() => {
  'use strict';

  /* 名册顺序与行军路线相同。前两组各四人，书院的两路分赴松桥村和南校。 */
  const heroes = [
    { name: '邵岩', job: '井下领班', quote: '带了二十年班，谁也别想让我少点一个人。' },
    { name: '陶青禾', job: '选晶师', quote: '小时候我爹说碎晶没用。去年，他家靠碎晶过的冬。' },
    { name: '阮石生', job: '支架木匠', quote: '我在塌井下听了三天木头响。它会提前招呼你的。' },
    { name: '郁红绡', job: '绞车手', quote: '我给领主绞了九年矿车，今夜给他送最后一车。' },
    { name: '魏长汀', job: '老艄公', quote: '封河那年我就没停过船。怎么，今晚河里没水了？' },
    { name: '林珠', job: '探水人', quote: '我那枚订亲戒指还在东滩底下。那条沟有多深，我懂。' },
    { name: '顾潮', job: '捻缆匠', quote: '我娘拿旧缆养活了七口人。散开的绳，捻回去就是。' },
    { name: '柏芦', job: '渡口灯手', quote: '雾里接生那回，我举了一夜灯。那孩子如今会撑船了。' },
    { name: '苏见微', job: '书院校勘师', quote: '我替大人们删了半辈子书。往后，缺哪页我补哪页。' },
    { name: '狄简', job: '刻版教习', quote: '头一回偷刻课本，刻反了。整班人趴在水缸上念。' },
    { name: '孟葵', job: '舆图学者', quote: '旧图上没有我家那个村。我走过去，一步一步量了回来。' },
    { name: '裴知白', job: '算学讲师', quote: '小时候隔墙听算术。南校那堵墙，明日我亲手拆。' },
    { name: '叶霜', job: '晶纹学者', quote: '我烧裂过六十块试片，课本上得把裂开的也画进去。' }
  ];

  const relics = [
    {
      chapter: '初火', name: '学徒的灯座', place: '黑山矿口，老井盐壳下',
      text: '师父骂我漏刻一道槽。灯每亮六下便暗一下。井里看不见日头，我拿它数着，等哥哥换班。',
      notes: [
        '矿工拿炭拓了底座。刻槽一边深一边浅，落刀的人惯用左手。',
        '工坊照着拓片试刻。补齐第七道槽，灯就常明了。版师坚持把两种刻法都印进课本。',
        '从井壁找到六道一组的计时痕。靠近出口的最后一组，只划了两道。'
      ]
    },
    {
      chapter: '造神', name: '合灯砖', place: '河西营，改道后露出的河床',
      text: '东坑敬火，西坑敬石。今夜两坑的人把灯合在一处，约好从明天起，向同一个名字道谢。',
      notes: [
        '砖上有两排指印。东边的人手上沾着红泥，西边的人沾着煤灰。',
        '两坑原有的祭文各不相同。后来压上去的一行字，恰好盖住了两处旧称。',
        '最早一批矿灯比这块砖早了许多代。合灯那夜，井下早已有了光。'
      ]
    },
    {
      chapter: '黄金时代', name: '赐福灯牌', place: '旧石桥，沉入河底的桥墩',
      text: '敕令帝国各港悬赐福灯，六明一暗。归船初见此灯，须降半帆，向守夜的灯手致意。',
      notes: [
        '老艄公说，六明一暗很好认，搁在一岸的渔火里也错不了。',
        '桥灯的铜模上保留着一道歪刀痕。把学徒灯座的拓片覆上去，两道痕恰好相合。',
        '相隔半个星球的两座港口，灯牌上刻的是同一位皇帝的年号。'
      ]
    },
    {
      chapter: '观测者', name: '试灯簿', place: '石室遗址，夹在两层石门之间',
      text: '甲改灯槽，缄口七日，殿灯如旧。今晨准甲独自祷告，未及一刻，殿灯也不再暗了。',
      notes: [
        '书院在页角辨出一个印记。两盏灯相背而立，中间隔着一堵墙。',
        '研究院另让乙照做。乙只向人讲解，从未祷告。那一室的殿灯始终六明一暗。',
        '末册列出历代赐下的灯法。每一项，都找到了更早署着凡人名字的底稿。'
      ]
    },
    {
      chapter: '帝国黄昏', name: '边关回牒', place: '北林哨，树根托起的旧界石下',
      text: '神谕又催先帝入殿答话。请告知彼岸，今后凡寄给旧都的信，我们两国各收一份。',
      notes: [
        '封口有两枚蜡印，各缺了半边。把它们拼起来，恰是桥头灯牌上的纹章。',
        '两国的学堂都已准许学生免去晨祷。退学名册上，改学民间灯法的名字占了三页。',
        '两岸各存一份观测记录。停止晨祷的学堂越多，殿中应答的灯便越少。'
      ]
    },
    {
      chapter: '神罚', name: '铸币所告示', place: '南湾港，崖下埋没的市集',
      text: '请勿再送旧钱复验。昨夜全城灯灭以后，本所封存四百年的母钱也失了印记。暂以谷物付工。',
      notes: [
        '有人在背面添了一句，水闸打不开，谷仓还在河对面。',
        '两国工坊的停工簿记着同一刻。旧灯的晶砂尚满，换上新砂也点不着。',
        '更晚的告示上挤满各地新政权的印章。在那之后，才有人抄下祂的宣告，称这一切是祂降的罚。'
      ]
    },
    {
      chapter: '弑神战争', name: '十九印粮秤', place: '松桥村，梯田下的古战壕',
      text: '昨日还隔沟互射，今早两营共用一口锅。拿哪一国的碗来，都给足一份。少了算我的。',
      notes: [
        '秤杆上烙着十九道官印。最老的一道已被手掌磨得只剩一弯月牙。',
        '各地粮票背面印了同一张图，教人用新刻法把失效的旧灯重新点亮。',
        '从这年往后，十九种军历只剩一种。新历元年的头一天，联军把矛头转向了天上。'
      ]
    },
    {
      chapter: '玉碎计划', name: '口述片', place: '南校，地窖尽头的黑石匣',
      text: '我记得祖母教的每一句祷词，也知道祂此刻就在头顶。奇怪的是，我再也没法信奉祂了。',
      notes: [
        '记录员问了三遍，受试者三遍都能背出祷词。末尾还纠正了记录员一个错字。',
        '同匣的试题包括辨认晶矿、重刻灯槽、向祖先行礼。受试者一项也没忘。',
        '封条上辨出了“模因”二字。禁令只指向一个对象，甚至允许后人了解这道禁令本身。'
      ]
    },
    {
      chapter: '无神纪元', name: '山中的灯', place: '黑山深处，溪水新切开的岩缝',
      text: '倘若最后一声钟后，山下还有人等着换班，替我把这盏灯带到井口去。灯座底下有我家的姓。',
      notes: [
        '灯座和山石熔成了一块。矿工没能取下它，就在岩壁上凿了一级供人站脚的台阶。',
        '添上新晶砂，灯又亮了。六明一暗。后来每个来试灯的学徒，都把台阶往宽处凿了一点。',
        '把各地岩芯逐一拼合，断裂的纹路遍及整颗行星。灯下那级台阶，如今已经能站下一整班人。'
      ]
    }
  ];

  /* 只把决议交给已集齐手记的结局页面，普通名册与战场不引用这段文字。 */
  const ending = '《玉碎决议》末页\n\n准予执行。\n\n一、将禁止信奉魔法之神的模因留给后世。准许记述祂，研究祂，追究祂所做的一切。\n二、击碎魔法权柄，使其散入整颗行星。神格永毁，魔法之神永无复生之日。战后不设继任者。\n三、撤销所有关于我军归期的通告。\n\n表决后，记录员问，井口的灯还要不要留。\n\n全席同意，留。';

  /* 像素头像使用 32 格方画布。每行从左到右画，句点透出下层。
     眼、耳和衣领共用定位点，帽檐、发辫及面部特征按人单独绘制。 */
  const skins = [
    ['87483b', 'be6d49', 'e69960', 'ffc67e'],
    ['a24e43', 'd97d58', 'f2a772', 'ffda97'],
    ['63353a', '96513e', 'bd7048', 'eb9d63'],
    ['a05248', 'd38669', 'f5b789', 'ffe2ac']
  ];
  const hair = {
    coal: ['221923', '392833', '624033', '935945'],
    copper: ['492232', '8c382d', 'c66032', 'ef9346'],
    sand: ['784336', 'b46b3a', 'e6a451', 'ffe290'],
    silver: ['493c48', '8e7370', 'c8a58b', 'ffe3b7'],
    plum: ['251c31', '443046', '704258', 'b46a58']
  };
  const cloth = {
    teal: ['152c37', '17525c', '378884', '77c3a5'],
    rust: ['481f2a', '872e2a', 'c6552c', 'ff9951'],
    blue: ['24263e', '343e63', '526f91', '94b4bc'],
    moss: ['24332e', '405439', '778744', 'c7c15e'],
    wine: ['38192c', '633047', 'a14753', 'ee7971'],
    ochre: ['5f3025', '9a552a', 'cf8433', 'ffd270'],
    pearl: ['4c3d44', '866c65', 'c8a17e', 'ffe2a1']
  };
  /* 肤色、发色、外衣、衬色。左上缘取亮色，背光一侧落紫褐色阴影。 */
  const looks = [
    [0, 'coal', 'rust', 'ochre'], [3, 'copper', 'teal', 'ochre'],
    [2, 'silver', 'moss', 'rust'], [1, 'coal', 'wine', 'blue'],
    [0, 'silver', 'blue', 'teal'], [2, 'coal', 'teal', 'rust'],
    [2, 'sand', 'ochre', 'blue'], [1, 'copper', 'rust', 'moss'],
    [3, 'silver', 'wine', 'pearl'], [0, 'coal', 'blue', 'rust'],
    [1, 'sand', 'moss', 'teal'], [2, 'coal', 'teal', 'pearl'],
    [3, 'plum', 'blue', 'wine']
  ];
  const cache = [];
  function portrait(i) {
    if (!Number.isInteger(i) || !heroes[i]) return '';
    if (cache[i]) return cache[i];
    const [skin, locks, jacket, trim] = looks[i];
    const colors = { '#': '170f21', W: 'fff3c7', A: '643626', B: 'ac5e2d',
      C: 'eba63a', E: 'ffdc72', V: '82e1c5', X: 'ba4335' };
    const tint = (keys, values) => [...keys].forEach((key, n) => { colors[key] = values[n]; });
    tint('smfl', skins[skin]);
    tint('DHhg', hair[locks]);
    tint('abcd', cloth[jacket]);
    tint('qrtu', cloth[trim]);

    const pixels = Array.from({length: 32}, () => Array(32).fill('.'));
    function paint(x, y, ...rows) {
      rows.forEach((row, v) => [...row].forEach((key, u) => {
        if (key !== '.') pixels[y + v][x + u] = key;
      }));
    }
    /* 先落后发和颈肩。披风的搭襟、皮围裙、学院袍分成三个轮廓。 */
    if ([1, 3, 5, 7, 8, 10, 12].includes(i)) {
      paint(5, 10, '...###############', '..#hHHHHHHHHHHHHDD#', '.#ghHHHHHHHHHHHHHDD#',
        '.#hHHHHHHHHHHHHHHDD#', '.#hHHDDHHHHDDHHHHDD#', '.#hHHDHHHHHHDHHHHDDD#',
        '.#hHHDHHHHHHDHHHHDDD#', '.#hHHDHHHHHHDHHHHDDD#', '#ghHHDHHHHHHDHHHHHDD#',
        '#hHHDDHHHHHHDDHHHHDDD#', '#hHHDDHHHHHHDDHHHHDDD#', '#hHHDDHHHHHHDDHHHHHDD#',
        '#hHHDHHHHHHHDDHHHHHHDD#', '#HHDDHHHHHHHDDHHHHHHDD#', '#######################');
    }
    paint(1, 21, '..........#sssssmmss#', '........##msssssmmss##',
      '......##dcbasssssssaab##', '....##dcccbbaasssaabbbaa##',
      '..##ddcccccbbbaaabbccbbbaa##', '.#ddcccbbcccbbaabcbccbbbbaaa#',
      '#ddcccbbbccbbbaabbbccbbbbaaaa#', '#dcccbbbbbcbbbaabbbcbbbbbbaaa#',
      '#cccbbbbbbbcbbaabbbabbbbbbaaa#', '#ccbbbbbbbaaabbaabbaabbbbbbaa#',
      '#cbbbbbaaaaabbbaabbaaaabbbbaa#');
    if (i < 4) paint(6, 24, 'ABCA..........BBA', '.ABCA........BBA', '..ABBA......BBA',
      '...AWCA....EBA', '...ACBAAAAABBA', '...ABBBBBBBBBA', '...ABBAAAAAABA', '...ABBAAAAAABA');
    else if (i < 8) paint(8, 22, '##uttr......ttr#', '#utttrrrrrrrtrq#',
      '#uttrtttttrrrrq#', '.#rtuuuttttrrq#', '..#rrtttrrrqq#', '...##rrrrqq##',
      '.....#qqrq#', '.....#trrr#', '....#ttqrr#', '...#utr#qr#');
    else paint(7, 23, 'Eruu..........tqC', '.Crtuu.......trC',
      '..Crttu.....trC', '...Crttu...trC', '....Crttu.trC', '.....CrtttrC',
      '......CrtrC', '.......CrC', '........C');

    /* 侧转的脸，近眼比远眼多一格；明暗分界从眉骨沿鼻梁落到下颌。 */
    paint(7, 4, '......#########', '....##HHHHHHHHD##', '...#hhHHHHHHHHHDD#',
      '..#ghHHHHHHHHHHDDD#', '..#hHHHHDDsmmmmsDD#', '.#ghHHDsmfffffmmsD#',
      '.#hHHDmfllllfffmmD#', '.#HHHDmfllllffffms#', '.#HHHmllfffffffmm#',
      '.#HDmflfffffffmmm#', '.#DDmffllllfffmmm#', '.#Dsmffllllfffmmm#',
      '.#smfllfffllffmmm#', '.#smsflffflffmmms#', '.#fmsmfffffmmfmms#',
      '..#ssmffffffffffs#', '...##smfffffffmm#', '.....#smfmmmfmms#',
      '......#smmfffms#', '.......##sssss#', '.........#####');
    paint(12, 13, '.DDDD...DDD', '.......m', '.W##W.flW##', '..DD..fl..D',
      '......flm', '......sss', '.....l', '....sDDDs');
    if ([1, 3, 5, 7, 8, 10, 12].includes(i)) {
      paint(12, 13, '..DDD...DDD', '.fff...mfff', '#W##W.flW##', '.m.s..fl.ms',
        '.mmm.....mm', '........', '....mXXs', '....sXXs');
      paint(9, 19, 'E', 'C', 'A');
    }
    if ([0, 2, 4, 6, 9, 11].includes(i)) {
      paint(13, 13, 'DDDh....DD', '...DD..DD', 'W##W.flW##', 'mDD..flmDD');
    }
    /* 每顶帽子和每件工具都以像素独立绘制，轮廓在名册缩小显示时仍可区分。 */
    switch (i) {
      case 0: // 矿帽正中嵌着带铜圈的晶灯。
        paint(4, 2, '.........########', '.......##ddcccbbb##', '.....##ddccbbbabbbb##',
          '....#ddcccbbbbaabbbaa#', '...#ddcccbbbbbaabbbaa#', '...#dccbbbbbbaaaaaaaa#',
          '..##EEEECCCCCCBBBBBBBA##', '.#WEECCCCBBBBBBBBBBAAAAA#', '.#######################');
        paint(15, 4, '..AAA', '.AEECA', 'AEWWWBA', 'ACWVEBA', 'ABVCEBA', '.ABBAA', '..AAA');
        paint(10, 17, 'DD..........DD', 'DHH...DDDD.DHD', 'DHHHHDhhhhHHD', 'DHHHDHssssDHD',
          '.DHHHDHHHHHHD', '..DHHHhHHHDD', '...DHHHHHDD', '....DDHHDD', '......DD');
        break;
      case 1: // 铜红短卷发，单眼磨晶镜。
        paint(6, 3, '.......######', '....###gghhhh###', '..##gghHHghHHHHH#',
          '.#ggghHHhhhHHHHhH#', '.#ghhHHHhhHHDHHHHH#', '#ghHHghhHHHD.HHDHH#',
          '#hHggghHHHD...D.DH#', '.#hgghHHDD..H....D', '.#hhhHHD...D', '..#HHD');
        paint(8, 12, '.....ABCCA', 'ABBBAC....A', '....AWV...B', '....AC....B',
          '....AB....B', '.....ABCCA');
        paint(15, 19, 'mffffsm', '.sXXXs', '..lfl');
        paint(6, 23, '.AA', 'ACBA', 'AECA', '.BA');
        break;
      case 2: // 后梳灰发和插在耳后的木尺。
        paint(7, 3, '....###.####', '..##ggg#gggh###', '.#gghhhggghhhHH##',
          '#gghHhghhHHHhhhhH#', '#ghHhhhHHDHHHHHHDD#', '.#hhhHDssmssDDDDDD#', '..#HHD');
        paint(5, 10, 'WC#', 'EC#', 'EC#', 'EC#', 'EC#', 'EC#', 'EC#', 'EC#', 'BA#');
        paint(11, 18, 'D....s...', 'HH..ghhhhHHH', 'hHHghHHHHHHHD', 'HhhH....ss.HD',
          '.HHHhHHHHHHHD', '..HHHHHhhHHD', '...DHHHHHHD', '....DDDDDD');
        paint(19, 12, 'ss', '.s', '.s');
        break;
      case 3: // 高髻、发带和抛光铁扣。
        paint(3, 0, '...######', '..#hhghHH##', '.#ghhHHHHD#', '#ggHHHHHHD#',
          '#hHHHHHHHD#', '.#HHHDDDD#', '..#dcccbba#', '.#dccbbba#');
        paint(6, 7, '....##ddccccccbbb##', '..##ddccccbbbbbbbba#', '.#ddccbbbbbbbbbbbaaa#',
          '.#ccbbaa###########', '.#bba#', '#cba#', '#cb#', '#b#');
        paint(9, 8, '.AA', 'EWC#', 'CBA#', '.A');
        paint(12, 13, 'DDfff....DD', '..DDDf.mDD', 'DW##W.flW##');
        paint(15, 19, '.fffsXs', 'sXXXsmm', '.smmm');
        paint(8, 23, '.###', '#WCC#', '#CAAC#', '.#AC#', '..##');
        break;
      case 4: // 斗笠和白须。
        paint(0, 1, '..............####', '............##EECC##', '..........##WECCBCCC##',
          '........##WECBECCBBBBC##', '......##WECCECCBBBCBBBBC##',
          '....##WEECCECCBBBBBCCBBBBC##', '..##WECCCECCCBBBBBBCCBBBBBBC##',
          '##EEECCCCCCBBBBBBBBBBBBBBBBBBAA#', '#CCBBBBBBBBBBBBBAAAAAAAAAAAAAAA#',
          '.##############################');
        paint(10, 17, 'hH..........D', 'hhH..ghhhhHHD', 'hHhHggghhhhHHD',
          'HhhhhhHsssDHHD', '.HhhHhhHHhhhH', '..HhhghhHHhHD', '...HghhHHHHD',
          '....HhghhHD', '.....HhhHD', '......HHD', '.......D');
        break;
      case 5: // 鹭翎束发，水色耳坠。
        paint(4, 1, '...##', '..#WW#', '.#Wdd#', '#Wddc#', '#Wdcc#', '#dccb#',
          '.#ccb#', '..#cb#', '...#b#', '....B');
        paint(8, 5, '......ABCCCCCBBA', '....ABCEEEECCBBAA', '...ABBCBAAAAAABBA',
          '..AhhhHHHHD....DD', '.AHhhHHHD.D', 'AHhhHHD..D', 'HhHHDD', 'HHHD');
        paint(12, 14, 's...s...ms', '.WW#W.flW#W', '.mss..fl.m',
          '.sfs.s....s', '....m.', '...mfmmfs', '....sXXs');
        paint(8, 19, '.E', '.B', '.V', 'VWV', 'CVB', '.B');
        paint(5, 20, 'hHD', 'HhD', '.hH', '.HhD', '..hHD', '..HhD', '..ECA', '..HHD', '...D');
        break;
      case 6: // 水手头巾、金色鬓角和肩上的粗缆。
        paint(3, 3, '.........#######', '.......##uttttrr##', '.....##uttrtrrrrrr#',
          '....#uttrrttrrrrqqq#', '...#uttrrrrtttrrrqqq#', '...#trrrrttrrrrttttrr#',
          '..##tutttrrrrrrrrqqqq#', '.#uttrrrrqqqqqqqqqqq#', '#ttr###gghhDD',
          '#tr#..#hhH', '#r#...#hhH');
        paint(10, 18, 'hH...........', 'hHH..hhhhhhhH', 'HhhH........H', 'DHhhH.....HH',
          '.DHhHhhhhHHD', '..DHHhhhHHD', '....DHHHHD', '.....DDDD');
        paint(13, 14, 'ffmms..msm', 'fDDDf.flDD', 'smllm.flms');
        paint(15, 20, 'DWWWWWs', '.sDDDs');
        paint(3, 23, '..#EBCB#', '.#EEBCEB#', '#EBCBBBCB#', '#BCEBCBEE#',
          '#BBBCBEBB#', '#CBEEBBCC#', '.#EBBCCB#', '..#CCBB#', '...####');
        break;
      case 7: // 宽兜帽，额前的铜灯花。
        paint(3, 2, '.........########', '.......##ddccbbba##', '.....##ddcccbbaabaa##',
          '....#ddcccbbbbaabbbaa#', '...#ddccbbbbbaaabbbbaa#', '..#ddccbbbbaaa####bbbaa#',
          '..#dccbbbba##ghhhH##baa#', '.#dccbbba##hhHHHHHHD#aa#', '.#dccbba#hhHHD....DD#ba#',
          '.#ccbbba#hhHD........#a#', '.#ccbbba#hHD.........#a#', '#dccbba#HHD..........#a#',
          '#dccbba#HD...........#a#', '#dccbba#.............#a#', '#ccbbba#.............#a#',
          '#ccbbaa#.............#a#', '#ccbbba#.............#a#', '#ccbbba#.............#a#',
          '#cbbbaaa#...........#aa#', '#cbbbbaaa#.........#aaa#', '.#cbbbbaaa#.......#aaa#',
          '..#cbbbbaaa#.....#aaa#', '...#ccbbbbaaa###aaaa#', '....#cccbbbbaaaaaaa#');
        paint(16, 4, '..E', '.EWC', 'EWXEC', '.CEC', '..B');
        paint(14, 19, 'sfffffms', '.sXXXXs', '..mllm');
        break;
      case 8: // 高盘银发、簪子和链镜。
        paint(6, 1, '....#######', '..##gghhhhh##', '.#ggghhhHHHHH#', '#gghhHHhhHHHHD#',
          '#ghhHHHhhhHHHD#', '.#hhhHHHHHDDDD#', '..#####HHHHHD');
        paint(4, 5, 'EEC', 'EWCBBBBBBBCCCCCCEEE', '.CB');
        paint(7, 8, '....hghhHHHD..HHHD', '...hgghhHHD....HHD', '..ghhhHHD.......HD',
          '..hhHHHD', '..hHHD', '..HHD');
        paint(9, 13, '....ACCCC.....ACA', 'BBBBA....B...B...B', '...B.....ABBB....B',
          '..CB.....A...A...A', '..B.ABBBA.....ABA', '..C', '..B');
        paint(14, 19, 'msffffms', '.smDDsm', '.mfmfm', '..ss');
        paint(5, 25, '#ECA', 'EWECA', 'ACBA', '.A');
        break;
      case 9: // 软帽下夹着两把短刻刀。
        paint(3, 2, '........#########', '.....###ddcccccbb##', '...##dddccbbbbbbbba##',
          '..#ddccccbbbbbbaabbba#', '.#dccbbbbbbaaaabbbaaa#', '.#ccbbbaaaaaabbbbbaaa#',
          '..#bbaaaabbbbaaaaaaa#', '...#aa########ccccba#', '....##ddccccccbbbbaa#',
          '.....################');
        paint(5, 4, 'W..E', 'EW.C', '.E.W', '.CEC', '..CB', '..AA');
        paint(12, 18, '....s.....', '..DDHHHHHD', '.DHHHD.DDHD', '..DD......D',
          '.....HHHD', '.....HHD', '......D');
        paint(4, 28, '...EB', '..EB', '.EB', 'EB');
        break;
      case 10: // 偏分的金发和旅人宽檐帽。
        paint(2, 1, '...........#######', '..........#ddccbbb#', '.........#ddccbbbaa#',
          '........#ddccbbbbbaa#', '.......#ddccbbbbbbbaa#', '......#dduuuttttrrrqq#',
          '.....##cctttrrrrrqqqq##', '...##ddccccccccbbbbbbaa##',
          '.##dcccccbbbbbbbaaaaaaaaa##', '#cbbbbbaaaaaaaaaaaaaaaaaaaa#', '.##########################');
        paint(6, 12, '.#gghhHHHD', '.#ghhhHHD', '.#ghHHHD', '.#gHHH', '.#ghHH', '.#hgHH',
          '.#hhHH', '.#HhhH', '..#HghH', '..#HghhH', '...#HghHD', '....#hhhHD',
          '.....#HHHD', '......#HH#', '.......##');
        paint(7, 4, '..W', '.WC', 'WE', 'EB', 'B');
        paint(12, 14, '.mmlf..mmm', '.W##W.flW##', 'lmllm.flmms',
          'msfsm....ms', '..m...sss', '..sfffffm', '...sWWWs', '....mss');
        break;
      case 11: // 讲师的折角方巾、髭须和算盘珠。
        paint(6, 1, '...######.....#####', '..#dccccc#####cccba#', '..#dcbbcccccbbbbbba#',
          '..#dcbabbbbbbbabbba#', '..#dcbaabbbaaaabbba#', '..#dcbbbaaaabbbbbba#',
          '..#dccbbbbbbbbbbbaa#', '...#duuutttrrrrrqq#', '...#tttrrrrrqqqqqq#',
          '....##############');
        paint(12, 19, '..DHhhH.HhHD', '.DHD......DHD', '....D.....',
          '....HHDHD', '....DHHD', '.....DHD', '.....DD', '......D');
        paint(3, 26, '...#EB', '..#WC#', '.#EB#', '#WC#', 'EB#', 'B#');
        break;
      case 12: // 紫发、编结额链、青晶吊坠。
        paint(5, 3, '.......########', '.....##hgghhHHH##', '....#ghhhHHHHHHHH#',
          '...#ghhHHHHhhHHHHH#', '..#ghhHHHhhHHHHDHHD#', '..#hhHHhhHHHHD.DHHD#',
          '.#ghHhhHHHHD....DHH#', '.#hhHHHHHHD......DH#', '.#hHHHHHHD........D#',
          '.#hHHHHHD', '.#hHHHHD', '.#hHHHD', '.#hHHHD');
        paint(9, 8, 'EC.............CB', '..ECB.......CBB', '.....ECEVECB', '.......V', '.......B');
        paint(12, 13, 'DDlf....mDD', '..DDm..mDD', '#W##W.flW##');
        paint(16, 19, 'fffff', 'sXXXs');
        paint(6, 19, 'ECA', '.B', '.V', '.B');
        paint(13, 25, '....B', '...CEB', '..CVWVB', '.CVWWVVB', '..BVVBA', '...CB', '....A');
        break;
    }
    /* 同色横段合并为一条 SVG 路径，缩放时保持像素边缘；多次打开名册复用字符串。 */
    const paths = {};
    pixels.forEach((row, y) => {
      for (let x = 0; x < row.length;) {
        const key = row[x];
        let end = x + 1;
        while (row[end] === key) end++;
        if (key !== '.') paths[key] = (paths[key] || '') + 'M' + x + ' ' + y + 'h' + (end - x) + 'v1H' + x + 'Z';
        x = end;
      }
    });
    const art = Object.entries(paths).map(([key, d]) => '<path fill="#' + colors[key] + '" d="' + d + '"/>').join('');
    cache[i] = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="60" height="60" role="img" aria-label="' +
      heroes[i].name + '" shape-rendering="crispEdges">' + art + '</svg>';
    return cache[i];
  }

  window.MuLore = { heroes, relics, ending, portrait };
})();
