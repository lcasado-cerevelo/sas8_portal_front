// app/(auth)/login.tsx
import React, { useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, KeyboardAvoidingView, Platform, Text, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import { useForm, Controller } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { api } from '../../src/services/api';
import { Municipality } from '../../src/types';
import { useAuthStore } from '../../src/services/store';
import {
  SASHeader, SubHeader, FormField, Button, AlertBanner, FooterActions, Card, CommonButtonStyles
} from '../../src/components/ui';
import { Colors } from '../../src/theme/colors';
import { Spacing } from '../../src/theme/typography';
import {ScreenShell} from "@/components/ui/ScreenShell";

const schema = z.object({
  email:    z.string().email('Correo inválido'),
  password: z.string().min(1, 'Requerido'),
});
type FormData = z.infer<typeof schema>;

export default function LoginScreen() {
  const router = useRouter();
  const { setAuth } = useAuthStore();
  const [municipalities, setMunicipalities] = useState<Municipality[]>([]);
  const [selectedMuni,   setSelectedMuni]   = useState<Municipality | null>(null);
  const [showMuniPicker, setShowMuniPicker] = useState(false);
  const [loading,        setLoading]        = useState(false);

  const { control, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  useEffect(() => {
    // Load municipality list and pre-select the last used one
    api.getMunicipalities()
      .then(async (list) => {
        setMunicipalities(list);
        const lastId = await api.getLastMunicipalityId();
        if (lastId) {
          const found = list.find((m) => m.id === lastId);
          if (found) setSelectedMuni(found);
        }
      })
      .catch(() => {
        const fallback: Municipality[] = [
          { id: 1, name: 'Municipio de Humacao', code: 'RQ009' },
        ];
        setMunicipalities(fallback);
        setSelectedMuni(fallback[0]);
      });
  }, []);

  const onSubmit = async (data: FormData) => {
    if (!selectedMuni) {
      Toast.show({ type: 'error', text1: 'Seleccione su municipio' });
      return;
    }
    setLoading(true);
    try {
      const auth = await api.login(selectedMuni.id, data.email, data.password);
      setAuth(auth.user, auth.client, auth.token);
      Toast.show({ type: 'success', text1: `Bienvenido/a, ${auth.user.firstName}` });
      router.replace('/(app)/dashboard');
    } catch (e: any) {
      Toast.show({ type: 'error', text1: 'Error al iniciar sesión', text2: e.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <SASHeader onBack={() => router.back()} />
      <ScreenShell>
          <SubHeader title="Iniciar sesión" subtitle="Portal de Solicitudes Sección 8" />

          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">

              {/* Municipality selector */}
              <Card title="Municipio / PHA" icon="business-outline">
                <Text style={styles.muniLabel}>Seleccione su municipio:</Text>
                <TouchableOpacity
                  style={[styles.muniBtn, selectedMuni && styles.muniBtnSelected]}
                  onPress={() => setShowMuniPicker(!showMuniPicker)}
                >
                  <Text style={styles.muniBtnTxt}>
                    {selectedMuni ? `${selectedMuni.name} (${selectedMuni.code})` : 'Seleccionar municipio...'}
                  </Text>
                </TouchableOpacity>
                {showMuniPicker && (
                  <View style={styles.picker}>
                    {municipalities.map((m) => (
                      <TouchableOpacity
                        key={m.id}
                        style={[styles.pickerItem, selectedMuni?.id === m.id && styles.pickerItemSel]}
                        onPress={() => { setSelectedMuni(m); setShowMuniPicker(false); }}
                      >
                        <Text style={styles.pickerCode}>{m.code}</Text>
                        <Text style={styles.pickerName}>{m.name}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </Card>

              <Card title="Credenciales" icon="lock-closed-outline">
                <Controller control={control} name="email" render={({ field }) => (
                  <FormField
                    label="Correo electrónico" required
                    value={field.value ?? ''} onChangeText={field.onChange}
                    error={errors.email?.message}
                    keyboardType="email-address" autoCapitalize="none"
                  />
                )} />
                <Controller control={control} name="password" render={({ field }) => (
                  <FormField
                    label="Contraseña" required
                    value={field.value ?? ''} onChangeText={field.onChange}
                    error={errors.password?.message}
                    secureTextEntry autoCapitalize="none"
                  />
                )} />
                <View style={styles.linksRow}>

                  <TouchableOpacity
                      style={styles.forgotLink}
                      onPress={() => router.push('/(auth)/recover')}
                  >
                    <Text style={styles.forgotTxt}>¿Olvidó su contraseña?</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                      onPress={() => router.push('/(auth)/select-municipality')}
                      style={styles.registerLink}
                  >
                    <Text style={styles.registerTxt}>¿No tiene cuenta? ¡Regístrese!</Text>
                  </TouchableOpacity>

                </View>

              </Card>

              {/*}
              <AlertBanner
                type="info"
                message="El sistema construirá la conexión al municipio seleccionado usando su número de PHA."
              />
              */}


            </ScrollView>
          </KeyboardAvoidingView>

          <FooterActions>
            <Button label="Cancelar" variant="secondary" onPress={() => router.back()} style={CommonButtonStyles.footerLeft} />
            <Button label="Iniciar sesión" icon="log-in-outline" loading={loading} onPress={handleSubmit(onSubmit)} style={CommonButtonStyles.footerRight} />
          </FooterActions>
      </ScreenShell>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:           { flex: 1, backgroundColor: Colors.bgPage },
  scroll:         { padding: Spacing.lg, paddingBottom: 40 },
  muniLabel:      { fontSize: 11, fontWeight: '600', color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 6 },
  muniBtn:        { borderWidth: 1, borderColor: Colors.border, borderRadius: 3, padding: 10, backgroundColor: Colors.bgCard },
  muniBtnSelected:{ borderColor: Colors.teal },
  muniBtnTxt:     { fontSize: 13, color: Colors.textPrimary },
  picker:         { borderWidth: 1, borderColor: Colors.border, borderRadius: 3, marginTop: 6, backgroundColor: Colors.bgCard, maxHeight: 200, overflow: 'hidden' },
  pickerItem:     { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderBottomWidth: 1, borderBottomColor: Colors.borderLight },
  pickerItemSel:  { backgroundColor: Colors.tealBg },
  pickerCode:     { fontSize: 11, fontWeight: '700', color: Colors.textWhite, backgroundColor: Colors.primary, borderRadius: 3, paddingHorizontal: 6, paddingVertical: 2 },
  pickerName:     { fontSize: 13, color: Colors.textPrimary },
  forgotLink:     { alignItems: 'flex-start' },
  forgotTxt:      { fontSize: 12, color: Colors.teal },
  registerLink:   { alignItems: 'flex-end' },
  registerTxt:    { fontSize: 12, color: Colors.teal },
  linksRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
});
