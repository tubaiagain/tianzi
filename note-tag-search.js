// Lightweight zero-dependency note tag search, full pinyin & initials,
// subsequence fuzzy matching, A-Z sorting, relative recency, and content recommendations.

const PINYIN_SYLLABLES = {
  a: "阿啊呵腌", ai: "哀埃挨哎矮爱碍艾", an: "安氨鞍俺岸按案暗胺", ang: "昂", ao: "熬凹袄傲奥澳",
  ba: "八巴扒吧芭疤捌拔把靶坝爸罢霸", bai: "白百柏摆败拜", ban: "班般颁斑搬板版办半伴扮瓣", bang: "邦帮绑榜棒傍", bao: "包胞褒宝饱保堡报抱豹暴爆",
  bei: "杯卑悲碑北贝备背倍被辈", ben: "奔本笨", beng: "崩绷蹦", bi: "逼鼻比彼笔币必毕闭庇壁避臂", bian: "边编鞭贬扁便变遍辨辩", biao: "标表", bie: "别", bin: "宾滨", bing: "冰兵柄饼并病", bo: "拨波玻剥播脖伯驳泊勃博搏", bu: "补捕布步部簿不",
  ca: "擦", cai: "猜才材财裁采彩踩菜", can: "参餐残蚕惨灿", cang: "仓苍舱藏", cao: "操糙曹槽草", ce: "册侧测策", ceng: "层蹭",
  cha: "插叉茶查察差", chai: "拆柴", chan: "产阐铲禅", chang: "昌长肠尝常厂场畅倡唱", chao: "抄超朝潮吵炒", che: "车扯彻撤", chen: "尘臣沉陈晨衬", cheng: "称撑成呈承诚城乘惩程澄橙",
  chi: "吃痴池驰迟持匙尺齿斥赤翅", chong: "充冲虫崇", chou: "抽仇绸愁筹酬丑臭", chu: "出初除厨础储楚处触", chuan: "川穿传船喘串", chuang: "窗床闯创", chui: "吹炊垂锤", chun: "春纯唇醇",
  ci: "词慈磁辞此次刺", cong: "从匆葱聪丛", cou: "凑", cu: "粗促醋簇", cui: "催摧脆翠", cun: "村存寸", cuo: "搓撮错措",
  da: "搭达答打大", dai: "呆待代带贷袋戴", dan: "丹单担耽胆旦但诞弹淡蛋", dang: "当挡党荡", dao: "刀导岛倒蹈到悼盗道稻",
  de: "得德的", deng: "灯登等邓", di: "低滴迪敌笛底抵地弟帝递第", dian: "颠典点电店垫淀殿", diao: "雕吊调掉", die: "爹跌叠蝶", ding: "丁盯钉顶鼎定订",
  diu: "丢", dong: "东冬懂动冻栋洞", dou: "都兜斗抖陡豆逗", du: "督毒独读堵赌杜肚度渡", duan: "端短段断锻", dui: "堆队对兑", dun: "敦蹲盾顿钝", duo: "多夺朵躲剁堕",
  e: "鹅俄额讹恶饿遏扼鳄", en: "恩", er: "而儿耳尔饵二贰",
  fa: "发乏伐罚阀法", fan: "帆番翻凡烦繁反返犯泛饭范贩", fang: "方芳防妨房仿访纺放", fei: "飞非啡菲肥匪废沸肺费", fen: "分芬纷坟粉份奋愤粪",
  feng: "丰风枫封疯峰锋蜂逢缝讽凤奉", fo: "佛", fou: "否", fu: "夫肤敷扶拂服俘浮符福抚府辅腐父付妇负附赴复副富赋腹覆",
  ga: "嘎", gai: "该改盖概", gan: "干甘杆肝柑竿赶敢感", gang: "刚岗纲缸钢港杠", gao: "高膏糕搞稿告", ge: "哥歌割鸽搁革格隔葛个各", gei: "给", gen: "根跟", geng: "更耕梗",
  gong: "工弓公功攻供宫恭躬共贡", gou: "勾沟钩狗构购够", gu: "估姑孤菇古谷股骨鼓固故顾雇", gua: "瓜刮寡挂", guai: "乖拐怪", guan: "关观官冠馆管贯惯灌", guang: "光广逛",
  gui: "归龟规闺硅轨鬼柜贵桂", gun: "滚棍", guo: "锅国果裹过",
  ha: "哈", hai: "孩海害还", han: "含函涵寒罕喊汉汗旱焊撼", hang: "航行", hao: "豪毫郝好号浩耗", he: "喝合何和河荷核盒贺赫", hei: "黑", hen: "痕很狠恨", heng: "哼恒横衡",
  hong: "轰哄烘红宏洪鸿虹", hou: "候厚后", hu: "呼忽糊胡壶湖狐弧虎护互户", hua: "花华哗滑化划画话", huai: "怀淮坏", huan: "欢还环缓换唤焕患幻", huang: "荒慌皇黄晃谎",
  hui: "灰恢挥辉回毁悔汇会绘惠慧", hun: "婚浑魂混", huo: "活火伙或货获祸惑",
  ji: "几讥击饥机肌鸡奇积基绩激及吉级即极急疾集籍挤己纪忌技际剂季既济继寄寂", jia: "加夹佳家嘉颊甲贾假价架驾嫁", jian: "尖奸间煎兼肩艰监坚检减剪捡简碱见件建健剑荐践鉴键箭",
  jiang: "江姜将浆僵疆讲奖桨酱降", jiao: "交郊娇浇骄胶焦椒嚼角狡绞饺脚搅缴叫轿较教", jie: "阶皆接揭街节劫杰洁结捷截竭姐解介戒届界借",
  jin: "今斤金津筋仅紧锦谨尽劲近进晋浸禁", jing: "京经茎惊晶睛精井颈景警净径竞竟境敬静镜", jiu: "纠究久九酒旧救就舅",
  ju: "居拘狙驹菊局橘举矩句巨拒具俱剧据距聚", juan: "卷倦圈券", jue: "决诀绝掘觉爵", jun: "军君均菌俊峻郡竣",
  ka: "咖喀卡", kai: "开揩凯慨", kan: "刊勘堪砍看", kang: "康慷糠扛抗炕", kao: "考烤靠", ke: "科颗棵壳咳可渴克刻客课", ken: "肯垦恳啃", keng: "坑",
  kong: "空孔恐控", kou: "抠口扣", ku: "枯哭苦库裤", kua: "夸垮挎跨", kuai: "块快", kuan: "宽款", kuang: "筐狂况矿框", kui: "亏盔窥葵魁傀愧溃", kun: "坤昆捆困", kuo: "扩括阔",
  la: "拉啦垃辣", lai: "来莱赖", lan: "兰拦栏蓝篮览懒烂滥", lang: "郎狼廊朗浪", lao: "捞劳牢老姥涝", le: "乐了", lei: "勒雷累蕾垒类泪", leng: "棱冷",
  li: "厘梨狸离璃黎礼李里理鲤力历厉立丽利励例隶粒", lian: "连帘怜莲联廉脸练炼恋链", liang: "良凉梁粮两亮谅辆量", liao: "聊辽疗僚料", lie: "列劣烈猎裂",
  lin: "邻林临淋琳磷凛吝赁", ling: "拎灵凌铃陵零龄领岭令另", liu: "溜刘流留榴硫柳六", long: "龙笼聋隆垄拢", lou: "楼漏露",
  lu: "卢芦炉颅鲁卤陆录鹿禄路露", lv: "驴旅屡履律虑率绿氯", luan: "孪峦卵乱", lue: "掠略", lun: "轮伦仑沦论", luo: "罗萝逻螺裸洛络落",
  ma: "妈麻马玛码蚂骂吗嘛", mai: "埋买迈麦卖脉", man: "蛮瞒满曼漫慢", mang: "忙芒盲茫", mao: "猫毛矛茅茂冒贸帽貌", me: "么",
  mei: "没枚眉梅媒煤每美妹魅", men: "门闷们", meng: "萌盟猛蒙梦", mi: "迷谜弥米眯密秘蜜", mian: "眠绵棉免勉面", miao: "苗描瞄秒妙庙", mie: "灭",
  min: "民敏", ming: "名明鸣铭命", mo: "摸模膜磨魔抹末沫陌莫漠墨默", mou: "某", mu: "母亩牡木目牧募墓幕睦暮",
  na: "拿哪那纳娜钠", nai: "乃奶耐", nan: "男南难", nang: "囊", nao: "挠脑恼闹", ne: "呢", nei: "内", nen: "嫩", neng: "能",
  ni: "尼泥妮拟你逆匿溺", nian: "年粘念", niang: "娘酿", niao: "鸟尿", nie: "捏", nin: "您", ning: "宁凝", niu: "牛扭纽", nong: "农浓弄", nu: "奴努怒", nv: "女", nuan: "暖", nuo: "挪诺",
  o: "哦噢", ou: "欧殴鸥偶呕藕",
  pa: "趴爬怕帕", pai: "拍排牌派", pan: "攀盘判叛盼畔", pang: "庞旁胖", pao: "抛泡跑炮", pei: "陪培赔佩配", pen: "喷盆", peng: "朋棚蓬膨捧碰",
  pi: "批披劈皮疲脾匹痞屁辟譬", pian: "偏篇片骗", piao: "飘漂瓢票", pie: "撇", pin: "拼贫频品聘", ping: "乒平评凭坪苹屏瓶",
  po: "坡泼颇婆迫破魄", pou: "剖", pu: "扑铺葡蒲朴谱瀑曝",
  qi: "七妻栖戚期欺漆齐其奇祈企启起气弃汽泣契砌器", qia: "恰洽", qian: "千迁牵铅谦签前钱潜浅遣欠歉", qiang: "枪腔强墙抢", qiao: "悄敲乔侨桥瞧巧撬翘",
  qie: "切茄且怯窃", qin: "亲侵钦芹琴禽勤", qing: "青轻倾清晴情顷请庆", qiong: "穷琼", qiu: "丘秋求球", qu: "区曲驱屈躯趋渠取娶去趣", quan: "圈权全泉拳犬劝券", que: "缺却确雀鹊", qun: "群裙",
  ran: "然燃染", rang: "壤让", rao: "饶扰绕", re: "惹热", ren: "人仁忍认任刃韧", reng: "仍", ri: "日", rong: "荣绒容溶融", rou: "柔揉肉",
  ru: "如儒乳辱入", ruan: "软", rui: "锐瑞", run: "润", ruo: "若弱",
  sa: "撒洒萨", sai: "塞赛", san: "三伞散", sang: "桑嗓丧", sao: "骚扫嫂", se: "色涩", sen: "森", seng: "僧",
  sha: "杀沙纱砂傻啥", shai: "筛晒", shan: "山删衫杉闪陕扇善膳擅", shang: "伤商赏上尚", shao: "梢烧稍勺少哨", she: "舌蛇舍设社射涉摄",
  shen: "申伸身深神审婶肾慎渗", sheng: "升生声牲胜绳省圣盛剩", shi: "尸失师诗施狮湿十石时识实拾食蚀史使始驶士氏世市示式事侍势视试饰室逝释适是",
  shou: "收手守首寿受兽售授瘦", shu: "书抒叔枢殊梳舒蔬输熟暑署薯鼠属术述树束竖数", shua: "刷耍", shuai: "衰摔甩帅", shuan: "栓", shuang: "双霜爽",
  shui: "谁水税睡", shun: "顺瞬", shuo: "说硕烁", si: "丝司私思撕死四寺似饲肆", song: "松耸宋送诵颂", sou: "搜艘", su: "苏酥俗素速宿塑溯",
  suan: "酸蒜算", sui: "虽随遂碎岁穗", sun: "孙损笋", suo: "缩所索锁",
  ta: "他她它塌塔踏", tai: "胎台抬太态泰", tan: "贪摊滩坛谈痰坦毯叹炭探", tang: "汤唐堂塘躺烫趟", tao: "涛掏逃桃陶讨套", te: "特", teng: "疼腾藤",
  ti: "梯踢提题蹄体替", tian: "天添田甜填", tiao: "挑条调跳", tie: "贴铁", ting: "厅听停亭庭挺艇", tong: "通同桐铜童统桶筒痛",
  tou: "偷头投透", tu: "突图徒屠土吐兔途", tuan: "团", tui: "推腿退褪", tun: "吞屯臀", tuo: "托拖脱驼妥拓唾",
  wa: "挖洼娃瓦袜", wai: "歪外", wan: "弯湾丸完玩顽晚碗挽万腕", wang: "汪亡王网往忘旺望", wei: "危威微薇为围违唯维伟伪尾纬委萎卫未位味畏胃喂慰魏",
  wen: "温文纹闻稳问", weng: "翁嗡", wo: "窝我卧握沃", wu: "污乌呜屋无吴吾五午伍武舞务物误悟雾",
  xi: "夕西吸希昔析溪稀息悉惜熄膝习席袭媳洗喜戏系细隙", xia: "虾瞎峡狭霞下夏吓", xian: "仙先纤掀鲜闲弦贤咸衔嫌显险县现线限宪陷献",
  xiang: "乡相香箱湘详祥翔享响想向巷项象像", xiao: "削消宵萧销小晓孝效校笑啸", xie: "些歇协邪胁斜谐携鞋写泄泻卸屑械谢",
  xin: "欣辛新薪心芯信", xing: "兴星腥刑行形型醒姓性幸", xiong: "凶兄胸雄熊", xiu: "休修羞朽秀袖绣宿嗅", xu: "须虚需徐许叙序恤绪续絮",
  xuan: "轩宣悬旋选炫", xue: "靴薛学雪血", xun: "寻巡询循训讯迅汛逊",
  ya: "丫压押鸦鸭牙芽崖哑雅亚讶", yan: "咽烟淹延严言岩沿炎研盐颜掩眼演厌宴艳验焰雁燕", yang: "央秧扬羊阳杨洋仰养氧痒样",
  yao: "邀腰妖摇遥瑶咬药要耀", ye: "耶爷也冶野业叶页夜液", yi: "一伊衣医依仪宜姨移遗疑乙已以蚁倚椅义亿忆艺议亦异役抑译易疫益谊逸意溢毅翼",
  yin: "因阴音姻银引饮隐印", ying: "英樱鹰迎盈营萤赢影映硬", yo: "哟", yong: "拥庸永泳咏勇涌用", you: "优忧幽悠尤由邮犹油游友有又右幼诱",
  yu: "于予余鱼娱渔愉愚与宇羽雨语玉育郁浴域欲遇喻御寓裕预愈誉", yuan: "冤元员园原圆援缘源远怨院愿", yue: "约月岳悦阅跃越", yun: "云匀允陨运晕韵蕴",
  za: "杂砸", zai: "灾栽宰载再在", zan: "咱暂赞", zang: "脏葬", zao: "遭糟早枣澡灶造噪燥躁", ze: "责则择泽", zei: "贼", zen: "怎", zeng: "增曾赠",
  zha: "扎渣眨炸榨", zhai: "摘宅窄债寨", zhan: "沾粘瞻展占战站栈", zhang: "张章彰掌丈仗帐胀账障", zhao: "招朝着找沼召兆赵照罩",
  zhe: "遮折哲者这浙", zhen: "珍真针侦诊枕阵振镇震", zheng: "争征挣睁蒸整正证政郑症",
  zhi: "之支汁芝知织肢脂指执直值职植殖止只旨址纸趾至志制质治致秩智滞置", zhong: "中忠终钟衷肿种仲众重", zhou: "舟周洲粥轴肘帚皱骤",
  zhu: "朱株珠诸猪竹逐烛煮嘱主柱助住注驻祝著筑铸", zhua: "抓爪", zhuan: "专砖转赚", zhuang: "庄装妆壮状撞", zhui: "追", zhun: "准",
  zhuo: "捉桌拙卓琢着", zi: "滋资姿咨紫子仔籽字自", zong: "宗综棕踪总纵", zou: "走奏", zu: "租足族阻组祖", zuan: "钻", zui: "嘴最罪醉", zun: "尊遵", zuo: "昨左作坐座做"
};

const CHAR_TO_PINYIN = new Map();
for (const [py, chars] of Object.entries(PINYIN_SYLLABLES)) {
  for (const ch of chars) {
    if (!CHAR_TO_PINYIN.has(ch)) {
      CHAR_TO_PINYIN.set(ch, py);
    }
  }
}

const PY_INITIAL_BOUNDS = [
  ["a", "阿"], ["b", "八"], ["c", "嚓"], ["d", "哒"], ["e", "妸"], ["f", "发"],
  ["g", "旮"], ["h", "哈"], ["j", "讥"], ["k", "咔"], ["l", "垃"], ["m", "妈"],
  ["n", "拿"], ["o", "噢"], ["p", "啪"], ["q", "期"], ["r", "然"], ["s", "撒"],
  ["t", "塌"], ["w", "挖"], ["x", "昔"], ["y", "压"], ["z", "匝"]
];

let zhPinyinCollator;
try {
  zhPinyinCollator = new Intl.Collator("zh-Hans-CN-u-co-pinyin", { sensitivity: "base" });
} catch {
  zhPinyinCollator = new Intl.Collator("zh-CN", { sensitivity: "base" });
}

export function normalizeTagQuery(raw = "") {
  return String(raw || "").replace(/^[\s#＃]+/, "").trim();
}

export function sortNoteTagsAZ(tags = []) {
  return [...tags].sort((a, b) => zhPinyinCollator.compare(String(a || ""), String(b || "")));
}

function getCharInitial(ch) {
  if (!ch) return "";
  if (/[a-zA-Z0-9]/.test(ch)) return ch.toLowerCase();
  const known = CHAR_TO_PINYIN.get(ch);
  if (known) return known[0];
  if (!/[\u4e00-\u9fff]/.test(ch)) return "";
  for (let i = PY_INITIAL_BOUNDS.length - 1; i >= 0; i -= 1) {
    if (zhPinyinCollator.compare(ch, PY_INITIAL_BOUNDS[i][1]) >= 0) {
      return PY_INITIAL_BOUNDS[i][0];
    }
  }
  return "z";
}

function getCharPinyin(ch) {
  if (!ch) return "";
  if (/[a-zA-Z0-9]/.test(ch)) return ch.toLowerCase();
  return CHAR_TO_PINYIN.get(ch) || getCharInitial(ch);
}

export function matchNoteTag(tagName, rawQuery) {
  const tag = String(tagName || "");
  const q = normalizeTagQuery(rawQuery).toLowerCase();
  if (!q) return { matched: true, exact: false, score: 0, indices: [] };

  const lowerTag = tag.toLowerCase();
  const chars = [...tag];
  const lowerChars = [...lowerTag];
  const qChars = [...q];

  // 1. Exact match (case-insensitive)
  if (lowerTag === q) {
    return { matched: true, exact: true, score: 1000, indices: chars.map((_, i) => i) };
  }

  // 2. Direct substring match
  const subIdx = lowerTag.indexOf(q);
  if (subIdx !== -1) {
    let cpOffset = 0;
    let u16 = 0;
    while (u16 < subIdx && cpOffset < lowerChars.length) {
      u16 += lowerChars[cpOffset].length;
      cpOffset += 1;
    }
    const indices = [];
    for (let i = 0; i < qChars.length && cpOffset + i < chars.length; i += 1) {
      indices.push(cpOffset + i);
    }
    return {
      matched: true,
      exact: false,
      score: 820 - cpOffset * 12 - chars.length,
      indices
    };
  }

  // 3. Subsequence fuzzy match (e.g., "暗灯" -> "暗室逢灯")
  {
    const indices = [];
    let qi = 0;
    for (let i = 0; i < lowerChars.length && qi < qChars.length; i += 1) {
      if (lowerChars[i] === qChars[qi]) {
        indices.push(i);
        qi += 1;
      }
    }
    if (qi === qChars.length) {
      const span = indices[indices.length - 1] - indices[0];
      return {
        matched: true,
        exact: false,
        score: 640 - span * 8 - indices[0] * 4,
        indices
      };
    }
  }

  // 4. Pinyin initials & full pinyin matching (for ASCII queries)
  if (/^[a-z0-9]+$/.test(q)) {
    const initials = chars.map(getCharInitial);
    const initStr = initials.join("");

    // 4a. Contiguous initials match (e.g., "as" -> "暗室逢灯")
    const initPos = initStr.indexOf(q);
    if (initPos !== -1) {
      const indices = [];
      let matchedLen = 0;
      for (let i = 0; i < initials.length; i += 1) {
        if (!initials[i]) continue;
        if (matchedLen >= initPos && matchedLen < initPos + q.length) {
          indices.push(i);
        }
        matchedLen += initials[i].length;
      }
      return {
        matched: true,
        exact: false,
        score: 560 - initPos * 10 - chars.length,
        indices
      };
    }

    // 4b. Full pinyin syllable substring / prefix match (e.g., "anshi" -> "暗室逢灯")
    const pys = chars.map(getCharPinyin);
    let combined = "";
    const charMap = [];
    pys.forEach((py, idx) => {
      for (let k = 0; k < py.length; k += 1) {
        combined += py[k];
        charMap.push(idx);
      }
    });
    const fullPos = combined.indexOf(q);
    if (fullPos !== -1) {
      const set = new Set();
      for (let k = fullPos; k < fullPos + q.length; k += 1) {
        set.add(charMap[k]);
      }
      const startsAtBoundary = fullPos === 0 || charMap[fullPos] !== charMap[fullPos - 1];
      return {
        matched: true,
        exact: false,
        score: (startsAtBoundary ? 540 : 460) - fullPos * 4,
        indices: [...set]
      };
    }

    // 4c. Initials subsequence match (e.g., "ad" -> "暗室逢灯")
    const subInitIndices = [];
    let qi = 0;
    for (let i = 0; i < initials.length && qi < q.length; i += 1) {
      if (initials[i] && initials[i] === q[qi]) {
        subInitIndices.push(i);
        qi += 1;
      }
    }
    if (qi === q.length) {
      const span = subInitIndices[subInitIndices.length - 1] - subInitIndices[0];
      return {
        matched: true,
        exact: false,
        score: 430 - span * 8 - subInitIndices[0] * 4,
        indices: subInitIndices
      };
    }
  }

  return { matched: false, exact: false, score: -1, indices: [] };
}

export function searchNoteTags(allTags = [], rawQuery = "", statsMap = null) {
  const query = normalizeTagQuery(rawQuery);
  const matches = [];
  let exactMatch = null;
  allTags.forEach((tag) => {
    const res = matchNoteTag(tag, query);
    if (res.matched) {
      const stat = statsMap?.get(tag) || { count: 0, latestAt: 0 };
      const item = { tag, count: stat.count || 0, latestAt: stat.latestAt || 0, ...res };
      matches.push(item);
      if (res.exact) exactMatch = item;
    }
  });
  matches.sort((a, b) => (b.score - a.score) || (b.count - a.count) || (b.latestAt - a.latestAt));
  return { query, matches, exactMatch };
}

export function highlightMatchedTagHtml(tagName, indices = [], escFn = (s) => s) {
  const chars = [...String(tagName || "")];
  if (!indices || !indices.length) return escFn(tagName || "");
  const set = new Set(indices);
  return chars
    .map((ch, idx) => (set.has(idx) ? `<mark class="note-tag-match-hl">${escFn(ch)}</mark>` : escFn(ch)))
    .join("");
}

export function getContentTagRecommendations(notePlainText = "", allTags = [], selectedSet = new Set(), systemTags = [], statsMap = null) {
  const clean = String(notePlainText || "").trim().toLowerCase();
  if (!clean) return [];
  const systemSet = new Set(systemTags || []);
  const scored = [];

  allTags.forEach((tag) => {
    if (!tag || systemSet.has(tag) || selectedSet.has(tag)) return;
    const lower = tag.toLowerCase();
    const count = statsMap?.get(tag)?.count || 0;
    if (lower.length >= 2 && clean.includes(lower)) {
      scored.push({ tag, score: 120 + lower.length * 4 + (count <= 5 ? 8 : 0) });
      return;
    }
    const chars = [...lower];
    if (chars.length >= 3 && /[\u4e00-\u9fff]/.test(lower)) {
      for (let i = 0; i <= chars.length - 2; i += 1) {
        const seg = chars[i] + chars[i + 1];
        if (/^[\u4e00-\u9fff]{2}$/.test(seg) && clean.includes(seg)) {
          scored.push({ tag, score: 65 + (count <= 5 ? 10 : 0) });
          return;
        }
      }
    }
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((item) => item.tag);
}

export function formatRelativeTagTime(latestAtMs = 0, nowMs = Date.now()) {
  if (!latestAtMs || !Number.isFinite(latestAtMs) || latestAtMs <= 0) return "";
  const diffMs = Math.max(0, nowMs - latestAtMs);
  const minute = 60 * 1000;
  const day = 24 * 60 * minute;
  if (diffMs < 10 * minute) return "刚刚";
  const nowDate = new Date(nowMs);
  const targetDate = new Date(latestAtMs);
  const startOfToday = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
  const startOfTarget = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate()).getTime();
  const calDays = Math.round((startOfToday - startOfTarget) / day);

  if (calDays <= 0) return "今天";
  if (calDays === 1) return "昨天";
  if (calDays < 7) return `${calDays}天前`;
  if (calDays < 30) return `${Math.max(1, Math.floor(calDays / 7))}周前`;
  const months = Math.floor(calDays / 30);
  if (months < 6) return `${months}个月前`;
  if (months < 12) return months === 6 ? "半年前" : `${months}个月前`;
  const years = Math.floor(calDays / 365);
  return `${Math.max(1, years)}年前`;
}
