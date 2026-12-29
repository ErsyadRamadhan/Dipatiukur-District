import type { ReactNode, SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';

export interface KbdProps {
  children: ReactNode;
  className?: string;
}

export function Kbd({ children, className = '' }: KbdProps) {
  return (
    <kbd
      className={`inline-flex items-center justify-center whitespace-nowrap shrink-0 px-1.5 h-[19px] text-[10px] leading-none font-semibold app-mono rounded-[2px] bg-white border border-[#A5C3E8] border-b-[2.5px] border-b-wayfinding text-print shadow-[0_1px_1px_rgba(10,29,61,0.08)] ${className}`.trim()}
    >
      {children}
    </kbd>
  );
}

export interface StatusBadgeProps {
  children: ReactNode;
  tone?: 'neutral' | 'info' | 'success' | 'warning' | 'danger';
  className?: string;
}

const BADGE_TONES: Record<NonNullable<StatusBadgeProps['tone']>, string> = {
  neutral: 'bg-newsprint border-rule text-copy',
  info: 'bg-mist border-rule text-wayfinding',
  success: 'bg-[#ECFDF5] border-[#6EE7B7] text-[#047857]',
  warning: 'bg-[#FFFBEB] border-[#FCD34D] text-[#B45309]',
  danger: 'bg-[#FEF2F2] border-[#FCA5A5] text-[#B91C1C]',
};

export function StatusBadge({ children, tone = 'neutral', className = '' }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 text-[10px] leading-tight font-semibold app-mono rounded-[2px] border ${BADGE_TONES[tone]} ${className}`.trim()}
    >
      {children}
    </span>
  );
}

export interface ToggleSwitchProps {
  checked: boolean;
  onChange: () => void;
  ariaLabel?: string;
  dataTestId?: string;
  tone?: 'primary' | 'success' | 'danger';
  size?: 'sm' | 'md';
}

export function ToggleSwitch({
  checked,
  onChange,
  ariaLabel,
  dataTestId,
  tone = 'success',
  size = 'md',
}: ToggleSwitchProps) {
  const activeBg =
    tone === 'danger'
      ? 'bg-[#DC2626] border-[#991B1B]'
      : tone === 'primary'
        ? 'bg-wayfinding border-pressed'
        : 'bg-[#059669] border-[#047857]';

  const trackSize = size === 'sm' ? 'w-7 h-4' : 'w-8 h-[18px]';
  const thumbSize = size === 'sm' ? 'size-2.5' : 'size-3';
  const thumbShift =
    size === 'sm'
      ? checked
        ? 'translate-x-3.5'
        : 'translate-x-0.5'
      : checked
        ? 'translate-x-4'
        : 'translate-x-0.5';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      data-testid={dataTestId}
      onClick={onChange}
      className={`relative inline-flex items-center shrink-0 rounded-[2px] cursor-pointer border transition-colors duration-120 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wayfinding focus-visible:ring-offset-1 focus-visible:ring-offset-white ${trackSize} ${
        checked ? activeBg : 'bg-rule border-[#9BBCE8]'
      }`}
    >
      <span
        className={`pointer-events-none inline-block rounded-[1px] bg-white shadow-sm transition-transform duration-120 ease-out ${thumbSize} ${thumbShift}`}
      />
    </button>
  );
}

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
}

export interface SegmentedControlProps<T extends string | number> {
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (value: T) => void;
  ariaLabel?: string;
  tone?: 'light' | 'dark';
}

export function SegmentedControl<T extends string | number>({
  value,
  options,
  onChange,
  ariaLabel,
  tone = 'light',
}: SegmentedControlProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="du-segment"
      data-tone={tone}
      onKeyDown={event => {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
        if (!step) return;
        event.preventDefault();
        const current = options.findIndex(option => option.value === value);
        const next = (current + step + options.length) % options.length;
        event.currentTarget.querySelectorAll('button')[next].focus();
        onChange(options[next].value);
      }}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.value)}
            tabIndex={active ? 0 : -1}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export interface SelectFieldProps
  extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  size?: 'sm' | 'md';
}

export function SelectField({ size = 'md', className = '', children, ...props }: SelectFieldProps) {
  const heightCls = size === 'sm' ? 'h-7 pl-2.5 pr-7 text-[11.5px]' : 'h-8.5 pl-3 pr-8 text-[12px]';
  return (
    <div className="relative w-full">
      <select
        className={`app-select w-full appearance-none rounded-[2px] bg-white hover:bg-newsprint border border-rule hover:border-wayfinding text-print cursor-pointer transition-[background-color,border-color] duration-120 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wayfinding focus-visible:border-wayfinding disabled:opacity-45 disabled:cursor-not-allowed ${heightCls} ${className}`.trim()}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className="w-3.5 h-3.5 text-copy pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
        aria-hidden="true"
      />
    </div>
  );
}

export interface SliderFieldProps {
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
  rightSlot?: ReactNode;
  dataTestId?: string;
  tone?: 'light' | 'dark';
}

export function SliderField({
  label,
  valueLabel,
  min,
  max,
  step,
  value,
  onChange,
  rightSlot,
  dataTestId,
  tone = 'light',
}: SliderFieldProps) {
  const isDark = tone === 'dark';
  return (
    <div className="du-slider block space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className={`text-[12px] font-medium ${isDark ? 'text-[#e2e8f0]' : 'text-print'}`}>
          {label}
        </span>
        <div className="flex items-center gap-2">
          {rightSlot}
          <span
            className={`text-[11px] app-mono font-bold tabular-nums ${
              isDark ? 'text-traffic' : 'text-wayfinding'
            }`}
          >
            {valueLabel}
          </span>
        </div>
      </div>
      <input
        type="range"
        aria-label={label}
        aria-valuetext={valueLabel}
        min={min}
        max={max}
        step={step}
        value={value}
        data-testid={dataTestId}
        onChange={(e) => onChange(Number(e.target.value))}
        className={
          isDark
            ? 'w-full h-1.5 rounded-[1px] bg-white/12 accent-traffic cursor-pointer'
            : 'app-slider'
        }
      />
    </div>
  );
}
