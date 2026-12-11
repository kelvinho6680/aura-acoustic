import {
  ArrowRight,
  Building2,
  Check,
  FileImage,
  Home,
  LayoutGrid,
  Plus,
  ScanLine,
  Sparkles,
  Upload,
  X
} from 'lucide-react';
import { useRef, useState } from 'react';
import {
  analyzeFloorplanImage,
  createSpaceFromTemplate,
  DEMO_FLOORPLANS,
  type PersonalSpaceItem
} from '../engine/floorplanAnalyzer';
import type { BrandConfig } from '../types/acoustic';
import { InlineNumberInput } from './InlineNumberInput';
import { ModalShell } from './ModalShell';

interface FloorplanUploadModalProps {
  open: boolean;
  brand: BrandConfig;
  onClose: () => void;
  onApplySpaces: (spaces: PersonalSpaceItem[], floorplanTitle: string) => void;
}

const ROOM_TYPE_OPTIONS: Array<{ id: PersonalSpaceItem['sceneType']; label: string }> = [
  { id: 'living', label: '客厅影音' },
  { id: 'home_cinema', label: '独立影音室' },
  { id: 'study', label: '书房/监听' },
  { id: 'small_office', label: '视频会议室' },
  { id: 'open_office', label: '开放办公区' }
];

const BOX_COLORS = ['#00E599', '#38BDF8', '#F59E0B', '#A78BFA', '#FB7185'];

export function FloorplanUploadModal({
  open,
  brand,
  onClose,
  onApplySpaces
}: FloorplanUploadModalProps) {
  const accent = brand.accentColor;
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [propertyType, setPropertyType] = useState<'home' | 'office'>('home');
  const [totalAreaM2, setTotalAreaM2] = useState<number>(118);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [planTitle, setPlanTitle] = useState<string>('我的户型方案');
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [analysisNote, setAnalysisNote] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [spaces, setSpaces] = useState<PersonalSpaceItem[]>([]);
  const [hoveredSpaceId, setHoveredSpaceId] = useState<string | null>(null);

  const runAnalysis = async (dataUrl: string, area: number, propType: 'home' | 'office', title: string) => {
    setImageUrl(dataUrl);
    setPlanTitle(title);
    setErrorMsg('');
    setAnalyzing(true);
    try {
      const res = await analyzeFloorplanImage(dataUrl, area, propType);
      setSpaces(res.spaces);
      setAnalysisNote(res.note);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '识别平面图失败，请换一张清晰图片重试');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleFileChange = (file: File | null | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const baseName = file.name.replace(/\.[^.]+$/, '') || '我的平面图';
      void runAnalysis(dataUrl, totalAreaM2, propertyType, baseName);
    };
    reader.readAsDataURL(file);
  };

  const handleLoadDemo = (demoId: string) => {
    const demo = DEMO_FLOORPLANS.find((d) => d.id === demoId);
    if (!demo) return;
    setPropertyType(demo.propertyType);
    setTotalAreaM2(demo.totalAreaM2);
    setImageUrl(demo.imageDataUrl);
    setPlanTitle(demo.title);
    setErrorMsg('');
    setAnalyzing(false);
    setSpaces(demo.spaces.map((s) => ({ ...s, room: { ...s.room }, materials: { ...s.materials }, enabled: true })));
    setAnalysisNote(`已从「${demo.title}」中识别出 ${demo.spaces.length} 个独立空间，点击下方确认即可为每个房间生成 3D 与音响方案`);
  };

  const updateSpace = (id: string, patch: Partial<PersonalSpaceItem>) => {
    setSpaces((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const updateSpaceDim = (id: string, key: 'L' | 'W' | 'H', value: number) => {
    setSpaces((prev) =>
      prev.map((s) => (s.id === id ? { ...s, room: { ...s.room, [key]: value } } : s))
    );
  };

  const changeSpaceType = (id: string, nextType: PersonalSpaceItem['sceneType']) => {
    setSpaces((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        const fresh = createSpaceFromTemplate(nextType, {
          id: s.id,
          name: s.name,
          L: s.room.L,
          W: s.room.W,
          H: s.room.H,
          bbox: s.bbox
        });
        return { ...fresh, enabled: s.enabled };
      })
    );
  };

  const handleAddExtraRoom = () => {
    const nextType: PersonalSpaceItem['sceneType'] = propertyType === 'office' ? 'small_office' : 'study';
    setSpaces((prev) => [
      ...prev,
      createSpaceFromTemplate(nextType, {
        name: propertyType === 'office' ? `新增办公空间 ${prev.length + 1}` : `新增房间 ${prev.length + 1}`
      })
    ]);
  };

  const enabledSpaces = spaces.filter((s) => s.enabled !== false);

  const handleConfirm = () => {
    if (enabledSpaces.length === 0) return;
    onApplySpaces(enabledSpaces, planTitle);
    onClose();
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      panelClassName="max-w-5xl max-h-[92vh]"
      backdropClassName="no-print p-3 sm:p-5"
    >
      {/* Header */}
      <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            style={{ backgroundColor: `${accent}1c`, borderColor: `${accent}55`, color: accent }}
            className="w-10 h-10 rounded-xl border flex items-center justify-center shrink-0"
          >
            <ScanLine className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-white">上传户型图 / 平面图，一键生成 3D 与多房间方案</h2>
            <p className="text-xs text-[#9CA3AF] mt-0.5">
              支持手机拍照或截图上传平面图，自动切分各个房间并分别生成 3D 听感热力图与音响方案
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-[#9CA3AF] hover:text-white p-2 rounded-xl hover:bg-white/10 transition shrink-0 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Body */}
      <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5">
        {/* Top Row: Property Type + Total Area */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white/[0.03] border border-white/10 rounded-2xl px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="text-xs text-[#9CA3AF]">空间性质：</span>
            <div className="flex items-center bg-[#090B0E] p-0.5 rounded-xl border border-white/10">
              <button
                type="button"
                onClick={() => setPropertyType('home')}
                style={propertyType === 'home' ? { backgroundColor: `${accent}24`, color: accent } : undefined}
                className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                  propertyType === 'home' ? '' : 'text-[#9CA3AF] hover:text-white'
                }`}
              >
                <Home className="w-3.5 h-3.5" />
                <span>家庭住宅</span>
              </button>
              <button
                type="button"
                onClick={() => setPropertyType('office')}
                style={propertyType === 'office' ? { backgroundColor: `${accent}24`, color: accent } : undefined}
                className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                  propertyType === 'office' ? '' : 'text-[#9CA3AF] hover:text-white'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>办公室</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="text-xs text-[#9CA3AF]">套内总面积约</span>
            <InlineNumberInput
              value={totalAreaM2}
              min={20}
              max={400}
              step={5}
              decimals={0}
              maxDecimals={0}
              unit="㎡"
              accent={accent}
              inputClassName="text-sm font-bold"
              ariaLabel="总面积 (平方米)"
              onChange={(val) => {
                setTotalAreaM2(Math.round(val));
                if (imageUrl && !DEMO_FLOORPLANS.some((d) => d.imageDataUrl === imageUrl)) {
                  void runAnalysis(imageUrl, Math.round(val), propertyType, planTitle);
                }
              }}
            />
            <div className="hidden sm:flex items-center gap-1">
              {[85, 120, 160].map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => {
                    setTotalAreaM2(a);
                    if (imageUrl && !DEMO_FLOORPLANS.some((d) => d.imageDataUrl === imageUrl)) {
                      void runAnalysis(imageUrl, a, propertyType, planTitle);
                    }
                  }}
                  className="px-2 py-0.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-mono-num text-[#D1D5DB] cursor-pointer"
                >
                  {a}㎡
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Upload Dropzone OR Annotated Preview + Room Editor */}
        {!imageUrl ? (
          <div className="space-y-4">
            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFileChange(e.dataTransfer.files?.[0]);
              }}
              className="border-2 border-dashed border-white/18 hover:border-white/35 bg-white/[0.02] hover:bg-white/[0.04] rounded-2xl p-8 sm:p-10 text-center transition cursor-pointer flex flex-col items-center justify-center gap-3"
            >
              <div
                style={{ backgroundColor: `${accent}18`, borderColor: `${accent}45`, color: accent }}
                className="w-14 h-14 rounded-2xl border flex items-center justify-center"
              >
                <Upload className="w-6 h-6" />
              </div>
              <div>
                <div className="text-base font-semibold text-white">点击或拖入你的户型图 / 办公平面图</div>
                <div className="text-xs text-[#9CA3AF] mt-1">
                  支持 PNG、JPG、WebP 截图或照片 · 纯本地浏览器识别，不上传隐私图片
                </div>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => handleFileChange(e.target.files?.[0])}
              />
            </div>

            {/* Instant Try Demo Blueprints */}
            <div>
              <div className="flex items-center gap-1.5 text-xs font-medium text-[#D1D5DB] mb-2.5">
                <Sparkles style={{ color: accent }} className="w-3.5 h-3.5" />
                <span>手边没有户型图？点下面示例图立刻体验识别生成多房间 3D：</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {DEMO_FLOORPLANS.map((demo) => (
                  <button
                    key={demo.id}
                    type="button"
                    onClick={() => handleLoadDemo(demo.id)}
                    className="text-left p-3.5 rounded-2xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/12 hover:border-white/28 transition flex items-center gap-3.5 cursor-pointer group"
                  >
                    <img
                      src={demo.imageDataUrl}
                      alt={demo.title}
                      className="w-24 h-16 object-cover rounded-xl border border-white/12 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-white group-hover:text-[#00E599] transition">
                        {demo.title}
                      </div>
                      <div className="text-xs text-[#9CA3AF] mt-1 leading-snug">{demo.subtitle}</div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#9CA3AF] group-hover:text-white shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left: Annotated Floorplan Image */}
            <div className="lg:col-span-6 space-y-3">
              <div className="relative rounded-2xl overflow-hidden border border-white/15 bg-[#090B0E]">
                <img src={imageUrl} alt="上传的平面图" className="w-full h-auto block max-h-[340px] object-contain mx-auto" />
                {analyzing && (
                  <div className="absolute inset-0 bg-black/65 backdrop-blur-xs flex flex-col items-center justify-center gap-2.5">
                    <div className="w-8 h-8 rounded-full border-2 border-white/25 border-t-[#00E599] animate-spin" />
                    <div className="text-xs font-medium text-white">正在识别房间轮廓与比例...</div>
                  </div>
                )}
                {!analyzing &&
                  spaces.map((sp, idx) => {
                    if (!sp.bbox || sp.enabled === false) return null;
                    const color = BOX_COLORS[idx % BOX_COLORS.length];
                    const isHover = hoveredSpaceId === sp.id;
                    return (
                      <div
                        key={sp.id}
                        style={{
                          left: `${sp.bbox.x * 100}%`,
                          top: `${sp.bbox.y * 100}%`,
                          width: `${sp.bbox.w * 100}%`,
                          height: `${sp.bbox.h * 100}%`,
                          borderColor: color,
                          backgroundColor: isHover ? `${color}36` : `${color}1c`
                        }}
                        className="absolute border-2 rounded-lg transition pointer-events-none flex items-center justify-center"
                      >
                        <span
                          style={{ backgroundColor: 'rgba(9,11,14,0.86)', borderColor: `${color}99`, color }}
                          className="px-2 py-0.5 rounded-md border text-[11px] font-semibold shadow-md whitespace-nowrap"
                        >
                          {sp.name} · {Math.round(sp.room.L * sp.room.W)}㎡
                        </span>
                      </div>
                    );
                  })}
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[#9CA3AF] leading-relaxed">{analysisNote}</span>
                <button
                  type="button"
                  onClick={() => {
                    setImageUrl(null);
                    setSpaces([]);
                    setAnalysisNote('');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-[#E5E7EB] shrink-0 flex items-center gap-1.5 cursor-pointer"
                >
                  <FileImage className="w-3.5 h-3.5" />
                  <span>重新换图</span>
                </button>
              </div>
              {errorMsg && <div className="text-xs text-rose-400">{errorMsg}</div>}
            </div>

            {/* Right: Recognized Rooms List (Confirm / Tweak) */}
            <div className="lg:col-span-6 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-white">
                  <LayoutGrid style={{ color: accent }} className="w-4 h-4" />
                  <span>已识别 {enabledSpaces.length} 个独立空间</span>
                </div>
                <button
                  type="button"
                  onClick={handleAddExtraRoom}
                  className="text-xs px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-[#E5E7EB] flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>手动补一个房间</span>
                </button>
              </div>

              <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
                {spaces.map((sp, idx) => {
                  const color = BOX_COLORS[idx % BOX_COLORS.length];
                  const active = sp.enabled !== false;
                  return (
                    <div
                      key={sp.id}
                      onMouseEnter={() => setHoveredSpaceId(sp.id)}
                      onMouseLeave={() => setHoveredSpaceId(null)}
                      style={active ? { borderColor: `${color}55` } : undefined}
                      className={`rounded-2xl border p-3 transition space-y-2.5 ${
                        active ? 'bg-white/[0.04]' : 'bg-white/[0.01] border-white/8 opacity-55'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => updateSpace(sp.id, { enabled: !active })}
                          style={active ? { backgroundColor: color, color: '#000' } : undefined}
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 cursor-pointer ${
                            active ? 'border-transparent' : 'border-white/25 bg-transparent'
                          }`}
                        >
                          {active && <Check className="w-3.5 h-3.5" />}
                        </button>
                        <input
                          type="text"
                          value={sp.name}
                          onChange={(e) => updateSpace(sp.id, { name: e.target.value })}
                          className="flex-1 min-w-0 bg-transparent border-b border-transparent focus:border-white/30 focus:outline-none text-sm font-semibold text-white py-0.5"
                        />
                        <select
                          value={sp.sceneType}
                          onChange={(e) => changeSpaceType(sp.id, e.target.value as PersonalSpaceItem['sceneType'])}
                          className="bg-[#0B0E12] border border-white/15 rounded-lg px-2 py-1 text-xs text-[#E5E7EB] focus:outline-none"
                        >
                          {ROOM_TYPE_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9CA3AF] pl-7">
                        <div className="flex items-center gap-2">
                          <span>长</span>
                          <InlineNumberInput
                            value={sp.room.L}
                            min={3}
                            max={20}
                            step={0.1}
                            decimals={1}
                            unit="m"
                            accent={color}
                            onChange={(v) => updateSpaceDim(sp.id, 'L', v)}
                          />
                          <span>× 宽</span>
                          <InlineNumberInput
                            value={sp.room.W}
                            min={2.5}
                            max={16}
                            step={0.1}
                            decimals={1}
                            unit="m"
                            accent={color}
                            onChange={(v) => updateSpaceDim(sp.id, 'W', v)}
                          />
                          <span>× 高</span>
                          <InlineNumberInput
                            value={sp.room.H}
                            min={2.3}
                            max={5}
                            step={0.1}
                            decimals={1}
                            unit="m"
                            accent={color}
                            onChange={(v) => updateSpaceDim(sp.id, 'H', v)}
                          />
                        </div>
                        <span className="font-mono-num text-[#D1D5DB]">
                          约 {Math.round(sp.room.L * sp.room.W)}㎡
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="px-6 py-4 border-t border-white/10 bg-[#07090C] flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs text-[#9CA3AF]">
          {enabledSpaces.length > 0
            ? `将为 ${enabledSpaces.length} 个空间分别建立 3D 房间模型，并自动出好每个房间的音响方案`
            : '上传平面图或选择上方示例即可开始'}
        </span>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/14 text-xs font-medium text-[#E5E7EB] cursor-pointer"
          >
            取消
          </button>
          <button
            type="button"
            disabled={enabledSpaces.length === 0 || analyzing}
            onClick={handleConfirm}
            style={enabledSpaces.length > 0 ? { backgroundColor: accent } : undefined}
            className={`px-5 py-2.5 rounded-full text-sm font-semibold flex items-center gap-1.5 transition ${
              enabledSpaces.length > 0 && !analyzing
                ? 'text-black hover:brightness-110 cursor-pointer'
                : 'bg-white/10 text-[#6B7280] cursor-not-allowed'
            }`}
          >
            <span>生成 {enabledSpaces.length || ''} 个空间 3D 与方案</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
