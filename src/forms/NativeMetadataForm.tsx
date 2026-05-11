import React from 'react';
import {
  View,
  Text,
  TextInput,
  Switch,
  StyleSheet,
  Platform,
  Pressable,
} from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { Colors } from '../theme/colors';

type LookupItem = {
  id: any;
  name: string;
  [key: string]: any;
};

interface NativeMetadataFormProps {
  schema: any;
  uiSchema: any;
  data: any;
  readonly?: boolean;
  onChange: (data: any) => void;
  validationErrors?: any[];
  lookupCache?: Record<string, LookupItem[]>;
}

export function NativeMetadataForm({
  schema,
  uiSchema,
  data,
  readonly,
  onChange,
  validationErrors = [],
  lookupCache = {},
}: NativeMetadataFormProps) {
  const properties = schema?.properties ?? {};
  const requiredFields: string[] = Array.isArray(schema?.required) ? schema.required : [];
  const [focusedZipField, setFocusedZipField] = React.useState<string | null>(null);

  const errorMap = React.useMemo(() => {
    const map: Record<string, string> = {};
    for (const err of validationErrors ?? []) {
      const key = String(err?.instancePath ?? '').replace(/^\//, '') || String(err?.dataPath ?? '').replace(/^\./, '');
      if (key && !map[key]) map[key] = String(err?.message ?? 'Verifique este campo.');
    }
    return map;
  }, [validationErrors]);

  const handleChange = (fieldName: string, value: any, prop?: any) => {
    let next = { ...(data ?? {}) };
    const autofill = prop?.['x-autofill'];

    if (autofill?.action === 'zipToCity' && autofill?.target) {
      const parsed = parseZipDropdownValue(value);
      const matched = parsed.cityId !== undefined ? parsed : findZipInfo(parsed.zipText, lookupCache?.ZipCode ?? []);
      const zipText = parsed.zipText;
      const cityId = matched?.cityId;
      const cityName = matched?.cityName ?? '';
      const rawLookupValue = matched?.rawValue ?? (parsed.rawValue.includes('|') ? parsed.rawValue : `${zipText}|${cityId ?? ''}|${cityName}`);

      // Campo visible ZIP: solamente el zipcode, por ejemplo 00949.
      next[fieldName] = zipText;

      // Valor interno/background: zipcode|cityId|cityName.
      next[`${fieldName}__lookupValue`] = rawLookupValue;

      // Campo visible ciudad: textbox con el nombre de la ciudad.
      next[autofill.target] = cityName;

      // ID interno ciudad: esto es lo que se usa al grabar ADDRESS.F_CITY_ID.
      next[`${autofill.target}__cityId`] = cityId ?? undefined;
    } else {
      next[fieldName] = value;
    }

    if (prop?.type === 'boolean' && value === true) {
      if (prop?.['x-copyFields']) next = applyCopyFields(next, prop['x-copyFields']);
      if (prop?.['x-copyWhenTrue']) next = applyCopyFields(next, prop['x-copyWhenTrue']);
    }

    onChange(next);
  };

  const handleBlur = (fieldName: string, prop: any) => {
    let next = { ...(data ?? {}) };
    const current = next[fieldName];

    if (typeof current === 'string') {
      const masked = applyMask(current, prop);
      if (masked !== current) next[fieldName] = masked;
    }

    const autofill = prop?.['x-autofill'];
    if (autofill?.action === 'zipToCity' && autofill?.target) {
      const info = findZipInfo(next[fieldName], lookupCache?.ZipCode ?? []);
      if (info?.cityId !== undefined && info?.cityId !== null) {
        next[fieldName] = info.zipText;
        next[`${fieldName}__lookupValue`] = info.rawValue ?? `${info.zipText}|${info.cityId}|${info.cityName ?? ''}`;
        next[autofill.target] = info.cityName ?? '';
        next[`${autofill.target}__cityId`] = info.cityId;
      } else if (String(next[fieldName] ?? '').length === 5) {
        next[autofill.target] = '';
        next[`${autofill.target}__cityId`] = undefined;
      }
    }

    onChange(next);
  };

  const renderUiElement = (node: any): React.ReactNode => {
    if (!node || isHiddenByRule(node, data)) return null;

    if (node.type === 'Control') {
      const fieldName = getFieldNameFromScope(node.scope);
      const fieldSchema = properties[fieldName];
      if (!fieldName || !fieldSchema) return null;
      return renderField(fieldName, fieldSchema);
    }

    if (node.type === 'HorizontalLayout') {
      return (
        <View key={nodeKey(node)} style={styles.horizontalRow}>
          {(node.elements ?? []).map((child: any, index: number) => (
            <View key={`${nodeKey(child)}-${index}`} style={styles.horizontalCell}>
              {renderUiElement(child)}
            </View>
          ))}
        </View>
      );
    }

    if (node.type === 'Group') {
      return (
        <View key={nodeKey(node)} style={styles.group}>
          {(node.elements ?? []).map((child: any, index: number) => (
            <React.Fragment key={`${nodeKey(child)}-${index}`}>{renderUiElement(child)}</React.Fragment>
          ))}
        </View>
      );
    }

    if (node.type === 'VerticalLayout') {
      return (
        <View key={nodeKey(node)}>
          {(node.elements ?? []).map((child: any, index: number) => (
            <React.Fragment key={`${nodeKey(child)}-${index}`}>{renderUiElement(child)}</React.Fragment>
          ))}
        </View>
      );
    }

    return null;
  };

  const renderField = (fieldName: string, fieldSchema: any) => {
    const title = fieldSchema?.title || fieldName;
    const type = fieldSchema?.type;
    const value = data?.[fieldName];
    const isRequired = requiredFields.includes(fieldName);
    const error = errorMap[fieldName];
    const isDropdown = hasOptions(fieldSchema);

    if (type === 'boolean') {
      return (
        <View key={fieldName} style={styles.fieldContainer}>
          <View style={styles.switchRow}>
            <Text style={styles.label}>{title}{isRequired ? '*' : ''}</Text>
            <Switch value={!!value} disabled={readonly} onValueChange={(v) => handleChange(fieldName, v, fieldSchema)} />
          </View>
          {!!error && <Text style={styles.errorText}>{error}</Text>}
        </View>
      );
    }

    // El campo de ciudad que pertenece a un ZIP se muestra como textbox, no como dropdown.
    // El valor visible es el nombre de ciudad; el ID queda en campo hidden: <cityField>__cityId.
    if (isZipCityTarget(fieldName, properties)) {
      const cityText = value ?? data?.[`${fieldName}Name`] ?? lookupNameById(lookupCache?.City ?? [], data?.[`${fieldName}__cityId`]) ?? '';
      return (
        <View key={fieldName} style={styles.fieldContainer}>
          <Text style={styles.label}>{title}{isRequired ? '*' : ''}</Text>
          <TextInput value={String(cityText ?? '')} editable={false} style={[styles.input, styles.readonlyInput, !!error && styles.inputError]} />
          {!!error && <Text style={styles.errorText}>{error}</Text>}
        </View>
      );
    }

    // ZIP editable + seleccionable. Al seleccionar sugerencia el valor trae zip|cityId|cityName,
    // pero se guarda solo zipText en physZip/postalZip.
    if (fieldSchema?.['x-autofill']?.action === 'zipToCity') {
      const suggestions = getZipSuggestions(value, lookupCache?.ZipCode ?? []);
      return (
        <View key={fieldName} style={styles.fieldContainer}>
          <Text style={styles.label}>{title}{isRequired ? '*' : ''}</Text>
          <TextInput
            value={value !== undefined && value !== null ? String(value) : ''}
            editable={!readonly}
            style={[styles.input, !!error && styles.inputError]}
            keyboardType="numeric"
            onFocus={() => setFocusedZipField(fieldName)}
            onChangeText={(t) => handleChange(fieldName, t.replace(/\D/g, '').slice(0, 5), fieldSchema)}
            onBlur={() => {
              setTimeout(() => setFocusedZipField((current) => current === fieldName ? null : current), 150);
              handleBlur(fieldName, fieldSchema);
            }}
          />
          {focusedZipField === fieldName && suggestions.length > 0 && (
            <View style={styles.suggestionBox}>
              {suggestions.map((item, index) => (
                <Pressable key={`${fieldName}-zip-${index}-${item.value}`} style={styles.suggestionItem} onPress={() => { handleChange(fieldName, item.value, fieldSchema); setFocusedZipField(null); }}>
                  <Text style={styles.suggestionText}>{item.label}</Text>
                </Pressable>
              ))}
            </View>
          )}
          {!!error && <Text style={styles.errorText}>{error}</Text>}
        </View>
      );
    }

    if (isDropdown) {
      const items = getFilteredPickerItems(fieldName, fieldSchema, properties, data, lookupCache);
      const selectedValue = getSelectedPickerValue(value, fieldSchema, items);
      return (
        <View key={fieldName} style={styles.fieldContainer}>
          <Text style={styles.label}>{title}{isRequired ? '*' : ''}</Text>
          <View style={[styles.selectWrapper, !!error && styles.inputError]}>
            <Picker enabled={!readonly} selectedValue={selectedValue} onValueChange={(v: any) => handleChange(fieldName, v === '' ? undefined : coerceValue(v, fieldSchema), fieldSchema)} style={styles.picker}>
              <Picker.Item label="Seleccione..." value="" />
              {items.map((item, index) => <Picker.Item key={`${fieldName}-${index}-${String(item.value)}`} label={item.label} value={item.value} />)}
            </Picker>
          </View>
          {!!error && <Text style={styles.errorText}>{error}</Text>}
        </View>
      );
    }

    return (
      <View key={fieldName} style={styles.fieldContainer}>
        <Text style={styles.label}>{title}{isRequired ? '*' : ''}</Text>
        <TextInput
          value={value !== undefined && value !== null ? String(value) : ''}
          editable={!readonly}
          style={[styles.input, !!error && styles.inputError]}
          keyboardType={keyboardTypeFor(fieldName, fieldSchema)}
          onChangeText={(t) => handleChange(fieldName, shouldMaskOnChange(fieldSchema) ? applyMask(t, fieldSchema) : t, fieldSchema)}
          onBlur={() => handleBlur(fieldName, fieldSchema)}
        />
        {!!error && <Text style={styles.errorText}>{error}</Text>}
      </View>
    );
  };

  return <View style={styles.container}>{renderUiElement(uiSchema ?? { type: 'VerticalLayout', elements: Object.keys(properties).map((key) => ({ type: 'Control', scope: `#/properties/${key}` })) })}</View>;
}

function getFieldNameFromScope(scope?: string): string {
  const marker = '#/properties/';
  const s = String(scope ?? '');
  return s.startsWith(marker) ? s.slice(marker.length).split('/')[0] : '';
}

function nodeKey(node: any): string {
  return String(node?.scope ?? node?.label ?? node?.type ?? Math.random());
}

function hasOptions(prop: any): boolean {
  return Array.isArray(prop?.oneOf) || Array.isArray(prop?.enum);
}

function getPickerItems(prop: any): Array<{ label: string; value: any }> {
  if (Array.isArray(prop?.oneOf)) return prop.oneOf.map((x: any) => ({ label: String(x.title ?? x.label ?? x.const), value: x.const }));
  const values = Array.isArray(prop?.enum) ? prop.enum : [];
  const names = prop?.['x-enumNames'] ?? prop?.enumNames ?? prop?.['x-enum-names'] ?? [];
  return values.map((value: any, index: number) => ({ label: String(names[index] ?? value), value }));
}

function getFilteredPickerItems(fieldName: string, prop: any, properties: Record<string, any>, data: any, lookupCache: Record<string, LookupItem[]>): Array<{ label: string; value: any }> {
  const items = getPickerItems(prop);
  const cityId = findCityIdForCityTarget(fieldName, properties, data, lookupCache?.ZipCode ?? []);
  if (cityId !== undefined && cityId !== null) return items.filter((item) => String(item.value) === String(cityId));
  return items;
}

function getSelectedPickerValue(value: any, prop: any, items: Array<{ label: string; value: any }>): any {
  if (value === null || value === undefined) return '';
  if (prop?.['x-autofill']?.action === 'zipToCity') {
    const zip = normalizeZip(value);
    const match = items.find((item) => normalizeZip(parseZipDropdownValue(item.value).zipText) === zip);
    return match?.value ?? '';
  }
  return value;
}

function coerceValue(value: any, prop: any): any {
  if (value === undefined || value === null || value === '') return undefined;
  if (prop?.['x-autofill']?.action === 'zipToCity') return String(value);
  if (prop?.type === 'integer') return Number.parseInt(String(value), 10);
  if (prop?.type === 'number') return Number(value);
  return value;
}

function keyboardTypeFor(fieldName: string, prop: any): any {
  const k = `${fieldName} ${prop?.title ?? ''}`.toLowerCase();
  if (prop?.format === 'email' || k.includes('correo') || k.includes('email')) return 'email-address';
  if (k.includes('zip') || k.includes('postal') || k.includes('tel') || k.includes('phone') || k.includes('seguro social') || k.includes('ssn')) return 'numeric';
  if (prop?.type === 'number' || prop?.type === 'integer') return 'numeric';
  return 'default';
}

function shouldMaskOnChange(prop: any): boolean {
  const mask = prop?.['x-mask'] ?? prop?.options?.mask;
  return mask === '999-99-9999' || mask === 'ssn' || mask === '(999) 999-9999' || mask === '999-999-9999' || mask === 'phone' || mask === '99999' || mask === 'zip' || mask === '99/99/9999' || prop?.format === 'date';
}

function applyMask(value: string, prop: any): string {
  const mask = prop?.['x-mask'] ?? prop?.options?.mask;
  if (mask === '999-99-9999' || mask === 'ssn') return maskSsn(value);
  if (mask === '(999) 999-9999' || mask === '999-999-9999' || mask === 'phone') return maskPhone(value);
  if (mask === '99999' || mask === 'zip') return value.replace(/\D/g, '').slice(0, 5);
  if (mask === '99/99/9999' || prop?.format === 'date') return maskDate(value);
  return value;
}

function maskSsn(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 9);
  if (digits.length <= 3) return digits;
  if (digits.length <= 5) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`;
}

function maskPhone(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 10);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
}

function maskDate(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

function findZipInfo(zipValue: any, zipItems: LookupItem[]): { zipText: string; cityId?: number; cityName?: string; rawValue?: string } | undefined {
  const parsed = parseZipDropdownValue(zipValue);
  if (parsed.cityId !== undefined && parsed.cityId !== null) return parsed;

  const zip = normalizeZipExact(parsed.zipText);
  if (!zip || zip.length !== 5) return undefined;

  const found = (zipItems ?? []).find((item: any) => {
    const itemParsed = parseZipLookupItem(item);
    return normalizeZipExact(itemParsed.zipText) === zip;
  });

  if (!found) return undefined;
  return parseZipLookupItem(found);
}

function findCityIdFromZip(zipValue: any, zipItems: LookupItem[]): number | undefined {
  return findZipInfo(zipValue, zipItems)?.cityId;
}

function parseZipDropdownValue(value: any): { zipText: string; cityId?: number; cityName?: string; rawValue: string } {
  const raw = String(value ?? '');
  if (!raw.includes('|')) return { zipText: normalizeZipExact(raw) || raw, rawValue: raw };
  const [zipPart, cityPart, ...cityParts] = raw.split('|');
  const cityId = Number(cityPart);
  const cityName = cityParts.join('|');
  const zipText = normalizeZipExact(zipPart) || zipPart;
  return { zipText, cityId: Number.isFinite(cityId) ? cityId : undefined, cityName: cityName || undefined, rawValue: raw };
}

function parseZipLookupItem(item: any): { zipText: string; cityId?: number; cityName?: string; rawValue: string } {
  const packed = firstDefined(item, ['value', 'VALUE', 'id', 'ID']);
  const parsedPacked = parseZipDropdownValue(packed);
  const zipText = normalizeZipExact(firstDefined(item, ['zipCode', 'ZipCode', 'ZIP_CODE', 'zip', 'ZIPCODE']) ?? parsedPacked.zipText) || parsedPacked.zipText;
  const cityRaw = firstDefined(item, ['cityId', 'CityId', 'CITY_ID', 'fCityId', 'FCityId', 'F_CITY_ID']) ?? parsedPacked.cityId;
  const cityId = Number(cityRaw);
  const cityName = String(firstDefined(item, ['cityName', 'CityName', 'CITY_NM', 'CITY_NAME', 'city', 'City']) ?? parsedPacked.cityName ?? '');
  const rawValue = `${zipText}|${Number.isFinite(cityId) ? cityId : ''}|${cityName}`;
  return { zipText, cityId: Number.isFinite(cityId) ? cityId : undefined, cityName: cityName || undefined, rawValue };
}

function getZipSuggestions(value: any, zipItems: LookupItem[]): Array<{ label: string; value: string }> {
  const typed = String(value ?? '').replace(/\D/g, '').slice(0, 5);
  const source = (zipItems ?? []).map((item: any) => {
    const info = parseZipLookupItem(item);
    return { zip: info.zipText, cityId: info.cityId ?? '', cityName: info.cityName ?? '', label: info.zipText, value: info.rawValue };
  }).filter((x) => x.zip);
  const filtered = typed ? source.filter((x) => x.zip.startsWith(typed)) : source;
  const seen = new Set<string>();
  return filtered.filter((x) => {
    const key = `${x.zip}|${x.cityId}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 12).map((x) => ({ label: x.label, value: x.value }));
}

function lookupNameById(items: LookupItem[], id: any): string {
  if (id === undefined || id === null || id === '') return '';
  return String((items ?? []).find((i: any) => String(i.id) === String(id))?.name ?? '');
}

function isZipCityTarget(fieldName: string, properties: Record<string, any>): boolean {
  return Object.values(properties ?? {}).some((prop: any) => {
    const autofill = (prop as any)?.['x-autofill'];
    return autofill?.action === 'zipToCity' && autofill?.target === fieldName;
  });
}

function findCityIdForCityTarget(cityFieldName: string, properties: Record<string, any>, data: any, zipItems: LookupItem[]): number | undefined {
  for (const [zipFieldName, prop] of Object.entries(properties ?? {})) {
    const autofill = (prop as any)?.['x-autofill'];
    if (autofill?.action === 'zipToCity' && autofill?.target === cityFieldName) return findCityIdFromZip(data?.[zipFieldName], zipItems);
  }
  return undefined;
}

function normalizeZip(value: any): string {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.padStart(5, '0').slice(-5);
}

function normalizeZipExact(value: any): string {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.length < 5 ? digits : digits.padStart(5, '0').slice(-5);
}

function firstDefined(obj: any, keys: string[]): any {
  for (const key of keys) if (obj?.[key] !== undefined && obj?.[key] !== null) return obj[key];
  return undefined;
}

function applyCopyFields(data: any, mapping: Record<string, string>) {
  const next = { ...data };
  for (const [source, target] of Object.entries(mapping ?? {})) {
    next[target] = next[source];
    next[`${target}__lookupValue`] = next[`${source}__lookupValue`];
    next[`${target}__cityId`] = next[`${source}__cityId`];
    next[`${target}Name`] = next[`${source}Name`];
  }
  return next;
}

function isHiddenByRule(node: any, data: any): boolean {
  const rule = node?.rule;
  if (!rule?.condition?.scope) return false;
  const field = getFieldNameFromScope(rule.condition.scope);
  const expected = rule.condition.schema?.const;
  const matches = String(data?.[field]) === String(expected);
  if (rule.effect === 'HIDE') return matches;
  if (rule.effect === 'SHOW') return !matches;
  return false;
}

const styles = StyleSheet.create({
  container: { width: '100%' },
  group: { width: '100%' },
  horizontalRow: { flexDirection: Platform.OS === 'web' ? 'row' : 'column', gap: Platform.OS === 'web' ? 14 : 0 },
  horizontalCell: { flex: 1, minWidth: 0 },
  fieldContainer: { marginBottom: 14 },
  label: { fontSize: 11, fontWeight: '700', marginBottom: 6, color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.35 },
  input: { borderWidth: 1, borderColor: Colors.border, borderRadius: 4, backgroundColor: Colors.bgCard, paddingHorizontal: 12, paddingVertical: Platform.OS === 'web' ? 8 : 10, minHeight: 38, fontSize: 13, color: Colors.textPrimary },
  readonlyInput: { backgroundColor: '#f8fafc', color: Colors.textPrimary },
  selectWrapper: { borderWidth: 1, borderColor: Colors.border, borderRadius: 4, backgroundColor: Colors.bgCard, minHeight: 38, overflow: 'hidden', justifyContent: 'center' },
  picker: { width: '100%', height: Platform.OS === 'web' ? 38 : 44, color: Colors.textPrimary, fontSize: 13, backgroundColor: Colors.bgCard },
  inputError: { borderColor: Colors.red },
  errorText: { color: Colors.red, fontSize: 11, marginTop: 4 },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 38 },
  suggestionBox: { borderWidth: 1, borderColor: Colors.border, borderTopWidth: 0, backgroundColor: Colors.bgCard, maxHeight: 240, zIndex: 50 },
  suggestionItem: { paddingHorizontal: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#eef2f7' },
  suggestionText: { color: Colors.textPrimary, fontSize: 14 },
});
