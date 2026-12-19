import React from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
} from 'lucide-react';
import {
  FontFamilyOption,
  FontWeightOption,
  HorizontalAlignOption,
  SubtitleStyle,
  SubtitleTemplate,
  TemplateId,
  TextTransformOption,
} from '../types';
import { hexToRgba } from '../utils/canvasRenderer';
import { SUBTITLE_FONTS, SUBTITLE_TEMPLATES } from '../utils/templates';

interface StyleInspectorProps {
  activeTemplateId: TemplateId | null;
  style: SubtitleStyle;
  onApplyTemplate: (template: SubtitleTemplate) => void;
  onChangeStyle: (patch: Partial<SubtitleStyle>) => void;
}

const WEIGHT_OPTIONS: { value: FontWeightOption; label: string }[] = [
  { value: 400, label: 'Regular' },
  { value: 700, label: 'Bold' },
  { value: 800, label: 'Extra Bold' },
];

const TRANSFORM_OPTIONS: { value: TextTransformOption; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'uppercase', label: 'UPPER' },
  { value: 'lowercase', label: 'lower' },
];

const ALIGN_OPTIONS: { value: HorizontalAlignOption; label: string; icon: React.ReactNode }[] = [
  { value: 'left', label: 'Align left', icon: <AlignLeft className="h-3.5 w-3.5" /> },
  { value: 'center', label: 'Align center', icon: <AlignCenter className="h-3.5 w-3.5" /> },
  { value: 'right', label: 'Align right', icon: <AlignRight className="h-3.5 w-3.5" /> },
];

export const StyleInspector: React.FC<StyleInspectorProps> = ({
  activeTemplateId,
  style,
  onApplyTemplate,
  onChangeStyle,
}) => {
  return (
    <aside
      aria-label="Styling and Templates"
      className="w-full lg:w-[320px] shrink-0 h-full border-l border-[#20252E] bg-[#12151A] flex flex-col min-h-0"
    >
      <div className="px-4 py-3 border-b border-[#20252E] shrink-0">
        <h2 className="text-sm font-semibold text-[#F3F5F8]">Style & Templates</h2>
      </div>

      <div className="flex-1 overflow-y-auto studio-scroll p-4 space-y-6 min-h-0">
        {/* Preset Templates */}
        <section className="space-y-2.5">
          <div className="text-xs font-semibold text-[#CBD5E1]">Preset Templates</div>
          <div className="grid grid-cols-1 gap-2">
            {SUBTITLE_TEMPLATES.map((template) => {
              const isSelected = activeTemplateId === template.id;
              const ts = template.style;
              return (
                <button
                  key={template.id}
                  type="button"
                  onClick={() => onApplyTemplate(template)}
                  aria-pressed={isSelected}
                  className={`w-full text-left rounded-xl border p-2.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A00D] ${
                    isSelected
                      ? 'bg-[#1A1F28] border-[#E5A00D]'
                      : 'bg-[#161920] border-[#232934] hover:border-[#343E50]'
                  }`}
                >
                  {/* Visual style swatch */}
                  <div className="h-9 rounded-md bg-gradient-to-r from-[#1A202B] via-[#13171F] to-[#1A202B] flex items-center justify-center px-2 overflow-hidden mb-2 border border-[#222833]">
                    <span
                      style={{
                        fontFamily: `"${ts.fontFamily}", sans-serif`,
                        fontWeight: ts.fontWeight,
                        textTransform: ts.textTransform,
                        letterSpacing: `${Math.min(2, ts.letterSpacing)}px`,
                        color: ts.textColor,
                        backgroundColor:
                          ts.bgOpacity > 0.05
                            ? hexToRgba(ts.bgColor, ts.bgOpacity)
                            : 'transparent',
                        padding: ts.bgOpacity > 0.05 ? '2px 8px' : '0px',
                        borderRadius: ts.bgOpacity > 0.05 ? `${Math.min(8, ts.bgRadius)}px` : '0px',
                        textShadow:
                          ts.strokeWidth > 0
                            ? `-1px -1px 0 ${ts.strokeColor}, 1px -1px 0 ${ts.strokeColor}, -1px 1px 0 ${ts.strokeColor}, 1px 1px 0 ${ts.strokeColor}`
                            : ts.dropShadow
                            ? '0 2px 6px rgba(0,0,0,0.85)'
                            : 'none',
                      }}
                      className="text-[12px] leading-none truncate"
                    >
                      {template.previewText}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#F1F5F9]">{template.name}</span>
                    {isSelected && (
                      <span className="text-[10px] font-medium text-[#E5A00D]">Active</span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#7D8799] mt-0.5 leading-snug">
                    {template.description}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Typography */}
        <section className="space-y-3.5 border-t border-[#20252E] pt-5">
          <div className="text-xs font-semibold text-[#CBD5E1]">Typography</div>

          <label className="block space-y-1.5">
            <span className="text-xs text-[#94A0B2]">Font Family</span>
            <select
              value={style.fontFamily}
              onChange={(e) => onChangeStyle({ fontFamily: e.target.value as FontFamilyOption })}
              aria-label="Font Family"
              className="w-full h-9 px-2.5 rounded-lg bg-[#0D1015] border border-[#252B36] focus:border-[#E5A00D] text-xs text-[#E6EAF0] outline-none cursor-pointer"
            >
              {SUBTITLE_FONTS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label} — {f.category}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#94A0B2]">Font Size</span>
              <span className="font-mono-tabular text-[#E6EAF0]">{style.fontSize}px</span>
            </div>
            <input
              type="range"
              min={16}
              max={72}
              step={1}
              value={style.fontSize}
              onChange={(e) => onChangeStyle({ fontSize: Number(e.target.value) })}
              aria-label="Font size"
              className="studio-range"
            />
          </label>

          <div className="space-y-1.5">
            <span className="text-xs text-[#94A0B2]">Font Weight</span>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0D1015] border border-[#222833]">
              {WEIGHT_OPTIONS.map((w) => (
                <button
                  key={w.value}
                  type="button"
                  onClick={() => onChangeStyle({ fontWeight: w.value })}
                  className={`py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    style.fontWeight === w.value
                      ? 'bg-[#222834] text-[#F8FAFC]'
                      : 'text-[#7D8799] hover:text-[#CBD5E1]'
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs text-[#94A0B2]">Text Transform</span>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0D1015] border border-[#222833]">
              {TRANSFORM_OPTIONS.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => onChangeStyle({ textTransform: t.value })}
                  className={`py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    style.textTransform === t.value
                      ? 'bg-[#222834] text-[#F8FAFC]'
                      : 'text-[#7D8799] hover:text-[#CBD5E1]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Spacing & Position */}
        <section className="space-y-3.5 border-t border-[#20252E] pt-5">
          <div className="text-xs font-semibold text-[#CBD5E1]">Spacing & Position</div>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#94A0B2]">Letter Spacing</span>
              <span className="font-mono-tabular text-[#E6EAF0]">
                {style.letterSpacing.toFixed(1)}px
              </span>
            </div>
            <input
              type="range"
              min={-2}
              max={10}
              step={0.1}
              value={style.letterSpacing}
              onChange={(e) => onChangeStyle({ letterSpacing: Number(e.target.value) })}
              aria-label="Letter spacing"
              className="studio-range"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#94A0B2]">Line Height</span>
              <span className="font-mono-tabular text-[#E6EAF0]">
                {style.lineHeight.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={1.0}
              max={1.8}
              step={0.02}
              value={style.lineHeight}
              onChange={(e) => onChangeStyle({ lineHeight: Number(e.target.value) })}
              aria-label="Line height"
              className="studio-range"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#94A0B2]">Vertical Position</span>
              <span className="font-mono-tabular text-[#E6EAF0]">
                {style.verticalPosition}%
              </span>
            </div>
            <input
              type="range"
              min={8}
              max={92}
              step={1}
              value={style.verticalPosition}
              onChange={(e) => onChangeStyle({ verticalPosition: Number(e.target.value) })}
              aria-label="Vertical position"
              className="studio-range"
            />
          </label>

          <div className="space-y-1.5">
            <span className="text-xs text-[#94A0B2]">Alignment</span>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0D1015] border border-[#222833]">
              {ALIGN_OPTIONS.map((a) => (
                <button
                  key={a.value}
                  type="button"
                  aria-label={a.label}
                  onClick={() => onChangeStyle({ horizontalAlign: a.value })}
                  className={`py-1.5 flex items-center justify-center rounded-md transition-colors cursor-pointer ${
                    style.horizontalAlign === a.value
                      ? 'bg-[#222834] text-[#F8FAFC]'
                      : 'text-[#7D8799] hover:text-[#CBD5E1]'
                  }`}
                >
                  {a.icon}
                </button>
              ))}
            </div>
          </div>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#94A0B2]">Max Width</span>
              <span className="font-mono-tabular text-[#E6EAF0]">{style.maxWidth}%</span>
            </div>
            <input
              type="range"
              min={40}
              max={95}
              step={1}
              value={style.maxWidth}
              onChange={(e) => onChangeStyle({ maxWidth: Number(e.target.value) })}
              aria-label="Max width"
              className="studio-range"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#94A0B2]">Box Padding</span>
              <span className="font-mono-tabular text-[#E6EAF0]">{style.paddingX}px</span>
            </div>
            <input
              type="range"
              min={0}
              max={40}
              step={1}
              value={style.paddingX}
              onChange={(e) =>
                onChangeStyle({
                  paddingX: Number(e.target.value),
                  paddingY: Math.round(Number(e.target.value) * 0.5),
                })
              }
              aria-label="Box padding"
              className="studio-range"
            />
          </label>
        </section>

        {/* Colors & Effects */}
        <section className="space-y-3.5 border-t border-[#20252E] pt-5 pb-4">
          <div className="text-xs font-semibold text-[#CBD5E1]">Colors & Effects</div>

          <div className="grid grid-cols-3 gap-2.5">
            <label className="block space-y-1.5">
              <span className="text-[11px] text-[#94A0B2]">Text</span>
              <input
                type="color"
                value={style.textColor}
                onChange={(e) => onChangeStyle({ textColor: e.target.value })}
                aria-label="Text color"
                className="studio-color w-full h-8"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-[11px] text-[#94A0B2]">Stroke</span>
              <input
                type="color"
                value={style.strokeColor}
                onChange={(e) => onChangeStyle({ strokeColor: e.target.value })}
                aria-label="Outline stroke color"
                className="studio-color w-full h-8"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-[11px] text-[#94A0B2]">Box</span>
              <input
                type="color"
                value={style.bgColor}
                onChange={(e) => onChangeStyle({ bgColor: e.target.value })}
                aria-label="Background box color"
                className="studio-color w-full h-8"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#94A0B2]">Outline Thickness</span>
              <span className="font-mono-tabular text-[#E6EAF0]">
                {style.strokeWidth.toFixed(1)}px
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={12}
              step={0.5}
              value={style.strokeWidth}
              onChange={(e) => onChangeStyle({ strokeWidth: Number(e.target.value) })}
              aria-label="Outline thickness"
              className="studio-range"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#94A0B2]">Box Opacity</span>
              <span className="font-mono-tabular text-[#E6EAF0]">
                {Math.round(style.bgOpacity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={style.bgOpacity}
              onChange={(e) => onChangeStyle({ bgOpacity: Number(e.target.value) })}
              aria-label="Background box opacity"
              className="studio-range"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#94A0B2]">Corner Radius</span>
              <span className="font-mono-tabular text-[#E6EAF0]">{style.bgRadius}px</span>
            </div>
            <input
              type="range"
              min={0}
              max={28}
              step={1}
              value={style.bgRadius}
              onChange={(e) => onChangeStyle({ bgRadius: Number(e.target.value) })}
              aria-label="Background corner radius"
              className="studio-range"
            />
          </label>

          <div className="flex items-center justify-between pt-1">
            <label htmlFor="drop-shadow-toggle" className="text-xs text-[#CBD5E1] cursor-pointer">
              Drop Shadow
            </label>
            <input
              id="drop-shadow-toggle"
              type="checkbox"
              checked={style.dropShadow}
              onChange={(e) => onChangeStyle({ dropShadow: e.target.checked })}
              className="h-4 w-4 accent-[#E5A00D] cursor-pointer rounded"
            />
          </div>

          <div className="flex items-center justify-between pt-0.5">
            <label
              htmlFor="word-highlight-toggle"
              className="text-xs text-[#CBD5E1] cursor-pointer"
            >
              Active Word Pop
            </label>
            <div className="flex items-center gap-2">
              {style.wordHighlight && (
                <input
                  type="color"
                  value={style.highlightColor}
                  onChange={(e) => onChangeStyle({ highlightColor: e.target.value })}
                  aria-label="Active word highlight color"
                  className="studio-color w-7 h-6"
                />
              )}
              <input
                id="word-highlight-toggle"
                type="checkbox"
                checked={style.wordHighlight}
                onChange={(e) => onChangeStyle({ wordHighlight: e.target.checked })}
                className="h-4 w-4 accent-[#E5A00D] cursor-pointer rounded"
              />
            </div>
          </div>
        </section>
      </div>
    </aside>
  );
};
