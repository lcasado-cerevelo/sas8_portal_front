// app/(app)/application/submitted.tsx
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../../src/services/store';
import { SASHeader, Button } from '../../../src/components/ui';
import { Colors } from '../../../src/theme/colors';
import { Spacing, Radius } from '../../../src/theme/typography';
import { ScreenShell } from "@/components/ui/ScreenShell";

export default function SubmittedScreen() {
  const router = useRouter();
  const { client } = useAuthStore();

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <SASHeader client={client} />
      <ScreenShell>
        <View style={styles.content}>

        {/* Success icon with ring */}
        <View style={styles.iconOuter}>
          <View style={styles.iconInner}>
            <Ionicons name="checkmark-circle" size={56} color={Colors.teal} />
          </View>
        </View>

        <Text style={styles.title}>¡Solicitud Sometida!</Text>
        <Text style={styles.subtitle}>Su solicitud ha sido recibida exitosamente</Text>

        {/* Info card with left stripe */}
        <View style={styles.infoCard}>
          <View style={styles.infoStripe} />
          <View style={styles.infoBody}>
            <View style={styles.infoRow}>
              <Ionicons name="time-outline" size={15} color={Colors.teal} style={{ marginTop: 1 }} />
              <Text style={styles.infoTxt}>Su solicitud está siendo procesada por el municipio.</Text>
            </View>
            <View style={styles.infoRow}>
              <Ionicons name="document-text-outline" size={15} color={Colors.teal} style={{ marginTop: 1 }} />
              <Text style={styles.infoTxt}>Puede dar seguimiento al estatus desde el dashboard del portal.</Text>
            </View>
            <View style={styles.infoRow}>
              <Ionicons name="attach-outline" size={15} color={Colors.teal} style={{ marginTop: 1 }} />
              <Text style={styles.infoTxt}>Si el municipio requiere documentos adicionales, aparecerán en la sección de documentos.</Text>
            </View>
          </View>
        </View>

        <Button
          label="Ir al Dashboard"
          icon="home-outline"
          onPress={() => router.replace('/(app)/dashboard')}
          full
        />
      </View>
      </ScreenShell>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:       { flex: 1, backgroundColor: Colors.bgPage },
  content:    { flex: 1, padding: Spacing.xl, alignItems: 'center', justifyContent: 'center' },

  iconOuter:  { width: 96, height: 96, borderRadius: 48, backgroundColor: Colors.tealBg, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  iconInner:  { width: 80, height: 80, borderRadius: 40, backgroundColor: Colors.bgCard, borderWidth: 2, borderColor: Colors.teal, alignItems: 'center', justifyContent: 'center' },

  title:    { fontSize: 22, fontWeight: '800', color: Colors.primary, marginTop: Spacing.lg, marginBottom: 6, textAlign: 'center' },
  subtitle: { fontSize: 14, color: Colors.textSecondary, marginBottom: Spacing.xl, textAlign: 'center' },

  infoCard:   { backgroundColor: Colors.bgCard, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.sm, marginBottom: Spacing.xl, width: '100%', flexDirection: 'row', overflow: 'hidden' },
  infoStripe: { width: 4, backgroundColor: Colors.teal },
  infoBody:   { flex: 1, padding: Spacing.lg, gap: 14 },
  infoRow:    { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  infoTxt:    { fontSize: 13, color: Colors.textPrimary, lineHeight: 20, flex: 1 },
});
