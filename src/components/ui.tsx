import { SymbolView } from 'expo-symbols';
import type { ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { getCategory, type SymbolName } from '@/constants/categories';
import { Font, Radius, Space, type Colors } from '@/constants/theme';
import { splitMoney } from '@/lib/money';
import { useTheme } from '@/store/theme';

const textStyles = StyleSheet.create({
  title: { fontFamily: Font.bold, fontSize: 28, lineHeight: 34, letterSpacing: -0.6 },
  heading: { fontFamily: Font.semibold, fontSize: 17, lineHeight: 22, letterSpacing: -0.2 },
  body: { fontFamily: Font.medium, fontSize: 16, lineHeight: 22, letterSpacing: -0.2 },
  small: { fontFamily: Font.regular, fontSize: 14, lineHeight: 19 },
  label: { fontFamily: Font.medium, fontSize: 13, lineHeight: 17 },
});

type TxtProps = TextProps & {
  variant?: keyof typeof textStyles;
  color?: keyof Colors;
};

export function Txt({ variant = 'body', color = 'text', style, ...props }: TxtProps) {
  const { colors } = useTheme();
  return <Text {...props} style={[textStyles[variant], { color: colors[color] }, style]} />;
}

/** The big balance-style figure, with smaller decimals. */
export function HeroAmount({ value, size = 48 }: { value: string; size?: number }) {
  const { colors } = useTheme();
  const { main, decimals, suffix } = splitMoney(value);
  const small: TextStyle = { fontSize: size * 0.58 };
  return (
    <Text
      accessibilityLabel={value}
      numberOfLines={1}
      adjustsFontSizeToFit
      maxFontSizeMultiplier={1.3}
      style={{
        color: colors.text,
        fontFamily: Font.bold,
        fontSize: size,
        lineHeight: size * 1.2,
        letterSpacing: -size * 0.03,
      }}>
      {main}
      <Text style={small}>
        {decimals}
        {suffix}
      </Text>
    </Text>
  );
}

export function Icon({
  name,
  size = 22,
  color = 'text',
}: {
  name: SymbolName;
  size?: number;
  color?: keyof Colors;
}) {
  const { colors } = useTheme();
  return <SymbolView name={name} size={size} tintColor={colors[color]} />;
}

export function CategoryIcon({ category, size = 40 }: { category: string; size?: number }) {
  const { scheme } = useTheme();
  const { icon, color } = getCategory(category);
  return (
    <View
      style={[
        styles.center,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: color[scheme] },
      ]}>
      <SymbolView name={icon} size={size * 0.5} tintColor="#FFFFFF" />
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return <View style={[styles.card, { backgroundColor: colors.card }, style]}>{children}</View>;
}

type ButtonProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'primary' | 'plain' | 'danger';
};

export function Button({ label, onPress, disabled, tone = 'primary' }: ButtonProps) {
  const { colors } = useTheme();
  const primary = tone === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        primary && { backgroundColor: disabled ? colors.control : colors.accent },
        pressed && styles.dimmed,
      ]}>
      <Txt
        variant="heading"
        color={
          disabled ? 'textSecondary' : primary ? 'onAccent' : tone === 'danger' ? 'danger' : 'text'
        }>
        {label}
      </Txt>
    </Pressable>
  );
}

/** Round icon button; with a caption it is one of the actions under the balance. */
export function RoundButton({
  icon,
  label,
  onPress,
  caption = false,
  background = 'control',
  color = 'text',
}: {
  icon: SymbolName;
  label: string;
  onPress: () => void;
  caption?: boolean;
  background?: keyof Colors;
  color?: keyof Colors;
}) {
  const { colors } = useTheme();
  const size = caption ? 52 : 44;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [caption && styles.action, pressed && styles.dimmed]}>
      <View
        style={[
          styles.center,
          { width: size, height: size, borderRadius: size / 2 },
          { backgroundColor: colors[background] },
        ]}>
        <Icon name={icon} color={color} size={caption ? 24 : 22} />
      </View>
      {caption && <Txt variant="label">{label}</Txt>}
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      hitSlop={{ top: 4, bottom: 4 }}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: selected ? colors.accent : colors.control },
        pressed && styles.dimmed,
      ]}>
      <Txt variant="label" color={selected ? 'onAccent' : 'text'}>
        {label}
      </Txt>
    </Pressable>
  );
}

/** Settings-style row. */
export function Row({
  icon,
  label,
  value,
  onPress,
  selected,
}: {
  icon?: SymbolName;
  label: string;
  value?: string;
  onPress: () => void;
  selected?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={selected === undefined ? undefined : { selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.pressed }]}>
      {icon && <Icon name={icon} color="accent" />}
      <Txt style={styles.fill}>{label}</Txt>
      {value !== undefined && <Txt color="textSecondary">{value}</Txt>}
      {selected && (
        <Icon name={{ ios: 'checkmark', android: 'check', web: 'check' }} color="accent" />
      )}
    </Pressable>
  );
}

/** Two or three choices where exactly one is always picked. */
export function Segments<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      style={[styles.segments, { backgroundColor: colors.control }]}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={option.label}
            onPress={() => onChange(option.value)}
            style={[styles.segment, selected && { backgroundColor: colors.accent }]}>
            <Txt variant="label" color={selected ? 'onAccent' : 'text'}>
              {option.label}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

export function EmptyState({ title, message }: { title: string; message: string }) {
  return (
    <View style={styles.empty}>
      <Txt variant="heading">{title}</Txt>
      <Txt variant="small" color="textSecondary" style={styles.centerText}>
        {message}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  centerText: { textAlign: 'center' },
  dimmed: { opacity: 0.6 },
  card: { borderRadius: Radius.card, padding: Space.lg, overflow: 'hidden' },
  button: {
    minHeight: 54,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Space.xl,
  },
  action: { alignItems: 'center', gap: Space.sm, minWidth: 76 },
  chip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: Space.lg,
    borderRadius: Radius.pill,
  },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    paddingHorizontal: Space.lg,
  },
  segments: { flexDirection: 'row', borderRadius: Radius.pill, padding: Space.xs },
  segment: {
    flex: 1,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
  },
  empty: { alignItems: 'center', gap: Space.xs, padding: Space.xl },
});
