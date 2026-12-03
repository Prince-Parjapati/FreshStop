import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Platform, Pressable, StatusBar, ScrollView, ScrollViewProps, Text, TextInput, View, ViewStyle, TextInputProps, StyleProp } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { evaluateMath, formatINR } from '@mandimart/shared';
import { useTheme } from './theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

/** Height of the on-screen keyboard that overlaps the bottom of the referenced view (0 when hidden). Works with or without Android edge-to-edge. */
export function useKeyboardInset(ref: React.RefObject<View | null>): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const ios = Platform.OS === 'ios'; const timers: ReturnType<typeof setTimeout>[] = [];
    const show = Keyboard.addListener(ios ? 'keyboardWillChangeFrame' : 'keyboardDidShow', (e) => {
      const top = e.endCoordinates.screenY;
      if (e.endCoordinates.height <= 0 || top >= 9000) { setInset(0); return; }
      // Re-measure as the window may resize/pan after the keyboard appears (Android adjustResize); only the overlap that remains is padded.
      timers.forEach(clearTimeout); timers.length = 0;
      for (const ms of [0, 250, 600]) timers.push(setTimeout(() => ref.current?.measureInWindow((_x, y, _w, h) => setInset(Math.max(0, Math.round(y + h - top)))), ms));
    });
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => { timers.forEach(clearTimeout); setInset(0); });
    return () => { timers.forEach(clearTimeout); show.remove(); hide.remove(); };
  }, []);
  return inset;
}
/** Safe top inset; falls back to the Android status-bar height when the OS reports 0 (edge-to-edge). */
export const useTopInset = () => { const ins = useSafeAreaInsets(); return Math.max(ins.top, Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0); };
/** Page container. `top` adds the status-bar/notch inset for screens without a native header. Lifts content above the keyboard. */
export const Screen = ({ children, style, top }: { children: React.ReactNode; style?: ViewStyle; top?: boolean }) => {
  const { c } = useTheme(); const insTop = useTopInset();
  const ref = useRef<View>(null); const kb = useKeyboardInset(ref);
  const { paddingTop: _ignored, ...rest } = (style ?? {}) as ViewStyle;
  return <View ref={ref} collapsable={false} style={[{ flex: 1, backgroundColor: c.bg, paddingHorizontal: 16, paddingTop: top ? insTop + 12 : 12 }, rest, kb ? { paddingBottom: kb } : null]}>{children}</View>;
};
const ScrollCtx = React.createContext<{ ref: React.RefObject<ScrollView | null>; y: React.MutableRefObject<number> } | null>(null);
/** ScrollView that keeps the focused field visible above the keyboard (use instead of ScrollView on screens with inputs). */
export const KScroll = ({ onScroll, children, ...p }: ScrollViewProps) => {
  const ref = useRef<ScrollView>(null); const y = useRef(0);
  return (
    <ScrollCtx.Provider value={{ ref, y }}>
      <ScrollView ref={ref} keyboardShouldPersistTaps="handled" scrollEventThrottle={16} {...p} onScroll={(e) => { y.current = e.nativeEvent.contentOffset.y; onScroll?.(e); }}>{children}</ScrollView>
    </ScrollCtx.Provider>
  );
};
/** Soft elevated surface (no hard border). */
export const Card = ({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) => {
  const { c, radius, shadow } = useTheme();
  return <View style={[{ backgroundColor: c.surface, borderRadius: radius.lg, padding: 16, ...shadow }, style]}>{children}</View>;
};
export const T = ({ children, size = 'md', bold, muted, color, center, numberOfLines }: { children: React.ReactNode; size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'xxl'; bold?: boolean; muted?: boolean; color?: string; center?: boolean; numberOfLines?: number }) => {
  const { c, fontSize } = useTheme();
  return <Text numberOfLines={numberOfLines} style={{ fontSize: fontSize[size], color: color ?? (muted ? c.muted : c.text), fontWeight: bold ? '600' : '400', letterSpacing: size === 'xxl' || size === 'xl' ? -0.3 : 0, fontVariant: ['tabular-nums'], textAlign: center ? 'center' : undefined }}>{children}</Text>;
};
export const Button = ({ label, onPress, kind = 'primary', loading, disabled, icon }: { label: string; onPress: () => void; kind?: 'primary' | 'ghost' | 'danger'; loading?: boolean; disabled?: boolean; icon?: IconName }) => {
  const { c, radius } = useTheme();
  const bg = kind === 'primary' ? c.primary : kind === 'danger' ? c.dangerSoft : c.soft;
  const fg = kind === 'primary' ? c.onPrimary : kind === 'danger' ? c.danger : c.primary;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} disabled={disabled || loading} onPress={onPress} android_ripple={{ color: '#0002' }}
      style={({ pressed }) => ({ minHeight: 48, borderRadius: radius.md, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.45 : pressed ? 0.88 : 1, paddingHorizontal: 16, paddingVertical: 8 })}>
      {loading ? <ActivityIndicator color={fg} /> : <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{!!icon && <Ionicons name={icon} size={20} color={fg} accessible={false} />}<Text style={{ color: fg, fontWeight: '600', fontSize: 15, letterSpacing: 0.1, textAlign: 'center' }}>{label}</Text></View>}
    </Pressable>
  );
};
export const Field = ({ label, error, onFocus, ...p }: TextInputProps & { label: string; error?: string }) => {
  const { c, radius } = useTheme(); const sc = React.useContext(ScrollCtx); const input = useRef<TextInput>(null);
  const reveal = () => {
    if (!sc) return;
    for (const ms of [300, 700]) setTimeout(() => {
      const sv: any = sc.ref.current; const host = sv?.getNativeScrollRef?.() ?? sv;
      if (!host?.measureInWindow || !input.current) return;
      input.current.measureInWindow((_ix, iy, _iw, ih) => host.measureInWindow((_sx: number, sy: number, _sw: number, sh: number) => {
        const over = iy + ih + 24 - (sy + sh); const under = sy + 8 - iy;
        if (over > 0) sv.scrollTo({ y: sc.y.current + over, animated: true }); else if (under > 0) sv.scrollTo({ y: Math.max(0, sc.y.current - under), animated: true });
      }));
    }, ms);
  };
  return (
    <View style={{ gap: 6 }}>
      {!!label.trim() && <Text style={{ color: c.muted, fontSize: 12, fontWeight: '600', letterSpacing: 0.3, textTransform: 'uppercase' }}>{label}</Text>}
      <TextInput ref={input} accessibilityLabel={label.trim() || undefined} placeholderTextColor={c.muted} {...p} onFocus={(e) => { reveal(); onFocus?.(e); }}
        style={{ minHeight: 50, borderRadius: radius.md, borderWidth: 1, borderColor: error ? c.danger : c.border, backgroundColor: c.surface, color: c.text, paddingHorizontal: 14, fontSize: 16 }} />
      {!!error && <Text accessibilityRole="alert" style={{ color: c.danger, fontSize: 12 }}>{error}</Text>}
    </View>
  );
};
/** Amount coloured by Dr/Cr: positive (receivable) in ink, negative (payable) in claret. */
export const Amount = ({ paise, size = 'md', bold }: { paise: number; size?: 'sm' | 'md' | 'lg' | 'xl' | 'xxl'; bold?: boolean }) => {
  const { c } = useTheme();
  return <T size={size} bold={bold} color={paise > 0 ? c.text : paise < 0 ? c.danger : c.muted}>{formatINR(Math.abs(paise))}{paise > 0 ? ' Dr' : paise < 0 ? ' Cr' : ''}</T>;
};
export const Banner = ({ text, tone = 'warn' }: { text: string; tone?: 'warn' | 'error' }) => {
  const { c, radius } = useTheme();
  return <View accessibilityRole="alert" style={{ backgroundColor: tone === 'error' ? c.dangerSoft : c.accentSoft, padding: 12, borderRadius: radius.md, flexDirection: 'row', gap: 8, alignItems: 'center' }}><Ionicons name={tone === 'error' ? 'alert-circle' : 'information-circle'} size={20} color={tone === 'error' ? c.danger : c.accent} /><Text style={{ color: c.text, flex: 1 }}>{text}</Text></View>;
};
/** Round tinted icon container used in tiles and list rows. */
export const IconBadge = ({ name, color, size = 44 }: { name: IconName; color: string; size?: number }) => (
  <View style={{ width: size, height: size, borderRadius: size / 3, backgroundColor: color + '14', alignItems: 'center', justifyContent: 'center' }}><Ionicons name={name} size={size * 0.5} color={color} accessible={false} /></View>
);
/** Pill filter chip. */
export const Chip = ({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) => {
  const { c } = useTheme();
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={{ paddingHorizontal: 16, minHeight: 40, justifyContent: 'center', borderRadius: 999, backgroundColor: on ? c.primary : c.surface, borderWidth: 1, borderColor: on ? c.primary : c.border }}><Text style={{ color: on ? c.onPrimary : c.text, fontWeight: '600' }}>{label}</Text></Pressable>;
};
/** Horizontally scrolling chip row. */
export const ChipRow = ({ children }: { children: React.ReactNode }) => <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>{children}</ScrollView>;
/** Segmented control (equal-width options). */
export const Segmented = <K extends string>({ value, options, onChange }: { value: K; options: { key: K; label: string }[]; onChange: (k: K) => void }) => {
  const { c } = useTheme();
  return <View style={{ flexDirection: 'row', backgroundColor: c.soft, borderRadius: 14, padding: 4 }}>{options.map((o) => <Pressable key={o.key} accessibilityRole="button" accessibilityState={{ selected: value === o.key }} onPress={() => onChange(o.key)} style={{ flex: 1, minHeight: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: value === o.key ? c.surface : 'transparent' }}><Text style={{ fontWeight: '700', color: value === o.key ? c.primary : c.muted }}>{o.label}</Text></Pressable>)}</View>;
};
export const Section = ({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) => {
  const { c } = useTheme();
  return <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}><Text style={{ fontSize: 13, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', color: c.muted }}>{title}</Text>{!!action && <Pressable onPress={onAction} hitSlop={8}><Text style={{ color: c.accent, fontWeight: '700' }}>{action}</Text></Pressable>}</View>;
};
/** Standard tappable list row card: icon + title/subtitle + trailing content. */
export const Row = ({ icon, tint, title, sub, right, onPress, onLongPress, selected }: { icon?: IconName; tint?: string; title: string; sub?: string; right?: React.ReactNode; onPress?: () => void; onLongPress?: () => void; selected?: boolean }) => {
  const { c, radius, shadow } = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} onLongPress={onLongPress} style={({ pressed }) => ({ backgroundColor: selected ? c.accentSoft : c.surface, borderRadius: radius.lg, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.9 : 1, ...shadow, borderColor: selected ? c.accent : c.border, borderWidth: selected ? 1.5 : 1 })}>
      {!!icon && <IconBadge name={icon} color={tint ?? c.tint.ink} />}
      <View style={{ flex: 1 }}><Text numberOfLines={1} style={{ color: c.text, fontWeight: '600', fontSize: 15 }}>{title}</Text>{!!sub && <Text numberOfLines={1} style={{ color: c.muted, fontSize: 13, marginTop: 2 }}>{sub}</Text>}</View>
      {right}
    </Pressable>
  );
};
export const SearchBar = ({ value, onChangeText, placeholder = 'Search' }: { value: string; onChangeText: (v: string) => void; placeholder?: string }) => {
  const { c, radius } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.surface, borderRadius: radius.md, paddingHorizontal: 12, borderWidth: 1, borderColor: c.border }}>
      <Ionicons name="search" size={20} color={c.muted} accessible={false} />
      <TextInput accessibilityLabel={placeholder} placeholder={placeholder} placeholderTextColor={c.muted} value={value} onChangeText={onChangeText} style={{ flex: 1, minHeight: 48, color: c.text, fontSize: 16, paddingHorizontal: 8 }} />
    </View>
  );
};
export const Empty = ({ icon = 'file-tray-outline', text }: { icon?: IconName; text: string }) => {
  const { c } = useTheme();
  return <View style={{ alignItems: 'center', padding: 36, gap: 10 }}><Ionicons name={icon} size={46} color={c.muted} /><Text style={{ color: c.muted, textAlign: 'center' }}>{text}</Text></View>;
};

/** True when the text is a calculation ("50-2", "12*4") rather than a plain (possibly negative) number. */
export const isExpression = (v: string) => /[0-9).][+\-*/]./.test(v);
const fmtNum = (n: number) => String(Number(n.toFixed(3)));
/**
 * Number input that accepts minus and calculator-style entry ("50-2", "12*4+3", "(10+5)/3"), shows the result live
 * as "= 48" and replaces the expression with its result when you leave the field. Operator keys sit above the keypad.
 * mode="percent" is for commission: plain arithmetic like MandiMart ("5+2" = 7%, "-3" deducts 3%); the typed text is kept, with the result shown live.
 */
export const NumberField = ({ label, value, onChangeText, mode = 'calc', onFocus, onBlur, ...p }: Omit<TextInputProps, 'value' | 'onChangeText' | 'keyboardType'> & { label: string; value: string; onChangeText: (v: string) => void; error?: string; mode?: 'calc' | 'percent' }) => {
  const { c } = useTheme(); const [focus, setFocus] = useState(false);
  const pct = mode === 'percent';
  const sanitize = (v: string) => (pct ? v.replace(/[–—−]/g, '-').replace(/[^0-9.+\-]/g, '') : v.replace(/×/g, '*').replace(/÷/g, '/').replace(/[–—−]/g, '-').replace(/[^0-9.+\-*/()]/g, ''));
  const expr = isExpression(value);
  const hint = expr ? (pct ? ` = ${fmtNum(evaluateMath(value))}%` : ` = ${fmtNum(evaluateMath(value))}`) : '';
  const collapse = () => { if (!pct && expr) onChangeText(fmtNum(evaluateMath(value))); };
  const add = (op: string) => {
    if (!value) { if (op === '-') onChangeText('-'); return; }
    onChangeText(/[+\-*/]$/.test(value) ? value.slice(0, -1) + op : value + op);
  };
  const ops: [string, string, string][] = pct ? [['+', '+', 'Plus'], ['-', '−', 'Minus (deduct)']] : [['+', '+', 'Plus'], ['-', '−', 'Minus'], ['*', '×', 'Times'], ['/', '÷', 'Divide']];
  const key = (txt: string, a11y: string, onPress: () => void, strong?: boolean) => (
    <Pressable key={a11y} accessibilityRole="button" accessibilityLabel={a11y} onPressIn={onPress} hitSlop={4} style={({ pressed }) => ({ minWidth: 44, minHeight: 38, paddingHorizontal: 12, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: strong ? c.primary : c.soft, opacity: pressed ? 0.8 : 1 })}>
      <Text style={{ color: strong ? c.onPrimary : c.primary, fontWeight: '700', fontSize: 18 }}>{txt}</Text>
    </Pressable>
  );
  return (
    <View style={{ gap: 6 }}>
      <Field label={`${label}${hint}`} accessibilityLabel={label} keyboardType="decimal-pad" value={value} onChangeText={(v) => onChangeText(sanitize(v))}
        onFocus={(e) => { setFocus(true); onFocus?.(e); }} onBlur={(e) => { setFocus(false); collapse(); onBlur?.(e); }} onSubmitEditing={collapse} {...p} />
      {focus && <View style={{ flexDirection: 'row', gap: 8 }}>{ops.map(([op, txt, a11y]) => key(txt, a11y, () => add(op)))}{!pct && expr ? key('=', 'Calculate', collapse, true) : null}</View>}
    </View>
  );
};

/** Password input with a show/hide toggle. */
export const PasswordField = ({ label, error, ...p }: Omit<TextInputProps, 'secureTextEntry'> & { label: string; error?: string }) => {
  const { c } = useTheme(); const [show, setShow] = useState(false);
  return (
    <View>
      <Field label={label} error={error} secureTextEntry={!show} autoCapitalize="none" autoCorrect={false} {...p} />
      <Pressable accessibilityRole="button" accessibilityLabel={show ? 'Hide password' : 'Show password'} onPress={() => setShow((v) => !v)} hitSlop={8} style={{ position: 'absolute', right: 12, top: label.trim() ? 30 : 8, minHeight: 36, justifyContent: 'center' }}>
        <Ionicons name={show ? 'eye-off-outline' : 'eye-outline'} size={22} color={c.muted} />
      </Pressable>
    </View>
  );
};
