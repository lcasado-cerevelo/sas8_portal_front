// src/components/tables/EditableTable.tsx
import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  ScrollView, Modal, SafeAreaView, Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NativeMetadataForm } from '../../forms/NativeMetadataForm';
import { Colors } from '../../theme/colors';
import { Spacing, Radius } from '../../theme/typography';
import {Button, CommonButtonStyles} from '../ui';

interface Column {
  key:     string;
  label:   string;
  width?:  number;
  render?: (value: any, row: any) => string;
}

interface EditableTableProps<T extends object> {
  title:        string;
  icon?:        keyof typeof Ionicons.glyphMap;
  data:         T[];
  columns:      Column[];
  jsonSchema:   object;
  uiSchema:     object;
  emptyRow:     Partial<T>;
  onAdd:        (row: T) => Promise<void> | void;
  onUpdate:     (index: number, row: T) => Promise<void> | void;
  onDelete:     (index: number) => Promise<void> | void;
  addLabel?:    string;
  disabled?:    boolean;
  warningMsg?:  string;
  lookupCache?: Record<string, any[]>;
}

export function EditableTable<T extends object>({
  title, icon, data, columns, jsonSchema, uiSchema, emptyRow,
  onAdd, onUpdate, onDelete, addLabel = 'Agregar', disabled, warningMsg, lookupCache = {},
}: EditableTableProps<T>) {
  const [modalVisible, setModalVisible] = useState(false);
  const [editIndex,    setEditIndex]    = useState<number | null>(null);
  const [formData,     setFormData]     = useState<Partial<T>>(emptyRow);
  const [formErrors,   setFormErrors]   = useState<any[]>([]);
  const [saving,       setSaving]       = useState(false);

  const openAdd = () => {
    setEditIndex(null);
    setFormData({ ...emptyRow });
    setFormErrors([]);
    setModalVisible(true);
  };

  const openEdit = (i: number) => {
    setEditIndex(i);
    setFormData({ ...data[i] });
    setFormErrors([]);
    setModalVisible(true);
  };

  const handleSave = async () => {
    const validation = validateFormData(jsonSchema, formData);
    setFormErrors(validation);
    if (validation.length > 0) return;
    setSaving(true);
    try {
      if (editIndex !== null) await onUpdate(editIndex, formData as T);
      else                    await onAdd(formData as T);
      setModalVisible(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.wrapper}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          {icon && <Ionicons name={icon} size={14} color={Colors.textSecondary} />}
          <Text style={styles.headerTitle}>{title}</Text>
          <View style={styles.countBadge}>
            <Text style={styles.countTxt}>{data.length}</Text>
          </View>
        </View>
        {!disabled && (
          <TouchableOpacity style={styles.addBtn} onPress={openAdd}>
            <Ionicons name="add" size={15} color={Colors.teal} />
            <Text style={styles.addBtnTxt}>{addLabel}</Text>
          </TouchableOpacity>
        )}
      </View>

      {warningMsg && (
        <View style={styles.warning}>
          <Ionicons name="information-circle-outline" size={14} color="#1a5276" />
          <Text style={styles.warningTxt}>{warningMsg}</Text>
        </View>
      )}

      {/* Table */}
      {data.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTxt}>Sin registros.{!disabled && ` Presione «${addLabel}» para agregar.`}</Text>
        </View>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View>
            {/* Headers */}
            <View style={styles.thead}>
              {columns.map((c) => (
                <Text key={c.key} style={[styles.th, { width: c.width ?? 130 }]} numberOfLines={1}>
                  {c.label}
                </Text>
              ))}
              <Text style={[styles.th, { width: 72 }]}>Acc.</Text>
            </View>
            {/* Rows */}
            {data.map((row, i) => (
              <View key={i} style={[styles.trow, i % 2 === 1 && styles.trowAlt]}>
                {columns.map((c) => {
                  const val = (row as any)[c.key];
                  const disp = c.render ? c.render(val, row) : (val ?? '—');
                  return (
                    <Text key={c.key} style={[styles.td, { width: c.width ?? 130 }]} numberOfLines={1}>
                      {String(disp)}
                    </Text>
                  );
                })}
                <View style={[styles.td, { width: 72, flexDirection: 'row', gap: 4 }]}>
                  {!disabled && (
                    <>
                      <TouchableOpacity style={styles.actionBtn} onPress={() => openEdit(i)}>
                        <Ionicons name="pencil-outline" size={14} color={Colors.cyan} />
                      </TouchableOpacity>
                      <TouchableOpacity style={[styles.actionBtn, styles.actionDanger]} onPress={() => onDelete(i)}>
                        <Ionicons name="trash-outline" size={14} color={Colors.red} />
                      </TouchableOpacity>
                    </>
                  )}
                </View>
              </View>
            ))}
          </View>
        </ScrollView>
      )}

      {/* Modal */}
      <Modal visible={modalVisible} animationType="slide" transparent>
        <View style={styles.overlay}>
          <SafeAreaView style={styles.modalBox}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editIndex !== null ? `Editar ${title}` : `Agregar ${title}`}
              </Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={20} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <NativeMetadataForm
                schema={jsonSchema as any}
                uiSchema={uiSchema as any}
                data={formData}
                readonly={saving}
                validationErrors={formErrors}
                lookupCache={lookupCache}
                onChange={(d) => {
                  setFormData(d as Partial<T>);
                  if (formErrors.length > 0) setFormErrors(validateFormData(jsonSchema, d));
                }}
              />
            </ScrollView>
            <View style={styles.modalFooter}>
              <Button label="Cancelar" variant="secondary" onPress={() => setModalVisible(false)} style={CommonButtonStyles.footerLeft} />
              <Button
                label={editIndex !== null ? 'Guardar cambios' : 'Agregar'}
                icon={editIndex !== null ? 'save-outline' : 'add-circle-outline'}
                onPress={handleSave}
                loading={saving}
                disabled={formErrors.length > 0}
                style={CommonButtonStyles.footerRight}
              />
            </View>
          </SafeAreaView>
        </View>
      </Modal>
    </View>
  );
}


function validateFormData(schema: any, data: any): any[] {
  const errors: any[] = [];
  const props = schema?.properties ?? {};
  const required = Array.isArray(schema?.required) ? schema.required : [];

  for (const key of required) {
    const value = data?.[key];
    if (value === undefined || value === null || value === '') {
      errors.push({ instancePath: `/${key}`, message: 'Este campo es requerido.' });
    }
  }

  for (const [key, prop] of Object.entries<any>(props)) {
    const value = data?.[key];
    if (value === undefined || value === null || value === '') continue;
    if (prop.pattern && !(new RegExp(prop.pattern)).test(String(value))) {
      errors.push({ instancePath: `/${key}`, message: prop?.['x-errorMessage'] ?? `${prop.title ?? 'El campo'} tiene un formato inválido.` });
    }
    if (prop.format === 'email' && !/^\S+@\S+\.\S+$/.test(String(value))) {
      errors.push({ instancePath: `/${key}`, message: 'Escriba un correo electrónico válido.' });
    }
  }

  return errors;
}

function applySchemaMasks(data: any, schema: any): any {
  const next = { ...data };
  const props = schema?.properties ?? {};

  for (const key of Object.keys(next)) {
    if (typeof next[key] !== 'string') continue;
    const prop = props[key] ?? {};
    const mask = prop?.['x-mask'] ?? prop?.options?.mask;

    if (mask === '999-99-9999' || mask === 'ssn') {
      next[key] = maskSsn(next[key]);
    } else if (mask === '(999) 999-9999' || mask === '999-999-9999' || mask === 'phone') {
      next[key] = maskPhone(next[key]);
    } else if (mask === '99999' || mask === 'zip') {
      next[key] = next[key].replace(/\D/g, '').slice(0, 5);
    }
  }

  return next;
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

const styles = StyleSheet.create({
  wrapper:    { backgroundColor: Colors.bgCard, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.sm, marginBottom: Spacing.md },
  header:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 9, backgroundColor: Colors.bgCardHeader, borderBottomWidth: 1, borderBottomColor: Colors.border },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  headerTitle:{ fontSize: 13, fontWeight: '600', color: Colors.primary },
  countBadge: { backgroundColor: Colors.primary, borderRadius: 10, paddingHorizontal: 7, paddingVertical: 1 },
  countTxt:   { fontSize: 11, color: '#fff', fontWeight: '700' },
  addBtn:     { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 4 },
  addBtnTxt:  { fontSize: 12, color: Colors.teal, fontWeight: '600' },
  warning:    { flexDirection: 'row', gap: 6, alignItems: 'flex-start', backgroundColor: Colors.cyanBg, padding: 10, borderBottomWidth: 1, borderBottomColor: Colors.cyan },
  warningTxt: { fontSize: 12, color: '#1a5276', flex: 1 },
  empty:      { alignItems: 'center', padding: 20 },
  emptyTxt:   { fontSize: 13, color: Colors.textMuted, textAlign: 'center' },
  thead:      { flexDirection: 'row', backgroundColor: Colors.bgCardHeader, borderBottomWidth: 1, borderBottomColor: Colors.border },
  th:         { fontSize: 11, fontWeight: '700', color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.3, paddingHorizontal: 10, paddingVertical: 8 },
  trow:       { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: Colors.borderLight },
  trowAlt:    { backgroundColor: '#fafbfc' },
  td:         { fontSize: 13, color: Colors.textPrimary, paddingHorizontal: 10, paddingVertical: 9, alignSelf: 'center' },
  actionBtn:  { width: 28, height: 28, borderRadius: 4, backgroundColor: Colors.cyanBg, alignItems: 'center', justifyContent: 'center' },
  actionDanger: { backgroundColor: Colors.redBg },
  overlay:    { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalBox:   { backgroundColor: Colors.bgCard, borderTopLeftRadius: 12, borderTopRightRadius: 12, maxHeight: Platform.OS === 'web' ? '94%' : '90%', width: Platform.OS === 'web' ? '100%' : undefined, maxWidth: Platform.OS === 'web' ? 1100 : undefined, alignSelf: 'center' },
  modalHeader:{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14, backgroundColor: Colors.bgCardHeader, borderBottomWidth: 1, borderBottomColor: Colors.border, borderTopLeftRadius: 12, borderTopRightRadius: 12 },
  modalTitle: { fontSize: 15, fontWeight: '600', color: Colors.primary },
  modalBody:  { padding: 14, maxHeight: Platform.OS === 'web' ? 620 : 450 },
  modalFooter:{ flexDirection: 'row', justifyContent: Platform.OS === 'web' ? 'center' : 'space-between', gap: 10, padding: 14, borderTopWidth: 1, borderTopColor: Colors.border },
});
