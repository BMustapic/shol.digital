import { useState } from 'react';

import { Font } from '@/constants/theme';
import { useLanguage } from '@/store/language';
import { useTheme } from '@/store/theme';

type DateFieldProps = {
  value: string;
  min?: string;
  max?: string;
  onChange: (date: string) => void;
};

/**
 * The browser's own date picker. The browser writes dates in its own language's format and a page
 * can't change that, so the field is invisible and lies over a date we write ourselves.
 */
export function DateField({ value, min, max, onChange }: DateFieldProps) {
  const language = useLanguage();
  const { scheme, colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <span
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        color: colors.text,
        background: colors.control,
        borderRadius: 18,
        outline: focused ? `2px solid ${colors.accent}` : 'none',
        height: 36,
        padding: '0 14px',
        font: `16px ${Font.medium}`,
      }}>
      <span aria-hidden>{language.numericDate(value)}</span>
      <input
        type="date"
        aria-label={language.entry.date}
        value={value}
        min={min}
        max={max}
        onChange={(event) => event.target.value && onChange(event.target.value)}
        // Without this, only the small calendar icon opens the picker on a computer.
        onClick={(event) => event.currentTarget.showPicker?.()}
        // Typed digits would land unseen in the browser's order, such as month first.
        onKeyDown={(event) => {
          const shortcut = event.ctrlKey || event.metaKey || event.altKey;
          if (!shortcut && /^(\d|Backspace|Delete)$/.test(event.key)) event.preventDefault();
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={{
          colorScheme: scheme,
          position: 'absolute',
          inset: 0,
          boxSizing: 'border-box',
          width: '100%',
          height: '100%',
          opacity: 0,
          cursor: 'pointer',
          // Safari zooms the page in when a field's text is smaller than 16px.
          fontSize: 16,
        }}
      />
    </span>
  );
}
