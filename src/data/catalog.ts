import type { AuxiliaryProduct, BrandConfig, MaterialOption, RoomConfig, SpeakerModel } from '../types/acoustic';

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
  name: string;
  subtitle: string;
  defaultTargetSPL: number;
  defaultMaterials: { ceiling: string; wall: string; floor: string };
}

export const ROOM_TEMPLATES: RoomTemplate[] = [
  {
    id: 'hall',
    name: '政企报告厅',
    subtitle: '演讲汇报 · 领导发言 · 多功能扩声',
    L: 18, W: 12, H: 4.5, He: 1.2, ceilingType: 'flat', pillars: false, sceneType: 'hall',
    defaultTargetSPL: 86,
    defaultMaterials: { ceiling: 'mineral', wall: 'wood_perf', floor: 'carpet' }
  },
  {
    id: 'meeting',
    name: '高管会议室',
    subtitle: '视频会议 · 远程协作 · 语音高清晰',
    L: 10, W: 7, H: 3.2, He: 1.2, ceilingType: 'flat', pillars: false, sceneType: 'meeting',
    defaultTargetSPL: 82,
    defaultMaterials: { ceiling: 'mineral', wall: 'fabric', floor: 'carpet' }
  },
  {
    id: 'banquet',
    name: '酒店宴会厅',
    subtitle: '高声压演出 · 婚庆年会 · 柱体避障',
    L: 22, W: 14, H: 5.5, He: 1.2, ceilingType: 'baffle', pillars: true, sceneType: 'banquet',
    defaultTargetSPL: 90,
    defaultMaterials: { ceiling: 'mineral', wall: 'fabric', floor: 'carpet' }
  },
  {
    id: 'retail',
    name: '商业展厅/门店',
    subtitle: '背景音乐 · 匀质覆盖 · 柱体声影',
    L: 14, W: 10, H: 3.8, He: 1.5, ceilingType: 'flat', pillars: true, sceneType: 'retail',
    defaultTargetSPL: 80,
    defaultMaterials: { ceiling: 'gypsum', wall: 'glass', floor: 'marble' }
  },
  {
    id: 'auditorium',
    name: '学校礼堂/阶梯教室',
    subtitle: '大纵深投射 · 后排清晰 · 防啸叫',
    L: 24, W: 16, H: 6.5, He: 1.2, ceilingType: 'baffle', pillars: false, sceneType: 'auditorium',
    defaultTargetSPL: 88,
    defaultMaterials: { ceiling: 'wood_perf', wall: 'wood_perf', floor: 'wood' }
  }
];

export const OEM_BRAND_PRESETS: Array<{
  brand: BrandConfig;
  catalog: SpeakerModel[];
}> = [
  {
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
    brand: {
      id: 'prosound-oem',
      brandName: 'PROSOUND',
      brandSub: '声韵工程',
      slogan: '声韵专业音响 · 经销商 3D 智能选型与报价平台',
      accentColor: '#38BDF8',
      logoDataUrl: null,
      salesCard: {
        name: '陈明轩',
        title: '华东大区技术支持经理',
        phone: '139-2218-6609',
        wechat: 'ProSound_Chen',
        company: '声韵国际专业音响（上海）有限公司'
      }
    },
    catalog: [
      { ...DEFAULT_SPEAKER_CATALOG[0], id: 'aura-c6', sku: 'PS-IC65', name: 'PROSOUND IC-65 同轴吸顶', listPrice: 1560, costPrice: 740 },
      { ...DEFAULT_SPEAKER_CATALOG[1], id: 'aura-p12', sku: 'PS-VX12', name: 'PROSOUND VX-12 旗舰主扩', maxSPL: 131, listPrice: 8200, costPrice: 3800 },
      { ...DEFAULT_SPEAKER_CATALOG[2], id: 'aura-l8', sku: 'PS-LA80', name: 'PROSOUND LA-80 线性音柱', listPrice: 6600, costPrice: 3050 },
      { ...DEFAULT_SPEAKER_CATALOG[3], id: 'aura-f8', sku: 'PS-VX08', name: 'PROSOUND VX-08 紧凑补声', listPrice: 3800, costPrice: 1750 }
    ]
  },
  {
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
