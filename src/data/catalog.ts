import type { AppDomain, AuxiliaryProduct, BrandConfig, GbStandardId, MaterialOption, RoomConfig, SpeakerModel } from '../types/acoustic';

export const DEFAULT_SPEAKER_CATALOG: SpeakerModel[] = [
  {
    id: 'aura-c6',
    sku: 'AU-C6T',
    name: 'AURA C6 吸顶音箱',
    type: 'ceiling',
    sensitivity: 91,
    maxSPL: 112,
    nominalPower: 18,
    rmsWatts: 60,
    impedance: '8Ω / 100V',
    covH: 110,
    covV: 110,
    listPrice: 1280,
    costPrice: 620,
    desc: '6.5寸同轴吸顶 · 均匀覆盖 · 会议/商业首选'
  },
  {
    id: 'aura-p12',
    sku: 'AU-P12',
    name: 'AURA P12 主扩全频',
    type: 'point',
    sensitivity: 98,
    maxSPL: 129,
    nominalPower: 25,
    rmsWatts: 400,
    impedance: '8Ω',
    covH: 90,
    covV: 60,
    listPrice: 6800,
    costPrice: 3200,
    desc: '12寸两分频主扩 · 高声压 · 报告厅/礼堂核心'
  },
  {
    id: 'aura-l8',
    sku: 'AU-L8C',
    name: 'AURA L8 线阵音柱',
    type: 'column',
    sensitivity: 95,
    maxSPL: 124,
    nominalPower: 22,
    rmsWatts: 240,
    impedance: '8Ω',
    covH: 120,
    covV: 25,
    listPrice: 5400,
    costPrice: 2550,
    desc: '垂直窄波束控向 · 强抑混响 · 高清晰度语音'
  },
  {
    id: 'aura-f8',
    sku: 'AU-F8',
    name: 'AURA F8 补声音箱',
    type: 'point',
    sensitivity: 94,
    maxSPL: 120,
    nominalPower: 20,
    rmsWatts: 180,
    impedance: '8Ω',
    covH: 100,
    covV: 80,
    listPrice: 3200,
    costPrice: 1480,
    desc: '8寸紧凑多用途 · 后场延时补声与侧场覆盖'
  }
];

export const DEFAULT_AUX_CATALOG: AuxiliaryProduct[] = [
  {
    id: 'amp-p4',
    sku: 'AU-PA4600',
    category: 'amp',
    name: '四通道数字开关功放',
    spec: '4×600W @ 8Ω · 高阻尼系数 · 软启动保护',
    channels: 4,
    wattsPerChannel: 600,
    unit: '台',
    listPrice: 8600,
    costPrice: 4100
  },
  {
    id: 'amp-c4',
    sku: 'AU-DA4200',
    category: 'amp',
    name: '四通道定压/定阻工程功放',
    spec: '4×240W @ 8Ω/100V · 适配吸顶/补声分区',
    channels: 4,
    wattsPerChannel: 240,
    unit: '台',
    listPrice: 4800,
    costPrice: 2200
  },
  {
    id: 'dsp-808',
    sku: 'AU-DSP808',
    category: 'dsp',
    name: '8进8出智能声学处理器 (DSP)',
    spec: '内置 AFC 啸叫抑制 / AEC 回声消除 / 自动混音',
    unit: '台',
    listPrice: 6500,
    costPrice: 2900
  },
  {
    id: 'dsp-1616',
    sku: 'AU-DSP1616',
    category: 'dsp',
    name: '16进16出旗舰音频矩阵 (Dante)',
    spec: '双网口 Dante / 延时分区校准 / iPad 场景切换',
    unit: '台',
    listPrice: 12800,
    costPrice: 5800
  },
  {
    id: 'mic-2ch',
    sku: 'AU-WM200',
    category: 'mic',
    name: '一拖二真分集无线会议话筒',
    spec: 'UHF 自动扫频 · 100米抗干扰 · 含手持/领夹',
    unit: '套',
    listPrice: 3600,
    costPrice: 1550
  },
  {
    id: 'rack-18u',
    sku: 'AU-RK18',
    category: 'rack',
    name: '工程级机柜与 8 路时序电源套装',
    spec: '18U 加厚冷轧钢机柜 + 8路带滤波电源时序器',
    unit: '套',
    listPrice: 2980,
    costPrice: 1380
  },
  {
    id: 'cable-pack',
    sku: 'AU-CB01',
    category: 'cable',
    name: '无氧铜音箱线缆、接插件与吊装支架辅材包',
    spec: '2×2.5mm² 阻燃音频线 + 欧姆插头 + 万向安全吊架',
    unit: '批',
    listPrice: 420,
    costPrice: 180
  }
];

export const PERSONAL_SCENE_IDS = new Set([
  'living',
  'home_cinema',
  'study',
  'small_office',
  'open_office'
]);

export function isPersonalRoom(room: Pick<RoomConfig, 'domain' | 'sceneType'>): boolean {
  if (room.domain === 'personal') return true;
  if (room.domain === 'commercial') return false;
  return Boolean(room.sceneType && PERSONAL_SCENE_IDS.has(room.sceneType));
}

export const PERSONAL_SPEAKER_CATALOG: SpeakerModel[] = [
  {
    id: 'home-s4',
    sku: 'AU-S4C',
    name: 'AURA S4 隐形吸顶音箱',
    type: 'ceiling',
    sensitivity: 89,
    maxSPL: 105,
    nominalPower: 16,
    rmsWatts: 40,
    impedance: '8Ω',
    covH: 120,
    covV: 120,
    listPrice: 680,
    costPrice: 340,
    desc: '超薄无边框吸顶 · 隐形融入吊顶 · 客厅背景/开放办公首选'
  },
  {
    id: 'home-m5',
    sku: 'AU-M5',
    name: 'AURA M5 书架/壁挂监听',
    type: 'point',
    sensitivity: 88,
    maxSPL: 106,
    nominalPower: 18,
    rmsWatts: 65,
    impedance: '8Ω',
    covH: 100,
    covV: 80,
    listPrice: 1180,
    costPrice: 590,
    desc: '5.25寸高保真书架/壁挂 · 人声自然细腻 · 书房/小会议室'
  },
  {
    id: 'home-bar',
    sku: 'AU-B60',
    name: 'AURA B60 纤细壁挂音柱',
    type: 'column',
    sensitivity: 91,
    maxSPL: 111,
    nominalPower: 20,
    rmsWatts: 100,
    impedance: '8Ω',
    covH: 120,
    covV: 30,
    listPrice: 2280,
    costPrice: 1120,
    desc: '极简超薄壁挂条形音柱 · 抑制玻璃墙回声 · 电视墙/视频会议利器'
  },
  {
    id: 'home-t8',
    sku: 'AU-T8',
    name: 'AURA T8 影院级主扩音箱',
    type: 'point',
    sensitivity: 92,
    maxSPL: 115,
    nominalPower: 22,
    rmsWatts: 150,
    impedance: '8Ω',
    covH: 90,
    covV: 65,
    listPrice: 2980,
    costPrice: 1460,
    desc: '8寸影院/客厅主箱 · 动态饱满 · 独立影音室与大客厅沉浸声场'
  }
];

export const PERSONAL_AUX_CATALOG: AuxiliaryProduct[] = [
  {
    id: 'home-amp-2ch',
    sku: 'AU-H2100',
    category: 'amp',
    name: '紧凑型流媒体合并功放',
    spec: '2×100W @ 8Ω · 支持 HDMI eARC / AirPlay 2 / 蓝牙 5.3',
    channels: 2,
    wattsPerChannel: 100,
    unit: '台',
    listPrice: 2180,
    costPrice: 1080
  },
  {
    id: 'home-avr-5ch',
    sku: 'AU-AVR51',
    category: 'amp',
    name: '5.1 多声道智能影院功放',
    spec: '5×110W @ 8Ω · 杜比解码 / 自动房间声场校准 / 多分区输出',
    channels: 5,
    wattsPerChannel: 110,
    unit: '台',
    listPrice: 3980,
    costPrice: 1950
  },
  {
    id: 'home-sub-10',
    sku: 'AU-SUB10',
    category: 'dsp',
    name: '10寸有源低频超低音炮',
    spec: '200W RMS · 28Hz–180Hz · 补齐观影/音乐低频下潜与氛围',
    unit: '只',
    listPrice: 2480,
    costPrice: 1220
  },
  {
    id: 'office-mic-usb',
    sku: 'AU-CONF1',
    category: 'mic',
    name: '全向智能视频会议拾音麦',
    spec: '360° 5米拾音 · 内置 AI 降噪与 AEC 回声消除 · USB/蓝牙即插即用',
    unit: '套',
    listPrice: 1280,
    costPrice: 620
  },
  {
    id: 'home-cable-pack',
    sku: 'AU-HCB01',
    category: 'cable',
    name: '高纯无氧铜音频线与极简支架辅材',
    spec: '超柔编织音频线 + 隐藏壁挂/桌面减震支架',
    unit: '套',
    listPrice: 180,
    costPrice: 80
  }
];

export const MATERIAL_CATALOG: Record<'ceiling' | 'wall' | 'floor', MaterialOption[]> = {
  ceiling: [
    { id: 'mineral', name: '矿棉吸声板吊顶 (综合 α 0.45)', alpha: { 250: 0.32, 1000: 0.45, 4000: 0.50 } },
    { id: 'wood_perf', name: '穿孔木吸音吊顶 (综合 α 0.40)', alpha: { 250: 0.36, 1000: 0.42, 4000: 0.38 } },
    { id: 'gypsum', name: '普通石膏板吊顶 (综合 α 0.08)', alpha: { 250: 0.10, 1000: 0.08, 4000: 0.06 } }
  ],
  wall: [
    { id: 'wood_perf', name: '穿孔木吸音墙面 (综合 α 0.32)', alpha: { 250: 0.28, 1000: 0.32, 4000: 0.30 } },
    { id: 'fabric', name: '布艺软包吸声墙 (综合 α 0.48)', alpha: { 250: 0.34, 1000: 0.48, 4000: 0.54 } },
    { id: 'gypsum', name: '乳胶漆石膏板墙 (综合 α 0.08)', alpha: { 250: 0.10, 1000: 0.07, 4000: 0.06 } },
    { id: 'glass', name: '大面积玻璃幕墙 (综合 α 0.06)', alpha: { 250: 0.14, 1000: 0.06, 4000: 0.04 } }
  ],
  floor: [
    { id: 'carpet', name: '短毛声学地毯 (综合 α 0.22)', alpha: { 250: 0.12, 1000: 0.22, 4000: 0.32 } },
    { id: 'wood', name: '实木地板 (综合 α 0.09)', alpha: { 250: 0.10, 1000: 0.08, 4000: 0.07 } },
    { id: 'marble', name: '大理石/抛光瓷砖 (综合 α 0.03)', alpha: { 250: 0.02, 1000: 0.03, 4000: 0.03 } }
  ]
};

export interface RoomTemplate extends RoomConfig {
  id: string;
  domain: AppDomain;
  name: string;
  subtitle: string;
  defaultTargetSPL: number;
  defaultGbStandardId?: GbStandardId;
  defaultMaterials: { ceiling: string; wall: string; floor: string };
}

export const ROOM_TEMPLATES: RoomTemplate[] = [
  // ===== 商业 / 工程 6 大高频场景 =====
  {
    id: 'hall',
    domain: 'commercial',
    name: '政企报告厅',
    subtitle: '演讲汇报 · 领导发言 · 多功能扩声',
    L: 18, W: 12, H: 4.5, He: 1.2, seatingRakeDeg: 4, ambientNoiseDb: 42,
    ceilingType: 'flat', pillars: false, sceneType: 'hall',
    defaultTargetSPL: 86,
    defaultGbStandardId: 'multi_1',
    defaultMaterials: { ceiling: 'mineral', wall: 'wood_perf', floor: 'carpet' }
  },
  {
    id: 'meeting',
    domain: 'commercial',
    name: '高管会议室',
    subtitle: '视频会议 · 远程协作 · 语音高清晰',
    L: 10, W: 7, H: 3.2, He: 1.2, seatingRakeDeg: 0, ambientNoiseDb: 36,
    ceilingType: 'flat', pillars: false, sceneType: 'meeting',
    defaultTargetSPL: 82,
    defaultGbStandardId: 'meeting_1',
    defaultMaterials: { ceiling: 'mineral', wall: 'fabric', floor: 'carpet' }
  },
  {
    id: 'classroom',
    domain: 'commercial',
    name: '学校标准教室',
    subtitle: '日常授课 · 控混响 · 高清晰度 STI',
    L: 10, W: 7.5, H: 3.5, He: 1.2, seatingRakeDeg: 0, ambientNoiseDb: 48,
    ceilingType: 'flat', pillars: false, sceneType: 'classroom',
    defaultTargetSPL: 80,
    defaultGbStandardId: 'meeting_2',
    defaultMaterials: { ceiling: 'mineral', wall: 'gypsum', floor: 'wood' }
  },
  {
    id: 'cinema',
    domain: 'commercial',
    name: '影院/放映厅',
    subtitle: '12°大坡度 · 强吸声低混响 · 主扩声场',
    L: 16, W: 10, H: 5.0, He: 1.2, seatingRakeDeg: 12, ambientNoiseDb: 32,
    ceilingType: 'flat', pillars: false, sceneType: 'cinema',
    defaultTargetSPL: 88,
    defaultGbStandardId: 'show_1',
    defaultMaterials: { ceiling: 'mineral', wall: 'fabric', floor: 'carpet' }
  },
  {
    id: 'theater',
    domain: 'commercial',
    name: '演艺剧院/礼堂',
    subtitle: '10°阶梯看台 · 大纵深延时补声 · 高声压',
    L: 26, W: 18, H: 7.5, He: 1.2, seatingRakeDeg: 10, ambientNoiseDb: 36,
    ceilingType: 'baffle', pillars: false, sceneType: 'theater',
    defaultTargetSPL: 92,
    defaultGbStandardId: 'show_1',
    defaultMaterials: { ceiling: 'wood_perf', wall: 'wood_perf', floor: 'carpet' }
  },
  {
    id: 'banquet',
    domain: 'commercial',
    name: '酒店宴会厅',
    subtitle: '高声压演出 · 婚庆年会 · 柱体避障',
    L: 22, W: 14, H: 5.5, He: 1.2, seatingRakeDeg: 0, ambientNoiseDb: 52,
    ceilingType: 'baffle', pillars: true, sceneType: 'banquet',
    defaultTargetSPL: 90,
    defaultGbStandardId: 'show_1',
    defaultMaterials: { ceiling: 'mineral', wall: 'fabric', floor: 'carpet' }
  },
  // ===== 个人 / 办公室 5 大高频场景 =====
  {
    id: 'living',
    domain: 'personal',
    name: '家庭客厅影音',
    subtitle: '观影追剧 · 日常听歌 · 兼顾客厅颜值',
    L: 5.5, W: 4.2, H: 2.7, He: 1.05, seatingRakeDeg: 0, ambientNoiseDb: 34,
    ceilingType: 'flat', pillars: false, sceneType: 'living',
    defaultTargetSPL: 78,
    defaultGbStandardId: 'meeting_1',
    defaultMaterials: { ceiling: 'gypsum', wall: 'gypsum', floor: 'wood' }
  },
  {
    id: 'home_cinema',
    domain: 'personal',
    name: '独立家庭影音室',
    subtitle: '沉浸观影 · 环绕包络 · 专业吸声降噪',
    L: 6.2, W: 4.5, H: 2.8, He: 1.05, seatingRakeDeg: 4, ambientNoiseDb: 28,
    ceilingType: 'flat', pillars: false, sceneType: 'home_cinema',
    defaultTargetSPL: 82,
    defaultGbStandardId: 'show_1',
    defaultMaterials: { ceiling: 'mineral', wall: 'fabric', floor: 'carpet' }
  },
  {
    id: 'study',
    domain: 'personal',
    name: '个人书房 / 监听',
    subtitle: '近场听歌 · Hi-Fi 桌面 · 精准声像定位',
    L: 4.0, W: 3.2, H: 2.6, He: 1.05, seatingRakeDeg: 0, ambientNoiseDb: 30,
    ceilingType: 'flat', pillars: false, sceneType: 'study',
    defaultTargetSPL: 75,
    defaultGbStandardId: 'meeting_1',
    defaultMaterials: { ceiling: 'gypsum', wall: 'wood_perf', floor: 'wood' }
  },
  {
    id: 'small_office',
    domain: 'personal',
    name: '小型视频会议室',
    subtitle: '6-12人洽谈 · 远程会议人声清晰不回声',
    L: 6.0, W: 4.2, H: 2.7, He: 1.15, seatingRakeDeg: 0, ambientNoiseDb: 38,
    ceilingType: 'flat', pillars: false, sceneType: 'small_office',
    defaultTargetSPL: 78,
    defaultGbStandardId: 'meeting_1',
    defaultMaterials: { ceiling: 'mineral', wall: 'wood_perf', floor: 'carpet' }
  },
  {
    id: 'open_office',
    domain: 'personal',
    name: '开放办公区',
    subtitle: '轻柔背景音乐 · 隐形吸顶均匀覆盖不扰人',
    L: 12.0, W: 8.0, H: 3.0, He: 1.15, seatingRakeDeg: 0, ambientNoiseDb: 48,
    ceilingType: 'flat', pillars: false, sceneType: 'open_office',
    defaultTargetSPL: 74,
    defaultGbStandardId: 'meeting_2',
    defaultMaterials: { ceiling: 'mineral', wall: 'glass', floor: 'carpet' }
  }
];

export function getTemplatesByDomain(domain: AppDomain): RoomTemplate[] {
  return ROOM_TEMPLATES.filter((t) => t.domain === domain);
}

export interface BrandCatalogPreset {
  shortLabel: string;
  category: 'mainstream' | 'oem';
  tierTag: string;
  brand: BrandConfig;
  catalog: SpeakerModel[];
}

export const OEM_BRAND_PRESETS: BrandCatalogPreset[] = [
  {
    shortLabel: 'AURA',
    category: 'oem',
    tierTag: '默认白标',
    brand: {
      id: 'aura-native',
      brandName: 'AURA',
      brandSub: '声场签单',
      slogan: '3分钟 AI 3D 声场建模与智能签单系统',
      accentColor: '#00E599',
      logoDataUrl: null,
      salesCard: {
        name: '林致远',
        title: '高级音视频方案架构师',
        phone: '138-0013-8826',
        wechat: 'AURA_Audio_Lin',
        company: 'AURA 声场智能科技有限公司'
      }
    },
    catalog: DEFAULT_SPEAKER_CATALOG
  },
  {
    shortLabel: 'JBL',
    category: 'mainstream',
    tierTag: '国际主流',
    brand: {
      id: 'jbl-pro',
      brandName: 'JBL Pro',
      brandSub: '专业扩声',
      slogan: 'JBL Professional 工程固定安装 · 3D 声场仿真与智能配单',
      accentColor: '#00E599',
      logoDataUrl: null,
      salesCard: {
        name: '林致远',
        title: '高级音视频方案架构师',
        phone: '138-0013-8826',
        wechat: 'AURA_Audio_Lin',
        company: '专业扩声系统集成方案部'
      }
    },
    catalog: [
      {
        id: 'aura-c6',
        sku: 'JBL-C26CT',
        name: 'JBL Control 26CT 吸顶',
        type: 'ceiling',
        sensitivity: 89,
        maxSPL: 112,
        nominalPower: 22,
        rmsWatts: 150,
        impedance: '16Ω / 70V / 100V',
        covH: 110,
        covV: 110,
        listPrice: 1850,
        costPrice: 1050,
        desc: '6.5寸同轴吸顶 · 宽角均匀覆盖 · 商业/会议经典'
      },
      {
        id: 'aura-p12',
        sku: 'JBL-AM5212-95',
        name: 'JBL AM5212/95 主扩全频',
        type: 'point',
        sensitivity: 96,
        maxSPL: 129,
        nominalPower: 25,
        rmsWatts: 300,
        impedance: '8Ω',
        covH: 90,
        covV: 50,
        listPrice: 12800,
        costPrice: 7200,
        desc: 'AE系列 12寸两分频工程主扩 · 报告厅/礼堂主力'
      },
      {
        id: 'aura-l8',
        sku: 'JBL-CBT70J1',
        name: 'JBL CBT 70J-1 恒定波束音柱',
        type: 'column',
        sensitivity: 95,
        maxSPL: 125,
        nominalPower: 27,
        rmsWatts: 500,
        impedance: '8Ω',
        covH: 150,
        covV: 25,
        listPrice: 7600,
        costPrice: 4300,
        desc: 'CBT 恒定波束控向阵列 · 强抑混响 · 高清晰语言'
      },
      {
        id: 'aura-f8',
        sku: 'JBL-AC18-95',
        name: 'JBL AC18/95 紧凑补声',
        type: 'point',
        sensitivity: 92,
        maxSPL: 120,
        nominalPower: 24,
        rmsWatts: 250,
        impedance: '8Ω',
        covH: 90,
        covV: 50,
        listPrice: 5900,
        costPrice: 3300,
        desc: '8寸可旋转号角工程补声 · 台唇与后场延时覆盖'
      }
    ]
  },
  {
    shortLabel: 'Bose',
    category: 'mainstream',
    tierTag: '国际主流',
    brand: {
      id: 'bose-pro',
      brandName: 'Bose Pro',
      brandSub: '建筑声学',
      slogan: 'Bose Professional 高端会议与建筑空间扩声仿真方案',
      accentColor: '#00E599',
      logoDataUrl: null,
      salesCard: {
        name: '林致远',
        title: '高级音视频方案架构师',
        phone: '138-0013-8826',
        wechat: 'AURA_Audio_Lin',
        company: '专业扩声系统集成方案部'
      }
    },
    catalog: [
      {
        id: 'aura-c6',
        sku: 'BOSE-DM6C',
        name: 'Bose DesignMax DM6C',
        type: 'ceiling',
        sensitivity: 88,
        maxSPL: 109,
        nominalPower: 20,
        rmsWatts: 100,
        impedance: '8Ω / 70V / 100V',
        covH: 120,
        covV: 120,
        listPrice: 2450,
        costPrice: 1380,
        desc: '6.5寸同轴吸顶 · Dispersion Alignment 均匀覆盖'
      },
      {
        id: 'aura-p12',
        sku: 'BOSE-AMU208',
        name: 'Bose AMU208 主扩全频',
        type: 'point',
        sensitivity: 95,
        maxSPL: 126,
        nominalPower: 25,
        rmsWatts: 300,
        impedance: '8Ω',
        covH: 90,
        covV: 60,
        listPrice: 14600,
        costPrice: 8200,
        desc: 'ArenaMatch Utility 双8寸高声压紧凑主扩'
      },
      {
        id: 'aura-l8',
        sku: 'BOSE-MSA12X',
        name: 'Bose Panaray MSA12X 音柱',
        type: 'column',
        sensitivity: 94,
        maxSPL: 118,
        nominalPower: 24,
        rmsWatts: 600,
        impedance: '有源 / Dante',
        covH: 160,
        covV: 20,
        listPrice: 26800,
        costPrice: 15500,
        desc: '12单元可调波束数字线阵音柱 · 高混响厅堂利器'
      },
      {
        id: 'aura-f8',
        sku: 'BOSE-DM8S',
        name: 'Bose DesignMax DM8S',
        type: 'point',
        sensitivity: 93,
        maxSPL: 121,
        nominalPower: 22,
        rmsWatts: 150,
        impedance: '8Ω / 70V / 100V',
        covH: 130,
        covV: 130,
        listPrice: 4680,
        costPrice: 2650,
        desc: '8寸两分频壁挂补声 · 高级会议室/酒店宴会厅'
      }
    ]
  },
  {
    shortLabel: 'QSC',
    category: 'mainstream',
    tierTag: '国际主流',
    brand: {
      id: 'qsc-pro',
      brandName: 'QSC',
      brandSub: 'Q-SYS 生态',
      slogan: 'QSC AcousticDesign & E系列 · 智能会议与报告厅声场方案',
      accentColor: '#00E599',
      logoDataUrl: null,
      salesCard: {
        name: '林致远',
        title: '高级音视频方案架构师',
        phone: '138-0013-8826',
        wechat: 'AURA_Audio_Lin',
        company: '专业扩声系统集成方案部'
      }
    },
    catalog: [
      {
        id: 'aura-c6',
        sku: 'QSC-ADC6T',
        name: 'QSC AD-C6T 吸顶音箱',
        type: 'ceiling',
        sensitivity: 89,
        maxSPL: 111,
        nominalPower: 22,
        rmsWatts: 150,
        impedance: '16Ω / 70V / 100V',
        covH: 135,
        covV: 135,
        listPrice: 2180,
        costPrice: 1220,
        desc: '6.5寸 DMT 指向性匹配吸顶 · 宽角覆盖减少布点'
      },
      {
        id: 'aura-p12',
        sku: 'QSC-E112',
        name: 'QSC E112 主扩全频',
        type: 'point',
        sensitivity: 96,
        maxSPL: 128,
        nominalPower: 26,
        rmsWatts: 400,
        impedance: '8Ω',
        covH: 85,
        covV: 85,
        listPrice: 7900,
        costPrice: 4450,
        desc: '12寸高输出两分频主扩 · 报告厅与多功能演出'
      },
      {
        id: 'aura-l8',
        sku: 'QSC-ADS162T',
        name: 'QSC AD-S162T 线阵音柱',
        type: 'column',
        sensitivity: 94,
        maxSPL: 122,
        nominalPower: 24,
        rmsWatts: 250,
        impedance: '8Ω / 70V / 100V',
        covH: 145,
        covV: 20,
        listPrice: 8400,
        costPrice: 4750,
        desc: '16单元紧凑垂直控向音柱 · 建筑空间语音扩声'
      },
      {
        id: 'aura-f8',
        sku: 'QSC-ADS8T',
        name: 'QSC AD-S8T 壁挂补声',
        type: 'point',
        sensitivity: 91,
        maxSPL: 118,
        nominalPower: 23,
        rmsWatts: 200,
        impedance: '8Ω / 70V / 100V',
        covH: 105,
        covV: 105,
        listPrice: 4100,
        costPrice: 2300,
        desc: '8寸 DMT 两分频工程壁挂 · 侧场及后场延时补声'
      }
    ]
  },
  {
    shortLabel: 'Yamaha',
    category: 'mainstream',
    tierTag: '国际主流',
    brand: {
      id: 'yamaha-pro',
      brandName: 'Yamaha',
      brandSub: '专业音频',
      slogan: 'Yamaha Commercial Audio · 礼堂、报告厅与商业扩声方案',
      accentColor: '#00E599',
      logoDataUrl: null,
      salesCard: {
        name: '林致远',
        title: '高级音视频方案架构师',
        phone: '138-0013-8826',
        wechat: 'AURA_Audio_Lin',
        company: '专业扩声系统集成方案部'
      }
    },
    catalog: [
      {
        id: 'aura-c6',
        sku: 'YM-VXC6',
        name: 'Yamaha VXC6 吸顶音箱',
        type: 'ceiling',
        sensitivity: 86,
        maxSPL: 111,
        nominalPower: 22,
        rmsWatts: 150,
        impedance: '8Ω / 70V / 100V',
        covH: 110,
        covV: 110,
        listPrice: 1680,
        costPrice: 950,
        desc: '6.5寸低音反射式商用吸顶 · 清晰饱满自然音色'
      },
      {
        id: 'aura-p12',
        sku: 'YM-CZR12',
        name: 'Yamaha CZR12 主扩全频',
        type: 'point',
        sensitivity: 97,
        maxSPL: 129,
        nominalPower: 26,
        rmsWatts: 400,
        impedance: '8Ω',
        covH: 90,
        covV: 60,
        listPrice: 8900,
        costPrice: 5100,
        desc: '12寸高功率无源全频主扩 · 可旋转恒指向号角'
      },
      {
        id: 'aura-l8',
        sku: 'YM-VXL1-16',
        name: 'Yamaha VXL1-16 纤薄音柱',
        type: 'column',
        sensitivity: 91,
        maxSPL: 118,
        nominalPower: 22,
        rmsWatts: 160,
        impedance: '12Ω',
        covH: 170,
        covV: 25,
        listPrice: 6200,
        costPrice: 3500,
        desc: '16×1.5寸超薄线阵音柱 · 170°超宽水平语音覆盖'
      },
      {
        id: 'aura-f8',
        sku: 'YM-VXS8',
        name: 'Yamaha VXS8 补声音箱',
        type: 'point',
        sensitivity: 91,
        maxSPL: 117,
        nominalPower: 22,
        rmsWatts: 180,
        impedance: '8Ω / 70V / 100V',
        covH: 100,
        covV: 100,
        listPrice: 3650,
        costPrice: 2050,
        desc: '8寸两分频壁挂工程音箱 · 会议补声与商业空间'
      }
    ]
  },
  {
    shortLabel: 'EV',
    category: 'mainstream',
    tierTag: '国际主流',
    brand: {
      id: 'ev-pro',
      brandName: 'Electro-Voice',
      brandSub: 'EV 工程扩声',
      slogan: 'Electro-Voice 固定安装系列 · 高清晰度政企与场馆扩声方案',
      accentColor: '#00E599',
      logoDataUrl: null,
      salesCard: {
        name: '林致远',
        title: '高级音视频方案架构师',
        phone: '138-0013-8826',
        wechat: 'AURA_Audio_Lin',
        company: '专业扩声系统集成方案部'
      }
    },
    catalog: [
      {
        id: 'aura-c6',
        sku: 'EV-EVID-C62',
        name: 'EV EVID-C6.2 吸顶音箱',
        type: 'ceiling',
        sensitivity: 91,
        maxSPL: 115,
        nominalPower: 22,
        rmsWatts: 150,
        impedance: '8Ω / 70V / 100V',
        covH: 110,
        covV: 110,
        listPrice: 1750,
        costPrice: 980,
        desc: '6.5寸波导耦合高声压吸顶 · 兼顾语言与背景音乐'
      },
      {
        id: 'aura-p12',
        sku: 'EV-EVC1122',
        name: 'EV EVC-1122-96 主扩',
        type: 'point',
        sensitivity: 97,
        maxSPL: 128,
        nominalPower: 25,
        rmsWatts: 300,
        impedance: '8Ω',
        covH: 90,
        covV: 55,
        listPrice: 9200,
        costPrice: 5250,
        desc: '12寸两分频固定安装主扩 · 90°×55° 精准指向'
      },
      {
        id: 'aura-l8',
        sku: 'EV-LRC1100',
        name: 'EV LRC-1100 线阵音柱',
        type: 'column',
        sensitivity: 94,
        maxSPL: 123,
        nominalPower: 24,
        rmsWatts: 250,
        impedance: '8Ω / 70V / 100V',
        covH: 130,
        covV: 20,
        listPrice: 6900,
        costPrice: 3900,
        desc: '12单元垂直窄波束辐射音柱 · 远距清晰投射'
      },
      {
        id: 'aura-f8',
        sku: 'EV-EVC1082',
        name: 'EV EVC-1082-96 补声',
        type: 'point',
        sensitivity: 94,
        maxSPL: 123,
        nominalPower: 23,
        rmsWatts: 200,
        impedance: '8Ω',
        covH: 90,
        covV: 60,
        listPrice: 4800,
        costPrice: 2700,
        desc: '8寸高灵敏度两分频补声 · 延时区与侧区精准补盲'
      }
    ]
  },
  {
    shortLabel: 'L-A',
    category: 'mainstream',
    tierTag: '旗舰演艺',
    brand: {
      id: 'lacoustics-pro',
      brandName: 'L-Acoustics',
      brandSub: '旗舰剧院',
      slogan: 'L-Acoustics 剧院、大型礼堂与高端演艺参考级声场方案',
      accentColor: '#00E599',
      logoDataUrl: null,
      salesCard: {
        name: '林致远',
        title: '高级音视频方案架构师',
        phone: '138-0013-8826',
        wechat: 'AURA_Audio_Lin',
        company: '专业扩声系统集成方案部'
      }
    },
    catalog: [
      {
        id: 'aura-c6',
        sku: 'LA-X4I',
        name: 'L-Acoustics X4i 同轴',
        type: 'ceiling',
        sensitivity: 90,
        maxSPL: 116,
        nominalPower: 20,
        rmsWatts: 100,
        impedance: '16Ω',
        covH: 110,
        covV: 110,
        listPrice: 9600,
        costPrice: 6200,
        desc: '超紧凑 4寸同轴建筑安装 · 顶置补声与台唇隐藏'
      },
      {
        id: 'aura-p12',
        sku: 'LA-A15I-W',
        name: 'L-Acoustics A15i Wide',
        type: 'point',
        sensitivity: 101,
        maxSPL: 141,
        nominalPower: 28,
        rmsWatts: 600,
        impedance: '8Ω',
        covH: 110,
        covV: 30,
        listPrice: 48500,
        costPrice: 32000,
        desc: '15寸恒曲率中距线声源主扩 · 旗舰剧院/宴会厅'
      },
      {
        id: 'aura-l8',
        sku: 'LA-SYVA',
        name: 'L-Acoustics Syva 音柱',
        type: 'column',
        sensitivity: 98,
        maxSPL: 137,
        nominalPower: 28,
        rmsWatts: 600,
        impedance: '8Ω',
        covH: 140,
        covV: 26,
        listPrice: 54000,
        costPrice: 35800,
        desc: '共线艺术声源 · 140°宽覆盖与35米远距清晰投射'
      },
      {
        id: 'aura-f8',
        sku: 'LA-X8I',
        name: 'L-Acoustics X8i 补声',
        type: 'point',
        sensitivity: 94,
        maxSPL: 129,
        nominalPower: 24,
        rmsWatts: 250,
        impedance: '8Ω',
        covH: 100,
        covV: 100,
        listPrice: 21500,
        costPrice: 14200,
        desc: '8寸同轴参考级固定安装补声 · 极低失真高动态'
      }
    ]
  },
  {
    shortLabel: '华声智联',
    category: 'oem',
    tierTag: '国产政企',
    brand: {
      id: 'huasound-oem',
      brandName: '华声智联',
      brandSub: '政企扩声',
      slogan: '国产化政企报告厅 · 一键 3D 声场仿真与招投标配单',
      accentColor: '#F59E0B',
      logoDataUrl: null,
      salesCard: {
        name: '周建国',
        title: '政企集成项目总监',
        phone: '136-8192-4500',
        wechat: 'HuaSound_Zhou',
        company: '华声智联音视频设备集团'
      }
    },
    catalog: [
      { ...DEFAULT_SPEAKER_CATALOG[0], id: 'aura-c6', sku: 'HS-C60', name: '华声 HS-C60 会议吸顶音箱', listPrice: 980, costPrice: 460 },
      { ...DEFAULT_SPEAKER_CATALOG[1], id: 'aura-p12', sku: 'HS-K12', name: '华声 HS-K12 报告厅全频主扩', listPrice: 5600, costPrice: 2580 },
      { ...DEFAULT_SPEAKER_CATALOG[2], id: 'aura-l8', sku: 'HS-Z80', name: '华声 HS-Z80 防啸叫会议音柱', listPrice: 4600, costPrice: 2100 },
      { ...DEFAULT_SPEAKER_CATALOG[3], id: 'aura-f8', sku: 'HS-B08', name: '华声 HS-B08 后场补声音箱', listPrice: 2680, costPrice: 1200 }
    ]
  }
];
