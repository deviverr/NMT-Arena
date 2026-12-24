import { useState, type ComponentProps, type ReactNode } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { radius, useColors, type Colors } from "@/lib/theme";

export type IconName = ComponentProps<typeof Ionicons>["name"];

export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color?: string }) {
  const c = useColors();
  return <Ionicons name={name} size={size} color={color ?? c.fg} />;
}

type TextVariant = "title" | "h2" | "h3" | "body" | "muted" | "small" | "label" | "number";

export function Text({
  children,
  variant = "body",
  style,
  color,
  numberOfLines,
  selectable
}: {
  children: ReactNode;
  variant?: TextVariant;
  style?: StyleProp<TextStyle>;
  color?: string;
  numberOfLines?: number;
  selectable?: boolean;
}) {
  const c = useColors();
  const base: Record<TextVariant, TextStyle> = {
    title: { fontSize: 28, fontWeight: "900", color: c.fg, letterSpacing: -0.4 },
    h2: { fontSize: 20, fontWeight: "900", color: c.fg },
    h3: { fontSize: 16, fontWeight: "800", color: c.fg },
    body: { fontSize: 15, color: c.fg, lineHeight: 21 },
    muted: { fontSize: 14, color: c.muted, lineHeight: 20 },
    small: { fontSize: 12, color: c.subtle, fontWeight: "600" },
    label: { fontSize: 12, fontWeight: "900", color: c.subtle, textTransform: "uppercase", letterSpacing: 0.6 },
    number: { fontSize: 26, fontWeight: "900", color: c.fg, fontVariant: ["tabular-nums"] }
  };
  // A bigger fontSize passed via style must not inherit the variant's smaller lineHeight (clips emoji).
  const flat = StyleSheet.flatten(style) as TextStyle | undefined;
  const fit = flat?.fontSize && !flat.lineHeight ? { lineHeight: Math.round(flat.fontSize * 1.25) } : null;
  return (
    <RNText style={[base[variant], color ? { color } : null, style, fit]} numberOfLines={numberOfLines} selectable={selectable}>
      {children}
    </RNText>
  );
}

/** Scrollable screen body with pull-to-refresh and safe bottom padding. */
export function Screen({
  children,
  refreshing,
  onRefresh,
  padded = true,
  contentStyle
}: {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  padded?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={[padded && { padding: 16, gap: 14 }, { paddingBottom: insets.bottom + 32 }, contentStyle]}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} tintColor={c.accent} /> : undefined}
    >
      {children}
    </ScrollView>
  );
}

export function Card({ children, style, onPress, tone }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; tone?: "accent" | "danger" | "coin" }) {
  const c = useColors();
  const toneStyle: ViewStyle | null =
    tone === "accent" ? { backgroundColor: c.accentSoft, borderColor: c.lineStrong } : tone === "danger" ? { backgroundColor: c.dangerSoft, borderColor: c.danger } : tone === "coin" ? { backgroundColor: c.coinSoft, borderColor: c.coin } : null;
  const look = [styles.card, { backgroundColor: c.card, borderColor: c.line }, toneStyle, style];
  if (!onPress) return <View style={look}>{children}</View>;
  // The pressable itself is the card, so width / flex from `style` apply to the tappable area.
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [...look, pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] }]}>
      {children}
    </Pressable>
  );
}

export function CardTitle({ icon, children, color }: { icon: IconName; children: ReactNode; color?: string }) {
  const c = useColors();
  return (
    <View style={styles.row}>
      <Icon name={icon} size={16} color={color ?? c.accent} />
      <Text variant="label">{children}</Text>
    </View>
  );
}

export function Row({ children, style, gap = 8 }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[styles.row, { gap }, style]}>{children}</View>;
}

type ButtonVariant = "primary" | "secondary" | "danger" | "ghost" | "onBrand";

export function Button({
  title,
  onPress,
  variant = "primary",
  icon,
  busy,
  disabled,
  style,
  small
}: {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
  busy?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
}) {
  const c = useColors();
  const look = buttonLook(c, variant);
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(off), busy: Boolean(busy) }}
      disabled={off}
      onPress={() => {
        void Haptics.selectionAsync().catch(() => undefined);
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: look.bg, borderColor: look.border, opacity: off ? 0.55 : pressed ? 0.85 : 1 },
        style
      ]}
    >
      {busy ? (
        <ActivityIndicator color={look.fg} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={small ? 16 : 18} color={look.fg} /> : null}
          <RNText style={{ color: look.fg, fontWeight: "900", fontSize: small ? 14 : 16 }}>{title}</RNText>
        </>
      )}
    </Pressable>
  );
}

function buttonLook(c: Colors, variant: ButtonVariant) {
  switch (variant) {
    case "secondary":
      return { bg: c.card, fg: c.accent, border: c.accent };
    case "danger":
      return { bg: c.danger, fg: "#FFFFFF", border: c.danger };
    case "ghost":
      return { bg: "transparent", fg: c.accent, border: "transparent" };
    case "onBrand":
      return { bg: "transparent", fg: "#FFFFFF", border: "rgba(255,255,255,0.55)" };
    default:
      return { bg: c.brand, fg: c.onBrand, border: c.brand };
  }
}

export function Input(props: ComponentProps<typeof TextInput> & { label?: string; hint?: string; error?: string | null }) {
  const c = useColors();
  const { label, hint, error, style, ...rest } = props;
  return (
    <View style={{ gap: 4 }}>
      {label ? <Text variant="h3" style={{ fontSize: 14 }}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={c.subtle}
        {...rest}
        style={[styles.input, { borderColor: error ? c.danger : c.lineStrong, backgroundColor: c.card, color: c.fg }, rest.multiline && { minHeight: 90, textAlignVertical: "top", paddingTop: 12 }, style]}
      />
      {error ? <Text variant="small" color={c.danger}>{error}</Text> : hint ? <Text variant="small">{hint}</Text> : null}
    </View>
  );
}

/** Picker as a tappable field opening a bottom sheet list (RN has no native <select>). */
export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
  placeholder = "Обрати"
}: {
  label?: string;
  value: T | "";
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  placeholder?: string;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);
  return (
    <View style={{ gap: 4 }}>
      {label ? <Text variant="h3" style={{ fontSize: 14 }}>{label}</Text> : null}
      <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={[styles.input, styles.row, { borderColor: c.lineStrong, backgroundColor: c.card, justifyContent: "space-between" }]}>
        <Text color={current ? c.fg : c.subtle}>{current?.label ?? placeholder}</Text>
        <Icon name="chevron-down" size={18} color={c.subtle} />
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} />
        <View style={[styles.sheet, { backgroundColor: c.card, paddingBottom: insets.bottom + 12 }]}>
          <Text variant="h2" style={{ marginBottom: 8 }}>{label ?? placeholder}</Text>
          <ScrollView style={{ maxHeight: 420 }}>
            {options.map((o) => (
              <Pressable
                key={o.value}
                onPress={() => {
                  onChange(o.value);
                  setOpen(false);
                }}
                style={[styles.option, { borderColor: c.line, backgroundColor: o.value === value ? c.accentSoft : "transparent" }]}
              >
                <Text style={{ flex: 1 }}>{o.label}</Text>
                {o.value === value ? <Icon name="checkmark" color={c.accent} /> : null}
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

export function Checkbox({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={() => onChange(!checked)} style={[styles.row, { alignItems: "flex-start", gap: 10 }]}>
      <View style={[styles.checkbox, { borderColor: checked ? c.brand : c.lineStrong, backgroundColor: checked ? c.brand : c.card }]}>
        {checked ? <Ionicons name="checkmark" size={16} color="#fff" /> : null}
      </View>
      <View style={{ flex: 1 }}>{typeof children === "string" ? <Text>{children}</Text> : children}</View>
    </Pressable>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  const c = useColors();
  return (
    <View style={[styles.segmented, { backgroundColor: c.inset }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} style={[styles.segment, on && { backgroundColor: c.card }]}>
            <RNText style={{ fontWeight: "900", color: on ? c.accent : c.subtle }}>{o.label}</RNText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function ProgressBar({ percent, color, track, height = 10 }: { percent: number; color?: string; track?: string; height?: number }) {
  const c = useColors();
  const p = Math.max(0, Math.min(100, percent));
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(p) }} style={{ height, borderRadius: height, backgroundColor: track ?? c.accentSoft, overflow: "hidden" }}>
      <View style={{ width: `${Math.max(3, p)}%`, height: "100%", borderRadius: height, backgroundColor: color ?? c.brand }} />
    </View>
  );
}

export function Chip({ label, color, bg, onPress, active }: { label: string; color?: string; bg?: string; onPress?: () => void; active?: boolean }) {
  const c = useColors();
  const content = (
    <View style={[styles.chip, { backgroundColor: bg ?? (active ? c.brand : c.accentSoft) }]}>
      <RNText style={{ color: color ?? (active ? "#fff" : c.accentSoftFg), fontWeight: "800", fontSize: 13 }}>{label}</RNText>
    </View>
  );
  return onPress ? <Pressable onPress={onPress}>{content}</Pressable> : content;
}

export function Stat({ label, value }: { label: string; value: string | number }) {
  const c = useColors();
  return (
    <View style={[styles.stat, { backgroundColor: c.card, borderColor: c.line }]}>
      <Text variant="number">{value}</Text>
      <Text variant="muted">{label}</Text>
    </View>
  );
}

export function ListItem({
  title,
  subtitle,
  left,
  right,
  onPress,
  chevron
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  left?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable disabled={!onPress} onPress={onPress} style={({ pressed }) => [styles.listItem, { backgroundColor: pressed ? c.inset : c.card, borderColor: c.line }]}>
      {left}
      <View style={{ flex: 1, minWidth: 0 }}>
        {typeof title === "string" ? <Text variant="h3" numberOfLines={1}>{title}</Text> : title}
        {subtitle ? typeof subtitle === "string" ? <Text variant="small" numberOfLines={2}>{subtitle}</Text> : subtitle : null}
      </View>
      {right}
      {chevron ? <Icon name="chevron-forward" size={18} color={c.subtle} /> : null}
    </Pressable>
  );
}

export function Loading() {
  const c = useColors();
  return (
    <View style={[styles.center, { backgroundColor: c.bg }]}>
      <ActivityIndicator size="large" color={c.accent} />
    </View>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const c = useColors();
  return (
    <Card tone="danger" style={{ gap: 10 }}>
      <Text color={c.danger} style={{ fontWeight: "800" }}>{message}</Text>
      {onRetry ? <Button title="Спробувати ще" variant="secondary" small onPress={onRetry} /> : null}
    </Card>
  );
}

export function Notice({ message, tone = "accent" }: { message: string; tone?: "accent" | "danger" }) {
  const c = useColors();
  return <Text color={tone === "danger" ? c.danger : c.accent} style={{ fontWeight: "800" }}>{message}</Text>;
}

export function Empty({ icon = "sparkles-outline", title, body, action }: { icon?: IconName; title: string; body?: string; action?: ReactNode }) {
  const c = useColors();
  return (
    <Card style={{ alignItems: "center", gap: 8, paddingVertical: 28 }}>
      <Icon name={icon} size={36} color={c.accent} />
      <Text variant="h3" style={{ textAlign: "center" }}>{title}</Text>
      {body ? <Text variant="muted" style={{ textAlign: "center" }}>{body}</Text> : null}
      {action}
    </Card>
  );
}

export function Avatar({ name, uri, size = 44, frame }: { name: string; uri?: string | null; size?: number; frame?: string | null }) {
  const c = useColors();
  const pad = frame ? Math.max(3, Math.round(size * 0.08)) : 0;
  const frameColor = frame && /^#|^rgb/.test(frame) ? frame : frame ? c.coin : undefined;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, padding: pad, backgroundColor: frameColor }}>
      <View style={[styles.center, { flex: 1, borderRadius: size, backgroundColor: c.brand, overflow: "hidden" }]}>
        {uri ? (
          <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" />
        ) : (
          <RNText style={{ color: "#fff", fontWeight: "900", fontSize: size * 0.34 }}>{name.slice(0, 2).toUpperCase()}</RNText>
        )}
      </View>
    </View>
  );
}

export const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: 1, padding: 16, gap: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  button: { minHeight: 48, borderRadius: radius.md, borderWidth: 2, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  buttonSmall: { minHeight: 38, paddingHorizontal: 12, borderRadius: radius.sm },
  input: { minHeight: 48, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: 14, fontSize: 16 },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)" },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16 },
  option: { flexDirection: "row", alignItems: "center", paddingVertical: 14, paddingHorizontal: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderRadius: 8 },
  checkbox: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, alignItems: "center", justifyContent: "center", marginTop: 1 },
  segmented: { flexDirection: "row", borderRadius: radius.md, padding: 4, gap: 4 },
  segment: { flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: radius.sm },
  chip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, alignSelf: "flex-start" },
  stat: { flex: 1, minWidth: "45%", borderRadius: radius.lg, borderWidth: 1, padding: 14 },
  listItem: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: radius.md, borderWidth: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" }
});
