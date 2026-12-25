/* 国家意志的微型道具。以 32 格为母版，左上受光、右下压暗。
   每枚都用实色切面画出材料和厚度，不引用外部字体、贴图、滤镜或共享 ID。 */
(() => {
'use strict';
const ink='#211b19', umber='#663918', bronze='#ac6425', gold='#e7a73d',
  light='#ffdc78', shine='#fff4bc', ivory='#fff2cd', tan='#ca9653',
  steel='#8299ac', ice='#d1e7ec', silver='#f4ffff', iron='#405367',
  dark='#182538', red='#ba3023', scarlet='#ff6641', wine='#671b21',
  sea='#126166', jade='#41bca1', mint='#b9f7cf', blue='#2165ac', sky='#5bd5fc';

/* 小尺寸仍能辨别轮廓。硬阴影只加在主轮廓，内部刻线不叠加阴影。 */
const rim=(c,w)=>c?' stroke="'+c+'" stroke-width="'+w+'"':'';
const p=(c,d,s,w=1)=>'<path d="'+d+'" fill="'+c+'"'+rim(s,w)+'/>';
const line=(c,w,d)=>p('none',d,c,w);
const oval=(c,x,y,rx,ry=rx,s,w=1)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" fill="'+c+'"'+rim(s,w)+'/>';
const group=(transform,body)=>'<g transform="'+transform+'">'+body+'</g>';
const lift=(c,d,s=ink,w=1.45)=>group('translate(.3 1.1)',p('#110e11',d,'#110e11',w))+p(c,d,s,w);
const pin=(x,y,r=1.6)=>oval(gold,x,y,r,r,umber,.8)+oval(shine,x-r*.22,y-r*.35,r*.54,r*.45);
const spark=(x,y,r=3)=>group('translate('+x+' '+y+') scale('+(r/3)+')',p(silver,'M0-3 1-1 3 0 1 1 0 3-1 1-3 0-1-1Z'));
const ruby=(x,y,r=3)=>group('translate('+x+' '+y+') scale('+(r/3)+')',
  p(wine,'M0-3.5 3 0 0 3.5-3 0Z',light,1)+p(scarlet,'M0-2.8 2.3 0H-2.3Z')+p(red,'M0-2.8 0 2.8-2.3 0Z')+oval(shine,-.6,-.9,.65));
const mirror=body=>body+group('translate(32 0) scale(-1 1)',body);
const items=Object.create(null);

/* 黄铜环的暗面和镀层分开画，币面、珐琅章与罗盘共用同一铸造工艺。 */
function bezel(face) {
  return oval(ink,16,17,14.9,14.7)+oval(bronze,16,16,14,14,ink,1.2)+
    oval(gold,16,15,13.65,13.4)+line(shine,1.45,'M3.2 16A13 13 0 0 1 23 4.3')+
    line(umber,1.2,'M8 26Q16 32 24 26')+
    oval(face,16,15.4,10.95,10.9,umber,1.55)+line(light,1,'M6 20Q12 31 23 24');
}
items.globe=
  lift(bronze,'M14 21H18L19 25 24 27 25 29H7L8 27 13 25Z')+
  p(light,'M15 22H17V26L22 27H10L15 25Z')+
  line(ink,4.5,'M5 5C-2.8 20 13 32 27 22M5 4L27 23')+
  line(gold,2.6,'M5 5C-2.8 20 13 32 27 22M5 4L27 23')+
  line(shine,1,'M4 7Q0 18 11 24')+
  oval('#143a6c',16,13,11.5,11.5,ink,1.2)+oval(blue,15,12,10,10)+oval('#439aca',13,10,7,6)+
  p('#458555','M5.2 11Q6 5 12 2.6L16 4 15 7 18 9 15 12 12 11 10 14 7 12ZM10 14 14 13 19 16 15 22 13 22 12 18 10 17ZM20 6 24 6 26.7 10 24 11 24 16 21 15 19 11Z')+
  p('#b2cb74','M6 10Q8 5 12 3L15 4 13 7 16 9 12 9 9 12ZM11 14 14 13 17 15 15 18 13 17ZM21 7 24 7 25 10 20 10Z')+
  line('#c8fff2',1.3,'M6 10Q8 3 16 2.7')+line(sky,.85,'M20 22Q25 20 26 15')+pin(5,4,1.8)+pin(27,22,1.8);
items.map=
  lift(tan,'M2 6 11 2 21 6 29 3 30 25 21 29 11 25 2 29Z')+
  p('#f9e5aa','M3 7 11 3V24L3 27ZM20 7 28 4 29 24 20 27Z')+
  p('#d8ad6a','M11 3 20 7V27L11 24Z')+
  line(shine,1.25,'M3 18V7L11 3 20 7 28 4M20 7V27')+
  p('#80924c','M4 12 7 8 10 12 11 11 13 15 9 14 7 12ZM19 23 24 17 28 22 25 21 24 22 22 21Z')+
  line('#438e9c',2,'M4 23Q14 19 11 16T16 11L17 6')+
  line(umber,1.2,'M12 22 13 21M15 20 16 19M17 17 18 16M19 15 20 14')+
  line(wine,3.4,'M20 9 25 14M20 14 25 9')+line(red,1.65,'M20 8.5 25 13.5M20 13.5 25 8.5');
items.person=
  lift(iron,'M3 28Q3 21 11 19L12 15H21V19Q28 20 29 28L20 30H11Z')+
  p(steel,'M4 27Q5 21 11 20L10 25ZM21 20 26 22 28 27 22 25Z')+
  line(ice,1.6,'M5 25Q6 22 10 21M22 21 26 23')+
  p(red,'M8 18 20 16 24 21 15 28 9 25Z',wine)+p(scarlet,'M9 19 20 18 21 20 13 23 9 22Z')+
  p('#ab6540','M10 10H24L23 17 19 21 14 20 10 17Z',ink,1.2)+
  p('#f7c27f','M17 11H24L22 16 21 19H17L15 16Z')+
  line(ink,2,'M17 13 22 13')+p(umber,'M18 16 22 16 20 18 17 17Z')+
  lift(iron,'M5 12 7 10Q8 2 16 2 24 2 25 10L28 11 25 13 15 12 13 20 8 18 7 13Z')+
  p(steel,'M8 10Q9 3 16 3 21 3 23 9ZM8 12 14 12 11 18 9 17Z')+
  p(ice,'M9 9Q11 4 16 4L14 9ZM9 13 12 13 10 16Z')+
  line(gold,1.65,'M6 11Q16 9 27 11M17 3 19 10')+line(shine,.9,'M8 10 18 9')+pin(11,14,1.35);
items.home=
  line(ink,2.5,'M16 11V2')+p(red,'M16 2 27 3 24 5 27 7H16Z',wine)+line(scarlet,1,'M17 3 24 4')+
  lift(steel,'M3 29 4 18 2 16V10H6V13H9V9H12V7H20V9H23V13H26V10H30V16L28 18 29 29Z')+
  p(iron,'M4 16H28V19H4ZM9 18H23V29H9ZM16 8H21V15H16Z')+
  p(ice,'M3 11H5V14H9V16H3ZM11 10H15V15H11ZM24 14H27V11H29V16H24ZM5 18H8V26H5ZM24 18H26V26H24Z')+
  line(dark,2,'M7 20V22M25 20V22M14 11V13M18 11V13')+
  p(ink,'M11 29V24Q16 16 21 24V29Z',gold,1.8)+line(umber,1.4,'M14 24V29M18 24V29')+
  line(shine,1.3,'M3 16H29M12 8H20')+line(iron,2,'M3 28H9M23 28H29');
items.focus=
  oval('none',16,16,11,11,ink,5.3)+oval('none',16,16,11,11,gold,3)+
  line(shine,1.45,'M5 14A11 11 0 0 1 18 5M22 25Q25 23 26 20')+
  [0,90,180,270].map(a=>group('rotate('+a+' 16 16)',
    p(bronze,'M14 2H18V8L16 12 14 8Z',ink,1.2)+p(shine,'M14.5 2.6H17L16 10 14.5 7Z'))).join('')+
  ruby(16,16,4.1);
items.coin=bezel(bronze)+
  oval(gold,16,15,9.8)+oval('#efb044',15,14,8.6)+
  [0,30,60,90,120,150,180,210,240,270,300,330].map(a=>group('rotate('+a+' 16 15)',line(umber,.9,'M16 2.4V4'))).join('')+
  p(umber,'M16 6 23 15 16 24 9 15Z')+p(light,'M16 6 22 14 16 21 10 14Z')+
  p(shine,'M16 6 16 15 10 14Z')+p(bronze,'M16 15 22 14 16 21Z')+
  p(umber,'M16 11 19 15 16 19 13 15Z')+spark(7,7,3.4);
items.power=
  p(steel,'M20 10Q12 7 16 5 11 5 10 2 15 4 18 2 26 1 25 7Z',iron)+
  p(ice,'M14 3Q25 0 24 5L20 4 16 5Z')+
  lift(iron,'M2 29V10L11 15V10L18 15 19 6H26L28 15 30 17V29Z')+
  p('#934635','M18 16 20 7H25L26 17Z')+line('#e9ae7e',2,'M19 8H25M19 12H26')+
  p(steel,'M3 13 10 17H3ZM12 13 19 17H12ZM3 18H27V20H3Z')+
  line(ice,1.3,'M3 11 11 16M12 11 20 16M19 6H26')+
  p(ink,'M3 20H18V28H3Z')+line(gold,2.8,'M6 22V26M11 22V26M16 22V26')+
  p('#f2762f','M19 29V24Q23 16 28 24V29Z',ink,1.3)+p(shine,'M21 29V25Q24 20 26 25V29Z');
items.gem=
  lift('#123764','M3 10 10 3H22L29 10 27 18 16 30 5 18Z')+
  p('#259adf','M4 10 11 4H21L28 10 26 17 16 28 6 17Z')+
  p(sky,'M4 10 11 4H21L28 10 17 14Z')+p('#e1ffff','M4 10 11 4 14 4 10 11Z')+
  p('#b3faff','M10 11 16 4 22 11 16 14Z')+
  p('#45d8ff','M10 11 16 14 16 28Z')+p(blue,'M22 11 16 14 16 28Z')+
  p('#154892','M4 10 10 11 16 28 6 17Z')+p('#227be9','M28 10 22 11 16 28 26 17Z')+
  line(sky,1.3,'M5 11 7 17 16 28 26 17')+line(silver,1,'M4 10 10 11 16 14 22 11 28 10M11 12 16 26')+spark(10,10,4);
items.flag=
  lift(wine,'M6 6Q12 1 19 5 24 8 30 5L26 12 30 20Q24 23 17 19 12 17 6 21Z')+
  p(red,'M7 6Q11 2 18 6 25 9 29 6L25 12 28 18Q23 21 17 17 12 15 7 18Z')+
  p(scarlet,'M8 6Q13 3 16 6L15 16Q11 15 8 17ZM24 8 28 7 25 12 27 17 23 17Z')+
  line(gold,1.5,'M7 7Q12 3 18 6 24 10 29 6M7 19Q12 15 18 18 24 22 29 19')+
  p(shine,'M14 7 15 10 19 12 15 13 13 16 12 13 9 11 12 10Z')+
  line(ink,4.6,'M5 4V29')+line(bronze,2.8,'M5 4V29')+line(light,1.2,'M4.5 4V28')+pin(5,4,2.6);
items.shield=
  lift(gold,'M16 1Q22 6 29 6L27 17Q26 24 16 30 6 24 5 17L3 6Q10 6 16 1Z')+
  p('#234164','M16 4Q23 8 26 8L24 18Q22 23 16 27 10 23 8 18L6 8Q12 7 16 4Z',umber,1.4)+
  p('#3b759c','M16 5V26Q10 23 8 17L7 9Z')+
  p(steel,'M7 13 16 7 25 13 24 19 16 13 8 19Z')+
  p(ice,'M7 13 16 7 16 13 8 19Z')+line(silver,1.45,'M8 13 16 8 24 13')+
  line(shine,1.25,'M7 19 4 7Q10 7 16 2L22 5M16 14V24')+
  pin(16,11,2)+pin(6,9,1.35)+pin(26,9,1.35);
items.book=
  lift(wine,'M2 6Q9 3 16 8 23 3 30 6V27Q24 25 17 29H15Q9 25 2 27Z')+
  p(tan,'M3 6Q9 3 16 7 23 3 29 6V25Q22 23 16 27 10 23 3 25Z')+
  p('#f4d8a5','M4 4Q11 3 16 7 21 3 28 4V23Q21 22 16 26 10 22 4 23Z',umber)+
  p(ivory,'M5 5Q9 4 13 6L15 24Q10 21 5 22ZM20 6Q23 4 27 5V21L18 23Z')+
  line('#8b633e',1.2,'M16 7V25M7 9 13 10M7 13 13 14M7 17 12 18M19 14 25 13M19 18 25 17')+
  p(red,'M21 5 25 4V15L23 13 21 15Z')+line(shine,1,'M4 4V22M18 8V23');
items.research=
  lift(ice,'M11 4H21V13L29 25Q30 29 25 29H7Q2 29 3 25L11 13Z')+
  p('#3a6c86','M13 6H20V14L27 25Q28 27 24 27H7Q4 27 6 24L13 14Z')+
  p('#87c9d2','M14 7H18V14L23 22 8 23 14 14Z')+
  p('#047f83','M10 17Q15 15 21 17L27 25 26 27H6L5 25Z')+
  p('#2dc5b3','M10 18Q14 20 21 17L24 23Q15 27 6 25Z')+
  line(mint,1.5,'M10 18Q15 19 21 17')+oval(silver,12,22,1.6)+oval(mint,19,24,1.1)+oval(blue,18,14,1.35)+
  p(bronze,'M10 2H22V7H10Z',ink,1.35)+p(light,'M11 3H21V5H11Z')+
  line(silver,1.5,'M12 8V13L5 24')+spark(25,10,3.3);

items.hall=
  lift(iron,'M2 10 16 2 30 10V13H27V24L30 26V29H2V26L5 24V13H2Z')+
  p(sea,'M3 10 16 3 29 10Z',gold,1.7)+
  p(ice,'M3 11H29V13H3ZM3 26H29V28H3Z')+
  [5,11,17,23].map(x=>group('translate('+x+' 0)',
    p(steel,'M0 13H4V25H0Z')+p(ivory,'M0 13H2.4V24H0Z')+
    line(light,1.4,'M0 14H4M0 24H4'))).join('')+
  pin(16,7.5,2.2)+line(shine,1.2,'M2 10 16 2 30 10M4 26H26');
items.dice=
  lift(tan,'M2 8 14 2 29 7 30 23 18 30 3 25Z')+
  p('#eee1ba','M3 9 17 14 18 29 4 24Z')+
  p('#d2ae73','M18 14 28 8 29 22 19 28Z')+
  p(shine,'M3 8 14 3 28 7 17 13Z')+
  line(silver,1.3,'M3 8 17 13 28 7M17 13 18 28M3 9 4 24')+
  [[8,8],[15,6],[16,10],[23,8]].map(([x,y])=>oval(ink,x,y,1.8,1.1)).join('')+
  [[7,14],[11,19],[15,24]].map(([x,y])=>oval(dark,x,y,1.95)).join('')+
  oval(red,24,18,2.8,3.2,wine,1)+oval(scarlet,23.5,17,1.5);
items.peace=
  lift(bronze,'M14 7H18V24L23 26 24 29H8L9 26 14 24Z')+
  p(light,'M15 8H17V25L20 27H12L15 25Z')+
  mirror(line(ink,2.7,'M2 18 7 8 12 18Z')+line(light,1.35,'M2 18 7 8 12 18')+
    p(bronze,'M1 17H13Q12 23 7 23T1 17Z',ink,1.25)+
    p(gold,'M2 18H10Q8 23 5 21Z')+line(shine,1.5,'M2 18H12'))+
  line(ink,4,'M4 9 16 6 28 9')+line(gold,2.4,'M4 9 16 6 28 9')+
  line(shine,1,'M4 8 16 5 28 8')+
  p(jade,'M16 1 20 6 16 11 12 6Z',ink,1)+line(shine,1.4,'M13 6 16 2 19 6 16 10Z');
items.back=
  lift(bronze,'M2 16 15 4 16 11H29V21H16L15 28Z')+
  p(gold,'M3 16 14 6V12H28V19H14V25Z')+
  p(light,'M3 16 14 6V12H28V15Z')+
  line(shine,1.55,'M4 15 14 6M16 12H28')+line(umber,1,'M5 17H13M16 18H27');
/* 链环斜置以腾出开口和交叠空间。绕中心收小一成，避免粗描边被画框截掉。 */
items.link=group('translate(16 16) scale(.9) rotate(42) translate(-16 -16)',
  line(ink,7,'M15 15Q10 15 10 10V6Q10 1 16 1T22 6V10Q22 15 18 15')+
  line(bronze,4.8,'M15 15Q10 15 10 10V6Q10 1 16 1T22 6V10Q22 15 18 15')+
  line(light,2.7,'M14 14Q10 14 10 10V6Q10 1 16 1T22 6V9')+
  line(shine,1.3,'M9 8Q8 0 16 0')+
  line(ink,7,'M14 17Q10 17 10 23V26Q10 31 16 31T22 26V23Q22 17 17 17')+
  line(steel,4.8,'M14 17Q10 17 10 23V26Q10 31 16 31T22 26V23Q22 17 17 17')+
  line(ice,2.35,'M14 17Q10 17 10 22V26Q10 31 16 31M17 17Q22 17 22 21')+
  line(ink,6,'M16 9V23')+line(gold,3.6,'M16 9V23')+line(shine,1.3,'M15.5 9V21'));
items.play=
  lift(gold,'M6 3Q6 1 9 3L29 15V17L9 29Q6 31 6 28Z')+
  p(sea,'M9 6 26 16 9 26Z',umber,1.3)+
  p(jade,'M10 7 24 16H11Z')+p(mint,'M10 8 15 15 11 23Z')+
  line(shine,1.45,'M7 26V3L27 15');
items.pause=mirror(
  lift(bronze,'M5 4H13V28H5Z')+p(gold,'M6 5H12V25H6Z')+
  p(shine,'M6 5H12L9 8V23L6 26Z')+p(light,'M7 8H10V22H7Z'));
items.help=bezel('#1d4266')+
  oval('#296897',15,13,9,8)+line('#468fbb',1.4,'M7 14Q8 6 17 6')+
  line(dark,5,'M12 13Q12 9 16 9 21 9 20 13 20 15 17 16L16 18')+
  line(shine,3.2,'M12 12Q12 8 16 8 21 8 20 12 20 14 17 15L16 17')+
  oval(ink,16,22,2.8)+oval(shine,16,21.5,2.1);

/* 部落、农耕、城邦与工业时代。大块主轮廓优先，细节在高分屏上显现。 */
const ear=group('rotate(29 16 16)',
  line(ink,4.2,'M16 9V30')+line(gold,2.7,'M16 9V30')+line(shine,1,'M15 19V30')+
  p(gold,'M16-1Q9 6 16 11 23 6 16-1Z',umber,1.5)+line(shine,1.5,'M16 2 15 6')+
  [0,5.8,11.6].map(y=>group('translate(0 '+y+')',mirror(
    p(bronze,'M7 4Q16 6 16 14 7 13 7 4Z',umber,1.4)+
    p(gold,'M8 5Q14 7 15 12 10 11 8 5Z')+line(shine,1.5,'M9 6 13 9')))).join(''));
items.food=p('#69924c','M5 29Q5 20 2 17 10 18 10 27 17 23 24 26 14 31 5 29Z',ink,1.25)+
  line('#d2e276',1.25,'M4 20 8 27 18 26')+ear;
items.fire=
  mirror(line(ink,6,'M5 22 27 28')+line(umber,4,'M5 22 27 28')+
    line('#e48635',1.7,'M5 21 25 27')+oval(tan,27,28,2.4,2,umber))+
  lift(red,'M15 1Q25 7 22 13L26 10Q33 22 20 27 2 30 4 14L8 17Q7 12 11 9L13 14Q18 9 15 1Z',wine)+
  p('#ff7826','M17 4Q24 11 19 17L25 14Q27 27 15 27 5 26 6 17L10 21 11 13 14 16Q20 11 17 4Z')+
  p('#ffd234','M17 11Q20 15 18 19L22 16Q23 28 15 27 9 26 10 20L13 22Q13 17 17 11Z')+
  p(shine,'M16 17Q21 25 16 27 10 26 16 17Z')+p(gold,'M6 5 8 9 6 11 5 8ZM25 3 26 6 24 9 23 6Z');
items.axe=
  line(ink,7,'M6 28 21 4')+line(umber,5,'M6 28 21 4')+line(tan,2.9,'M5.6 27 20 4')+
  line(shine,1,'M6 24 17 6')+
  p(red,'M4 25 8 19 12 22 9 27Z',wine)+line(gold,1.3,'M8 20 12 23M6 23 10 26')+
  lift(iron,'M10 2 21 6Q25 8 30 7 30 17 21 22L18 14 7 9Z')+
  p(steel,'M11 3 20 7Q24 10 29 9L24 16 20 16 18 13 8 8Z')+
  p(ice,'M29 8Q30 16 21 21L20 17Q25 14 26 9Z')+
  line(silver,1.35,'M11 3 21 7M29 10Q28 16 22 20')+
  p(bronze,'M14 3 20 6 16 13 10 10Z',umber)+line(light,1.4,'M14 4 11 10M18 6 15 12')+pin(15,8,1.55);
items.tent=
  mirror(line(ink,4,'M12 3 19 12')+line(tan,2.3,'M12 3 19 12'))+
  lift('#be7942','M2 25 14 6H18L30 25Q16 32 2 25Z')+
  p('#f5d094','M3 25 15 7 13 27Z')+p('#df994f','M15 7H17L24 27H12Z')+
  p(red,'M7 17 10 13 11 16 14 13 18 16 21 13 24 17 21 16 18 19 14 16 11 19Z')+
  p('#332119','M10 27 16 13 22 27Z',umber)+p('#f66d27','M14 27 16 21 18 27Z')+
  line(shine,1.4,'M3 25 14 8M11 27 16 13 21 27')+line(umber,2,'M13 7H19');
items.crown=
  lift(gold,'M2 7 10 14 16 3 22 14 30 7 26 25Q16 29 6 25Z')+
  p(bronze,'M4 11 10 18 16 8 22 18 28 11 25 24H7Z')+
  p(red,'M5 12 11 16 16 9 21 16 27 12 25 21H7Z')+
  p(wine,'M9 16 15 18 16 10 20 18 24 16 23 22H10Z')+
  p(light,'M5 17 12 19 16 6 20 19 27 17 26 22H6Z')+
  p(gold,'M6 20Q16 23 26 20V25Q16 28 6 25Z',umber,1.2)+
  line(shine,1.6,'M6 21Q15 24 26 21M4 11 6 19M12 17 16 7')+
  pin(16,4,2.6)+pin(3.5,8,2.1)+pin(28.5,8,2.1)+ruby(16,17.4,3.45)+
  mirror(oval(blue,9,22.9,1.6,1.7,light,.8)+oval(ice,8.5,22.4,.65));
items.scroll=
  lift(tan,'M4 7Q4 2 9 2H26Q31 2 30 10H25L23 25Q23 29 19 29H5Q1 29 2 22H5Z')+
  p(umber,'M24 3Q29 3 29 9H23Z')+p('#f9dfa1','M5 8Q4 3 10 3H25Q23 5 23 10L21 24 7 23Z')+
  p(shine,'M6 8Q6 4 12 4H22L20 7 9 8 10 22H7Z')+
  line('#97633a',1.5,'M9 9H20M10 13H19M10 17H15')+
  p('#d69b56','M2 22H18Q17 27 20 28H6Q2 28 2 22Z',umber)+line(shine,1.5,'M4 23H16')+
  p(wine,'M20 21 27 20 29 29 25 27 23 30Z')+
  oval(red,22,19.5,5.7,5.7,wine,1.4)+line(scarlet,1.8,'M18 20Q18 15 24 16')+pin(22,19.5,2.3);
items.sickle=
  lift(iron,'M9 20Q27 17 23 10 21 5 11 4 26-2 29 10 32 20 13 24Z')+
  p(steel,'M11 20Q26 18 24 10 23 5 14 4 25 1 28 10 29 18 14 23Z')+
  p(ice,'M11 20Q27 17 23 9L21 6Q34 17 13 22Z')+
  line(silver,1.3,'M12 20Q25 18 24 10M15 4Q21 2 25 6')+
  line(ink,7.5,'M5 27 13 20')+line(umber,5.5,'M5 27 13 20')+line(tan,2.8,'M5 26 13 19')+
  line(gold,2.6,'M3 25 7 29M9 19 14 24')+pin(13,20,2.1);
items.compass=bezel('#25484e')+
  [0,45,90,135].map(a=>group('rotate('+a+' 16 15.5)',
    p(a%90===0?light:steel,'M16 5 17.5 14 16 26 14.5 14Z'))).join('')+
  group('rotate(30 16 15.5)',
    p(ice,'M16 3 20 16 16 28 12 16Z',ink,1.45)+
    p(red,'M16 3 20 16H12Z')+p(scarlet,'M16 3V16H12Z')+
    p(steel,'M16 28V16H20Z')+line(silver,1,'M13 17 16 25'))+pin(16,15.5,2.5);
items.anvil=
  lift(iron,'M1 9 12 10V8H30V14L22 17Q17 22 27 24V28H6V24Q14 22 10 17 3 16 1 9Z')+
  p(steel,'M2 10H12V15Q5 14 2 10ZM13 9H29V13H13ZM11 18H19L17 22 12 23ZM7 25H26V27H7Z')+
  p(ice,'M3 10 11 11V13ZM13 9H29L25 11H13ZM8 25H22L17 27H8Z')+
  line(silver,1.45,'M2 10 11 11M13 9H29M10 25H17')+
  p(gold,'M8 2 15 7 10 6ZM18 1 20 1 17 6 16 4ZM23 3 27 3 19 7Z')+spark(16,8,2.7);

/* 一次构建、按键取用。轮询更新面板时字符串保持一致，同屏绘制任意份也不串色。 */
for (const key of Object.keys(items)) {
  items[key]='<svg xmlns="http://www.w3.org/2000/svg" class="muIcon" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true" focusable="false" fill="none" stroke-linejoin="round" stroke-linecap="round">'+items[key]+'</svg>';
}
window.MuInsignia=Object.freeze({icon:key=>items[key]||''});
})();
