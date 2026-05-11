// app/index.tsx
// PANTALLA INICIAL: explica la app + dos opciones: Login / Registrarse
// Si ya hay sesión activa, redirige al dashboard.

import React, { useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuthStore } from '../src/services/store';
import { Button, AlertBanner } from '../src/components/ui';
import { Colors } from '../src/theme/colors';
import { Spacing } from '../src/theme/typography';
import { ScreenShell } from "@/components/ui/ScreenShell";

export default function SplashScreen() {
  const router    = useRouter();
  const { user, isLoading, client } = useAuthStore();

  useEffect(() => {
    if (!isLoading && user) router.replace('/(app)/dashboard');
  }, [user, isLoading]);

  if (isLoading) {
    return <View style={{ flex: 1, backgroundColor: Colors.primary }} />;
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>


        {/* Hero area */}
        <View style={styles.hero}>
          {/* Generic configurable logo — before login shows placeholder */}
          <View style={styles.logoPlaceholder}>
            <Text style={styles.logoText}>SAS8</Text>
          </View>
          <Text style={styles.heroTitle}>Portal de Solicitudes</Text>
          <Text style={styles.heroSub}>Sistema de Asistencia de Vivienda{'\n'}Sección 8 — Puerto Rico</Text>
        </View>

        {/* Teal accent bar */}
        <View style={styles.accentBar} />
        {/* Content */}
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
          <ScreenShell>
            <AlertBanner
              type="info"
              message="Bienvenido al portal de solicitudes de asistencia de vivienda bajo el programa de la Sección 8. Aquí puede crear su cuenta, completar su solicitud y dar seguimiento a su estatus."
            />

            <View style={styles.card}>
              <Text style={styles.cardTitle}>¿Qué puede hacer en este portal?</Text>

              {[
                '📋  Crear una solicitud de asistencia de vivienda',
                '💾  Guardar su solicitud como borrador y continuar después',
                '✅  Completar y someter su solicitud cuando esté lista',
                '📊  Consultar el estatus de su solicitud en tiempo real',
                '📄  Ver los documentos requeridos por el técnico',
                '💬  Ver los comentarios de su caso',
                '🔢  Consultar su turno en la lista de espera',
              ].map((item, i) => (
                <Text key={i} style={styles.featureItem}>{item}</Text>
              ))}
            </View>

            <View style={styles.actions}>
              <Button
                label="Crear cuenta nueva"
                icon="person-add-outline"
                onPress={() => router.push('/(auth)/select-municipality')}
                full
              />
              <View style={{ height: Spacing.sm }} />
              <Button
                label="Iniciar sesión"
                icon="log-in-outline"
                variant="dark"
                onPress={() => router.push('/(auth)/login')}
                full
              />
            </View>
        </ScreenShell>
        <Text style={styles.footer}>
          SAS8 Portal Externo Ciudadano · v1.0{'\n'}
          Powered by Innovasyst
        </Text>
      </ScrollView>


    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:            { flex: 1, backgroundColor: Colors.bgPage },
  hero:            { backgroundColor: Colors.primary, paddingVertical: 36, paddingHorizontal: Spacing.xl, alignItems: 'center' },
  logoPlaceholder: { width: 72, height: 72, backgroundColor: Colors.bgCard, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  logoText:        { fontSize: 20, fontWeight: '800', color: Colors.primary },
  heroTitle:       { fontSize: 22, fontWeight: '700', color: Colors.textWhite, marginBottom: 6, textAlign: 'center' },
  heroSub:         { fontSize: 13, color: Colors.textWhiteMuted, textAlign: 'center', lineHeight: 20 },
  accentBar:       { height: 3, backgroundColor: Colors.teal },
  scroll:          { flex: 1 },
  content: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: 40,
  },
  card:            { backgroundColor: Colors.bgCard, borderWidth: 1, borderColor: Colors.border, borderRadius: 4, padding: Spacing.lg, marginBottom: Spacing.md },
  cardTitle:       { fontSize: 14, fontWeight: '600', color: Colors.primary, marginBottom: 12 },
  featureItem:     { fontSize: 13, color: Colors.textPrimary, lineHeight: 26 },
  actions:         { backgroundColor: Colors.bgCard, borderWidth: 1, borderColor: Colors.border, borderRadius: 4, padding: Spacing.lg, marginBottom: Spacing.md },
  footer:          { textAlign: 'center', fontSize: 11, color: Colors.textMuted, lineHeight: 18, marginTop: Spacing.md },
});
