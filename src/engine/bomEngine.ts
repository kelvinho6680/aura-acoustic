import { DEFAULT_AUX_CATALOG, isPersonalRoom, PERSONAL_AUX_CATALOG } from '../data/catalog';
import type {
  AuxiliaryProduct,
  BomLineItem,
  BomPricingConfig,
  PlacedSpeaker,
  RoomConfig,
  SpeakerModel
} from '../types/acoustic';

export interface BomCalculationResult {
  lines: BomLineItem[];
  equipmentListTotal: number;
  equipmentSaleTotal: number;
  installFee: number;
  grandTotal: number;
  totalCost: number;
  grossProfit: number;
  grossMarginPct: number;
  totalPowerWatts: number;
  totalSpeakerCount: number;
}

export function calculateBom(
  speakers: PlacedSpeaker[],
  catalog: SpeakerModel[],
  room: RoomConfig,
  pricing: BomPricingConfig,
  brandPrefix = 'AURA',
  auxCatalog: AuxiliaryProduct[] = DEFAULT_AUX_CATALOG
): BomCalculationResult {
  const lines: BomLineItem[] = [];
  const counts = new Map<string, number>();

  speakers.forEach((sp) => {
    counts.set(sp.modelId, (counts.get(sp.modelId) || 0) + 1);
  });

  let highPowerChannels = 0;
  let lowPowerChannels = 0;
  let totalPowerWatts = 0;

  counts.forEach((qty, modelId) => {
    const model = catalog.find((m) => m.id === modelId);
    if (!model) return;
    totalPowerWatts += model.rmsWatts * qty;

    if (model.type === 'ceiling') {
      lowPowerChannels += Math.ceil(qty / 2); // 2 ceiling speakers bridged/parallel per amp channel
    } else {
      highPowerChannels += qty; // 1 dedicated channel per main/column/fill speaker
    }

    lines.push({
      id: `sp-${model.id}`,
      category: 'speaker',
      categoryLabel: '扬声器系统',
      sku: model.sku,
      name: model.name,
      spec: `${model.rmsWatts}W RMS · ${model.covH}°×${model.covV}° · Max ${model.maxSPL}dB`,
      qty,
      unit: '只',
      unitListPrice: model.listPrice,
      unitCostPrice: model.costPrice,
      remark: model.type === 'ceiling' ? '吸顶均布覆盖' : model.type === 'column' ? '垂直控向抑混响' : '主扩/延时补声'
    });
  });

  const prefixName = (name: string) => `${brandPrefix} ${name}`;

  const isPersonal = isPersonalRoom(room);

  if (isPersonal) {
    // Lightweight consumer / office BOM: compact streaming amp or 5.1 AVR, optional subwoofer / conference mic, no 18U industrial rack
    if (speakers.length > 0) {
      const effectiveChannels = highPowerChannels + lowPowerChannels;
      const useAvr = effectiveChannels >= 3 || speakers.length >= 3 || room.sceneType === 'home_cinema';
      const amp = PERSONAL_AUX_CATALOG.find((a) => a.id === (useAvr ? 'home-avr-5ch' : 'home-amp-2ch'))!;
      const ampQty = Math.max(1, Math.ceil(effectiveChannels / (amp.channels || 4)));
      lines.push({
        id: amp.id,
        category: 'amp',
        categoryLabel: '功放主机',
        sku: amp.sku,
        name: prefixName(amp.name),
        spec: amp.spec,
        qty: ampQty,
        unit: amp.unit,
        unitListPrice: amp.listPrice,
        unitCostPrice: amp.costPrice,
        remark: useAvr ? '支持多声道环绕/分区控制与自动校准' : '紧凑桌面/电视柜摆放，直连电视与手机流媒体'
      });

      if (room.sceneType === 'living' || room.sceneType === 'home_cinema') {
        const sub = PERSONAL_AUX_CATALOG.find((a) => a.id === 'home-sub-10')!;
        lines.push({
          id: sub.id,
          category: 'dsp',
          categoryLabel: '低频增强',
          sku: sub.sku,
          name: prefixName(sub.name),
          spec: sub.spec,
          qty: 1,
          unit: sub.unit,
          unitListPrice: sub.listPrice,
          unitCostPrice: sub.costPrice,
          remark: '观影/音乐低频氛围核心，建议避开墙角驻波区摆放'
        });
      }

      if (pricing.includeMics && (room.sceneType === 'small_office' || room.sceneType === 'open_office')) {
        const mic = PERSONAL_AUX_CATALOG.find((a) => a.id === 'office-mic-usb')!;
        lines.push({
          id: mic.id,
          category: 'mic',
          categoryLabel: '会议拾音',
          sku: mic.sku,
          name: prefixName(mic.name),
          spec: mic.spec,
          qty: 1,
          unit: mic.unit,
          unitListPrice: mic.listPrice,
          unitCostPrice: mic.costPrice,
          remark: '适配腾讯会议 / Zoom / Teams 远程通话'
        });
      }

      const cable = PERSONAL_AUX_CATALOG.find((a) => a.id === 'home-cable-pack')!;
      lines.push({
        id: cable.id,
        category: 'cable',
        categoryLabel: '线材支架',
        sku: cable.sku,
        name: cable.name,
        spec: cable.spec,
        qty: speakers.length,
        unit: cable.unit,
        unitListPrice: cable.listPrice,
        unitCostPrice: cable.costPrice,
        remark: `按 ${speakers.length} 只音箱配置极简安装辅材`
      });
    }
  } else {
    // 2. Match Power Amplifiers (1.35x headroom + channel allocation)
    if (highPowerChannels > 0) {
      const ampP4 = auxCatalog.find((a) => a.id === 'amp-p4')!;
      const ampQty = Math.max(1, Math.ceil(highPowerChannels / (ampP4.channels || 4)));
      lines.push({
        id: ampP4.id,
        category: 'amp',
        categoryLabel: '功放驱动',
        sku: ampP4.sku,
        name: prefixName(ampP4.name),
        spec: ampP4.spec,
        qty: ampQty,
        unit: ampP4.unit,
        unitListPrice: ampP4.listPrice,
        unitCostPrice: ampP4.costPrice,
        remark: `按 ${highPowerChannels} 路独立定阻通道 + 1.35× 功率余量自动匹配`
      });
    }

    if (lowPowerChannels > 0) {
      const ampC4 = auxCatalog.find((a) => a.id === 'amp-c4')!;
      const ampQty = Math.max(1, Math.ceil(lowPowerChannels / (ampC4.channels || 4)));
      lines.push({
        id: ampC4.id,
        category: 'amp',
        categoryLabel: '功放驱动',
        sku: ampC4.sku,
        name: prefixName(ampC4.name),
        spec: ampC4.spec,
        qty: ampQty,
        unit: ampC4.unit,
        unitListPrice: ampC4.listPrice,
        unitCostPrice: ampC4.costPrice,
        remark: `按吸顶分区 ${lowPowerChannels} 通道负载自动匹配`
      });
    }

    // 3. Match Audio DSP Matrix
    if (speakers.length > 0) {
      const useFlagshipDsp = speakers.length >= 8 || room.L * room.W >= 240;
      const dsp = auxCatalog.find((a) => a.id === (useFlagshipDsp ? 'dsp-1616' : 'dsp-808'))!;
      lines.push({
        id: dsp.id,
        category: 'dsp',
        categoryLabel: '音频处理',
        sku: dsp.sku,
        name: prefixName(dsp.name),
        spec: dsp.spec,
        qty: 1,
        unit: dsp.unit,
        unitListPrice: dsp.listPrice,
        unitCostPrice: dsp.costPrice,
        remark: useFlagshipDsp ? '多分区延时校准 + 防啸叫矩阵' : '智能混音 + AFC 啸叫抑制'
      });
    }

    // 4. Optional Wireless Mics
    if (speakers.length > 0 && pricing.includeMics) {
      const mic = auxCatalog.find((a) => a.id === 'mic-2ch')!;
      const micSets = room.L * room.W >= 200 ? 2 : 1;
      lines.push({
        id: mic.id,
        category: 'mic',
        categoryLabel: '拾音话筒',
        sku: mic.sku,
        name: prefixName(mic.name),
        spec: mic.spec,
        qty: micSets,
        unit: mic.unit,
        unitListPrice: mic.listPrice,
        unitCostPrice: mic.costPrice,
        remark: micSets > 1 ? '大中型场地推荐 4 支无线话筒' : '标配一拖二无线话筒'
      });
    }

    // 5. Rack + Power Sequencer + Cabling/Brackets
    if (speakers.length > 0) {
      const rack = auxCatalog.find((a) => a.id === 'rack-18u')!;
      lines.push({
        id: rack.id,
        category: 'rack',
        categoryLabel: '机柜电源',
        sku: rack.sku,
        name: prefixName(rack.name),
        spec: rack.spec,
        qty: 1,
        unit: rack.unit,
        unitListPrice: rack.listPrice,
        unitCostPrice: rack.costPrice,
        remark: '一键时序开关机，保护功放音箱'
      });

      const cable = auxCatalog.find((a) => a.id === 'cable-pack')!;
      lines.push({
        id: cable.id,
        category: 'cable',
        categoryLabel: '线材辅材',
        sku: cable.sku,
        name: cable.name,
        spec: cable.spec,
        qty: speakers.length,
        unit: '套',
        unitListPrice: cable.listPrice,
        unitCostPrice: cable.costPrice,
        remark: `按 ${speakers.length} 只音箱点位含支架及线缆估算`
      });
    }
  }

  // Apply user manual overrides on qty / unitListPrice
  const finalLines = lines.map((line) => {
    const ov = pricing.overrides[line.id];
    if (!ov) return line;
    return {
      ...line,
      qty: ov.qty !== undefined ? Math.max(0, ov.qty) : line.qty,
      unitListPrice: ov.unitListPrice !== undefined ? Math.max(0, ov.unitListPrice) : line.unitListPrice
    };
  });

  let equipmentListTotal = 0;
  let totalCost = 0;

  finalLines.forEach((line) => {
    equipmentListTotal += line.qty * line.unitListPrice;
    totalCost += line.qty * line.unitCostPrice;
  });

  const discountRatio = Math.max(0.3, Math.min(1.5, pricing.discountPct / 100));
  const equipmentSaleTotal = Math.round(equipmentListTotal * discountRatio);
  const installFee = pricing.includeInstall && equipmentSaleTotal > 0
    ? Math.round(equipmentSaleTotal * (pricing.installFeePct / 100))
    : 0;

  if (installFee > 0) {
    finalLines.push({
      id: 'service-install',
      category: 'service',
      categoryLabel: '工程服务',
      sku: 'SRV-INST',
      name: '系统布线安装、3D 声场实地调试与验收培训',
      spec: `按设备成交额 ${pricing.installFeePct}% 核算 · 含现场声压/相位校准`,
      qty: 1,
      unit: '项',
      unitListPrice: installFee,
      unitCostPrice: Math.round(installFee * 0.45),
      remark: '交付验收包'
    });
    totalCost += Math.round(installFee * 0.45);
  }

  const grandTotal = equipmentSaleTotal + installFee;
  const grossProfit = grandTotal - totalCost;
  const grossMarginPct = grandTotal > 0 ? (grossProfit / grandTotal) * 100 : 0;

  return {
    lines: finalLines,
    equipmentListTotal,
    equipmentSaleTotal,
    installFee,
    grandTotal,
    totalCost,
    grossProfit,
    grossMarginPct,
    totalPowerWatts,
    totalSpeakerCount: speakers.length
  };
}

export function formatCurrency(amount: number): string {
  return `¥${Math.round(amount).toLocaleString('zh-CN')}`;
}

export function exportBomToCsv(
  projectName: string,
  clientName: string,
  bom: BomCalculationResult,
  discountPct: number
): void {
  const headers = ['序号', '分类', '型号SKU', '设备名称', '核心规格', '数量', '单位', '刊例单价(元)', '折后单价(元)', '小计(元)', '备注'];
  const ratio = discountPct / 100;
  const rows = bom.lines.map((line, idx) => {
    const unitSale = line.category === 'service' ? line.unitListPrice : Math.round(line.unitListPrice * ratio);
    const sub = unitSale * line.qty;
    return [
      idx + 1,
      line.categoryLabel,
      line.sku,
      line.name,
      line.spec,
      line.qty,
      line.unit,
      line.unitListPrice,
      unitSale,
      sub,
      line.remark
    ];
  });

  rows.push(['', '', '', '', '', '', '', '', '合计总报价', bom.grandTotal, `项目：${projectName} / 甲方：${clientName || '待填写'}`]);

  const escape = (v: unknown) => `"${String(v).replace(/"/g, '""')}"`;
  const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(escape).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${projectName || 'AURA方案'}_配置报价单.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
