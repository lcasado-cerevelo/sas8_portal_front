// src/components/ui/index.tsx
import React, { ReactNode, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  TextInput, TextInputProps, ActivityIndicator,
  ViewStyle, TextStyle, Image, Platform, ImageSourcePropType,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../theme/colors';
import { Spacing, Radius, Typography } from '../../theme/typography';
import { ClientInfo } from '../../types';

const DEFAULT_LOGO_SOURCE = require('../../../public/logo-4.jpg') as ImageSourcePropType;

function normalizeLogoUrl(url?: string | null): string | undefined {
  const value = String(url ?? '').trim();
  if (!value) return undefined;
  if (value.startsWith('http://') || value.startsWith('https://') || value.startsWith('data:')) return value;
  if (value.startsWith('/')) return value;
  return `/${value}`;
}

// ── SAS Header ────────────────────────────────────────────────────────────────
interface SASHeaderProps {
  client?:      ClientInfo | null;
  defaultLogoUrl?: string;
  onBack?:      () => void;
  onLogout?:    () => void;
  rightNode?:   ReactNode;
  subtitle?:    string;
}

export function SASHeader({ client, defaultLogoUrl = '/logo-4.jpg', onBack, onLogout, rightNode, subtitle }: SASHeaderProps) {
  const [logoFailed, setLogoFailed] = useState(false);
  const clientLogo = normalizeLogoUrl(client?.logoUrl);
  const defaultLogo = normalizeLogoUrl(defaultLogoUrl);
  const useRemoteLogo = !!clientLogo && !logoFailed;
  const logoSource: ImageSourcePropType = useRemoteLogo
    ? { uri: clientLogo }
    : DEFAULT_LOGO_SOURCE;

  return (
    <View style={hdrStyles.wrap}>
      <View style={hdrStyles.shell}>
        <View style={hdrStyles.left}>
          {onBack && (
            <TouchableOpacity onPress={onBack} style={hdrStyles.backBtn} accessibilityLabel="Regresar">
              <Ionicons name="arrow-back" size={20} color={Colors.textWhite} />
            </TouchableOpacity>
          )}
          <Image
            source={logoSource}
            onError={() => setLogoFailed(true)}
            style={hdrStyles.logoImg}
            accessibilityLabel="Logo del municipio"
          />
          {subtitle && (
            <Text style={hdrStyles.subtitle} numberOfLines={1}>{subtitle}</Text>
          )}
        </View>
        <View style={hdrStyles.right}>
          {rightNode}
          {onLogout && (
            <TouchableOpacity onPress={onLogout} style={hdrStyles.logoutBtn} accessibilityLabel="Cerrar sesión">
              <Ionicons name="log-out-outline" size={18} color={Colors.textWhiteMuted} />
              <Text style={hdrStyles.logoutText}>Salir</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </View>
  );
}

const hdrStyles = StyleSheet.create({
  wrap: {
    backgroundColor: Colors.primary,
    paddingHorizontal: Platform.OS === 'web' ? 0 : Spacing.lg,
    paddingVertical: 8,
    minHeight: 54,
  },
  shell: {
    width: '100%',
    maxWidth: Platform.OS === 'web' ? 1100 : undefined,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  left:       { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 },
  right:      { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backBtn:    { padding: 4, marginRight: 4 },
  logoImg:    { width: 42, height: 42, resizeMode: 'contain' },
  logoFallback: {
    width: 34, height: 34, backgroundColor: Colors.bgCard,
    borderRadius: 6, alignItems: 'center', justifyContent: 'center',
  },
  subtitle:   { fontSize: 12, color: Colors.textWhiteMuted, flex: 1 },
  logoutBtn:  { flexDirection: 'row', alignItems: 'center', gap: 3, padding: 6 },
  logoutText: { fontSize: 11, color: Colors.textWhiteMuted },
});

// ── SubHeader ─────────────────────────────────────────────────────────────────
export function SubHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={subStyles.wrap}>
      <Text style={subStyles.title}>{title}</Text>
      {subtitle && <Text style={subStyles.sub}>{subtitle}</Text>}
      <View style={subStyles.accent} />
    </View>
  );
}

const subStyles = StyleSheet.create({
  wrap:   { backgroundColor: Colors.primaryMid, paddingHorizontal: Spacing.lg, paddingTop: 8, paddingBottom: 2 },
  title:  { fontSize: 14, fontWeight: '600', color: Colors.textWhite, marginBottom: 1 },
  sub:    { fontSize: 10, color: Colors.textWhiteMuted, marginBottom: 6 },
  accent: { height: 2, backgroundColor: Colors.teal, marginHorizontal: -Spacing.lg },
});

// ── Card ──────────────────────────────────────────────────────────────────────
interface CardProps {
  title?:    string;
  icon?:     keyof typeof Ionicons.glyphMap;
  children:  ReactNode;
  style?:    ViewStyle;
}

export function Card({ title, icon, children, style }: CardProps) {
  return (
    <View style={[cardStyles.wrap, style]}>
      {title && (
        <View style={cardStyles.header}>
          {icon && <Ionicons name={icon} size={14} color={Colors.textSecondary} />}
          <Text style={cardStyles.headerTitle}>{title}</Text>
        </View>
      )}
      <View style={cardStyles.body}>{children}</View>
    </View>
  );
}

const cardStyles = StyleSheet.create({
  wrap: {
    backgroundColor: Colors.bgCard,
    borderWidth: 1, borderColor: Colors.border,
    borderRadius: Radius.sm, marginBottom: Spacing.md,
  },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 14, paddingVertical: 9,
    backgroundColor: Colors.bgCardHeader,
    borderBottomWidth: 1, borderBottomColor: Colors.border,
    borderTopLeftRadius: Radius.sm, borderTopRightRadius: Radius.sm,
  },
  headerTitle: { fontSize: 13, fontWeight: '600', color: Colors.primary },
  body:        { padding: 14 },
});

// ── Button ────────────────────────────────────────────────────────────────────
interface ButtonProps {
  label:       string;
  onPress:     () => void;
  variant?:    'primary' | 'secondary' | 'dark' | 'danger';
  icon?:       keyof typeof Ionicons.glyphMap;
  iconRight?:  keyof typeof Ionicons.glyphMap;
  loading?:    boolean;
  disabled?:   boolean;
  style?:      ViewStyle;
  small?:      boolean;
  full?:       boolean;
}

export function Button({
  label, onPress, variant = 'primary', icon, iconRight,
  loading, disabled, style, small, full,
}: ButtonProps) {
  const bg = { primary: Colors.teal, secondary: Colors.bgCard, dark: Colors.primary, danger: Colors.red }[variant];
  const txtColor = variant === 'secondary' ? Colors.textPrimary : Colors.textWhite;
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.8}
      style={[
        btnStyles.base,
        { backgroundColor: bg },
        variant === 'secondary' && btnStyles.secBorder,
        small && btnStyles.small,
        full  && btnStyles.full,
        (disabled || loading) && btnStyles.disabled,
        style,
      ]}
    >
      {loading && <ActivityIndicator size="small" color={txtColor} style={{ marginRight: 6 }} />}

      {icon && !loading && (
          <Ionicons name={icon} size={small ? 14 : 16} color={txtColor} style={{ marginRight: 4 }} />
      )}

      <Text style={[btnStyles.label, { color: txtColor }, small && btnStyles.labelSm]}>
        {label}
      </Text>

      {iconRight && !loading && (
          <Ionicons name={iconRight} size={small ? 14 : 16} color={txtColor} style={{ marginLeft: 4 }} />
      )}
    </TouchableOpacity>
  );
}

const btnStyles = StyleSheet.create({
  base:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 10, borderRadius: Radius.sm },
  secBorder:{ borderWidth: 1, borderColor: Colors.border },
  small:    { paddingHorizontal: 10, paddingVertical: 6 },
  full:     { width: '100%' },
  disabled: { opacity: 0.5 },
  label:    { fontSize: 13, fontWeight: '600' },
  labelSm:  { fontSize: 12 },
});

// ── AlertBanner ───────────────────────────────────────────────────────────────
type AlertType = 'info' | 'warning' | 'success' | 'danger';

export function AlertBanner({ type, message }: { type: AlertType; message: string }) {
  const cfg = {
    info:    { bg: Colors.cyanBg,   text: '#1a5276', border: Colors.cyan,   icon: 'information-circle-outline' as const },
    warning: { bg: Colors.orangeBg, text: '#7d6608', border: Colors.orange, icon: 'warning-outline' as const },
    success: { bg: Colors.greenBg,  text: '#1e8449', border: Colors.green,  icon: 'checkmark-circle-outline' as const },
    danger:  { bg: Colors.redBg,    text: '#922b21', border: Colors.red,    icon: 'alert-circle-outline' as const },
  }[type];
  return (
    <View style={[alertStyles.wrap, { backgroundColor: cfg.bg, borderLeftColor: cfg.border }]}>
      <Ionicons name={cfg.icon} size={16} color={cfg.text} style={{ marginTop: 1 }} />
      <Text style={[alertStyles.text, { color: cfg.text }]}>{message}</Text>
    </View>
  );
}

const alertStyles = StyleSheet.create({
  wrap: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', padding: 10, borderRadius: Radius.sm, borderLeftWidth: 3, marginBottom: Spacing.md },
  text: { fontSize: 12, flex: 1, lineHeight: 17 },
});

// ── FormField ─────────────────────────────────────────────────────────────────
interface FormFieldProps extends TextInputProps {
  label:     string;
  required?: boolean;
  error?:    string;
  disabled?: boolean;
}

export function FormField({ label, required, error, disabled, style, ...props }: FormFieldProps) {
  return (
    <View style={ffStyles.wrap}>
      <Text style={ffStyles.label}>{label}{required && <Text style={ffStyles.req}> *</Text>}</Text>
      <TextInput
        editable={!disabled}
        style={[ffStyles.input, error && ffStyles.inputErr, disabled && ffStyles.inputDis, style as TextStyle]}
        placeholderTextColor={Colors.textMuted}
        {...props}
      />
      {error && <Text style={ffStyles.err}>{error}</Text>}
    </View>
  );
}

const ffStyles = StyleSheet.create({
  wrap:     { marginBottom: 12 },
  label:    { fontSize: 11, fontWeight: '600', color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 4 },
  req:      { color: Colors.red },
  input:    { borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.sm, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, color: Colors.textPrimary, backgroundColor: Colors.bgCard },
  inputErr: { borderColor: Colors.red },
  inputDis: { backgroundColor: Colors.disabledBg, color: Colors.textMuted },
  err:      { fontSize: 11, color: Colors.red, marginTop: 3 },
});

// ── StatusBadge ───────────────────────────────────────────────────────────────
export function StatusBadge({ statusId, statusNm, draftId }: { statusId: number; statusNm: string; draftId: number }) {
  const isDraft = statusId === draftId;
  const bg     = isDraft ? Colors.orangeBg : Colors.cyanBg;
  const txt    = isDraft ? '#7d6608'       : '#1a5276';
  const border = isDraft ? Colors.orange   : Colors.cyan;
  return (
    <View style={[badgeStyles.wrap, { backgroundColor: bg, borderColor: border }]}>
      <Text style={[badgeStyles.text, { color: txt }]}>{statusNm}</Text>
    </View>
  );
}

const badgeStyles = StyleSheet.create({
  wrap: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 2, borderWidth: 1 },
  text: { fontSize: 11, fontWeight: '600' },
});

// ── InfoRow ───────────────────────────────────────────────────────────────────
export function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <View style={irStyles.wrap}>
      <Text style={irStyles.label}>{label}</Text>
      {typeof value === 'string'
        ? <Text style={irStyles.value}>{value}</Text>
        : value}
    </View>
  );
}

const irStyles = StyleSheet.create({
  wrap:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: Colors.borderLight },
  label: { fontSize: 13, color: Colors.textSecondary, flex: 1 },
  value: { fontSize: 13, fontWeight: '600', color: Colors.textPrimary, textAlign: 'right', flex: 1 },
});

// ── SectionTitle ──────────────────────────────────────────────────────────────
export function SectionTitle({ title }: { title: string }) {
  return <Text style={stStyles.txt}>{title}</Text>;
}

const stStyles = StyleSheet.create({
  txt: { fontSize: 11, fontWeight: '600', color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8, marginTop: 16 },
});

// ── FooterActions ─────────────────────────────────────────────────────────────
export function FooterActions({ children }: { children: ReactNode }) {
  return (
      <View style={faStyles.outer}>
        <View style={faStyles.wrap}>{children}</View>
      </View>
  );
}

const faStyles = StyleSheet.create({
  outer: {
    backgroundColor: Colors.bgCard,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    padding: Spacing.lg,
  },
  wrap: {
    width: '100%',
    maxWidth: Platform.OS === 'web' ? 1100 : undefined,
    alignSelf: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
});

export const CommonButtonStyles = StyleSheet.create({
  footerLeft: {
    flex: 0,
    paddingHorizontal: 20,
    minWidth: Platform.OS === 'web' ? 140 : undefined,
  },

  footerRight: {
    flex: Platform.OS === 'web' ? 0 : 1,
    minWidth: Platform.OS === 'web' ? 220 : undefined,
  },
});

// ── Divider ───────────────────────────────────────────────────────────────────
export function Divider({ style }: { style?: ViewStyle }) {
  return <View style={[{ height: 1, backgroundColor: Colors.borderLight, marginVertical: 12 }, style]} />;
}
