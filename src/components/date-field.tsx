import { Font } from '@/constants/theme';
import { useTheme } from '@/store/theme';

type DateFieldProps = {
  value: string;
  min?: string;
  max?: string;
  onChange: (date: string) => void;
};

/** The browser's own date picker. Typed dates can still be out of range, so check before saving. */
export function DateField({ value, min, max, onChange }: DateFieldProps) {
  const { scheme, colors } = useTheme();
  return (
    <input
      type="date"
      aria-label="Date"
      value={value}
      min={min}
      max={max}
      onChange={(event) => event.target.value && onChange(event.target.value)}
      style={{
        colorScheme: scheme,
        color: colors.text,
        background: colors.control,
        border: 0,
        borderRadius: 18,
        height: 36,
        padding: '0 14px',
        // Safari zooms the page in when a field's text is smaller than 16px.
        font: `16px ${Font.medium}`,
      }}
    />
  );
}
