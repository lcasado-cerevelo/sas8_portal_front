// app/(auth)/select-municipality.tsx
// Shown ONLY when registering — not during login.
// The user selects their PHA/municipality here.
// Their selection is stored and used to build the dynamic connection string.

import React, { useEffect, useState } from 'react';
import { View, StyleSheet, FlatList, TouchableOpacity, Text, TextInput } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/services/api';
import { Municipality } from '../../src/types';
import {SASHeader, SubHeader, AlertBanner, Button, FooterActions, CommonButtonStyles} from '../../src/components/ui';
import { Colors } from '../../src/theme/colors';
import { Spacing, Radius } from '../../src/theme/typography';
import { ScreenShell } from "@/components/ui/ScreenShell";

export default function SelectMunicipalityScreen() {
  const router = useRouter();
  const [all,      setAll]      = useState<Municipality[]>([]);
  const [filtered, setFiltered] = useState<Municipality[]>([]);
  const [selected, setSelected] = useState<Municipality | null>(null);
  const [search,   setSearch]   = useState('');
  const [loading,  setLoading]  = useState(true);

  useEffect(() => {
    api.getMunicipalities()
      .then((list) => { setAll(list); setFiltered(list); })
      .catch(() => {
        // Fallback list while API isn't connected
        const fallback: Municipality[] = [
          { id: 1, name: 'Municipio de Humacao',  code: 'RQ009' },
          { id: 2, name: 'Municipio de San Juan',  code: 'RQ001' },
          { id: 3, name: 'Municipio de Ponce',     code: 'RQ004' },
        ];
        setAll(fallback); setFiltered(fallback);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const q = search.toLowerCase();
    setFiltered(all.filter((m) => m.name.toLowerCase().includes(q) || m.code.toLowerCase().includes(q)));
  }, [search, all]);

  const handleContinue = async () => {
    if (!selected) return;
    await AsyncStorage.setItem('selected_municipality', JSON.stringify(selected));
    router.push('/(auth)/register');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <SASHeader onBack={() => router.back()} />
      <ScreenShell>

        <SubHeader title="Seleccione su municipio" subtitle="Requerido antes de crear su cuenta" />

        <View style={styles.content}>
          <AlertBanner
            type="warning"
            message="Seleccione el municipio (PHA) donde desea solicitar. Este dato determina su formulario y base de datos. No se puede cambiar después del registro."
          />

          <View style={styles.searchWrap}>
            <Ionicons name="search-outline" size={16} color={Colors.textMuted} style={{ marginRight: 6 }} />
            <TextInput
              style={styles.searchInput}
              placeholder="Buscar municipio o código PHA..."
              placeholderTextColor={Colors.textMuted}
              value={search}
              onChangeText={setSearch}
            />
          </View>

          <FlatList
            data={filtered}
            keyExtractor={(m) => String(m.id)}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 20 }}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[styles.item, selected?.id === item.id && styles.itemSelected]}
                onPress={() => setSelected(item)}
                activeOpacity={0.7}
              >
                <View style={[styles.itemBadge, selected?.id === item.id && styles.itemBadgeSel]}>
                  <Text style={styles.itemCode}>{item.code}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemName}>{item.name}</Text>
                </View>
                {selected?.id === item.id && (
                  <Ionicons name="checkmark-circle" size={20} color={Colors.teal} />
                )}
              </TouchableOpacity>
            )}
          />
        </View>

        <FooterActions>
          <Button label="Cancelar" variant="secondary" onPress={() => router.back()} style={CommonButtonStyles.footerLeft} />
          <Button label="Continuar" iconRight="arrow-forward" onPress={handleContinue} disabled={!selected} style={CommonButtonStyles.footerRight} />
        </FooterActions>
      </ScreenShell>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:         { flex: 1, backgroundColor: Colors.bgPage },
  content:      { flex: 1, padding: Spacing.lg },
  searchWrap:   { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.sm, backgroundColor: Colors.bgCard, paddingHorizontal: 10, marginBottom: 12 },
  searchInput:  { flex: 1, paddingVertical: 9, fontSize: 13, color: Colors.textPrimary },
  item:         { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: Colors.bgCard, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.sm, padding: 12, marginBottom: 6 },
  itemSelected: { borderColor: Colors.teal, backgroundColor: Colors.tealBg },
  itemBadge:    { backgroundColor: Colors.primary, borderRadius: 4, paddingHorizontal: 8, paddingVertical: 4 },
  itemBadgeSel: { backgroundColor: Colors.teal },
  itemCode:     { fontSize: 11, fontWeight: '700', color: '#fff' },
  itemName:     { fontSize: 14, fontWeight: '600', color: Colors.textPrimary },
  itemSub:      { fontSize: 11, color: Colors.textSecondary, marginTop: 2 },
});
