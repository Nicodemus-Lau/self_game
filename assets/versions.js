/* 经典大厅与本机登录器共用同一份游戏入口。路径相对擂台服务根地址，不能拼入登录凭证。 */
window.gameVersions = [
  {
    id:'home', title:'经典擂台', detail:'局域网 · 3v3 / 30 人乱斗', path:'home',
    image:'/assets/arena.jpg', mode:'局域网联机',
    guide:'学生进入大厅组队决斗，或选择小组参加大乱斗。教师台可设定乱斗时长，结束时按小组积分排名。'
  },
  {
    id:'realm', title:'雾境战旗', detail:'本地 1v1 · 人机对战', path:'realm/', latest:true,
    image:'/assets/realm-preview.jpg', mode:'本地 1v1 人机',
    guide:'选择英雄带队游击，扎营训练，争夺强化石和招募券。先收集 8 箱补给或全歼对手即获胜。每台设备独立开局。'
  },
  {
    id:'atlas', title:'战术地图', detail:'3v3 / 5v1 · 布阵预览', path:'realm/atlas.html',
    image:'/assets/realm-atlas.jpg', mode:'地图预览',
    guide:'切换 1v1、3v3 或 5v1 布阵，点两处测行军时间。可用相同种子进入 1v1 人机对战，多人阵型仅供预览。'
  }
];
