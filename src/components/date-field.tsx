import { Font } from '@/constants/theme';
import { useTheme } from '@/store/theme';

type DateFieldProps = { value: string; today: string; onChange: (date: string) => void };

/** The browser's own date picker. Future days are off. */
export function DateField({ value, today, onChange }: DateFieldProps) {
  const { scheme, colors } = useTheme();
  return (
    <input
      type="date"
      aria-label="Date"
      value={value}
      max={today}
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
