// app/(auth)/recover.tsx
import React, { useState } from 'react';
import { View, StyleSheet, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import { useForm, Controller } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { api } from '../../src/services/api';
import { Municipality } from '../../src/types';
import { SASHeader, SubHeader, FormField, Button, AlertBanner, FooterActions, Card } from '../../src/components/ui';
import { Colors } from '../../src/theme/colors';
import { Spacing } from '../../src/theme/typography';
import { ScreenShell } from "@/components/ui/ScreenShell";

const schema = z.object({ email: z.string().email('Correo inválido') });
type FormData = z.infer<typeof schema>;

export default function RecoverScreen() {
  const router = useRouter();
  const [municipalities] = useState<Municipality[]>([]);
  const [selectedMuni, setSelectedMuni] = useState<Municipality | null>(null);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const { control, handleSubmit, formState: { errors } } = useForm<FormData>({ resolver: zodResolver(schema) });

  const onSubmit = async (data: FormData) => {
    if (!selectedMuni) { Toast.show({ type: 'error', text1: 'Seleccione su municipio' }); return; }
    setLoading(true);
    try {
      await api.recover(selectedMuni.id, data.email);
      setSent(true);
    } catch (e: any) {
      Toast.show({ type: 'error', text1: 'Error', text2: e.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <SASHeader onBack={() => router.back()} />
      <ScreenShell>

        <SubHeader title="Recuperar acceso" subtitle="Recibirá instrucciones en su correo" />

        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            {sent ? (
              <AlertBanner type="success" message="Si el correo está registrado, recibirá instrucciones para restablecer su contraseña en los próximos minutos." />
            ) : (
              <Card title="Recuperación de contraseña" icon="lock-open-outline">
                <AlertBanner type="warning" message="Primero seleccione el municipio donde se registró y luego ingrese su correo electrónico." />
                <Controller control={control} name="email" render={({ field }) => (
                  <FormField label="Correo electrónico" required value={field.value ?? ''} onChangeText={field.onChange} error={errors.email?.message} keyboardType="email-address" autoCapitalize="none" />
                )} />
              </Card>
            )}
          </ScrollView>
        </KeyboardAvoidingView>

        <FooterActions>
          <Button label="Regresar al login" variant="secondary" onPress={() => router.push('/(auth)/login')} style={{ flex: 1 }} />
          {!sent && <Button label="Enviar instrucciones" icon="mail-outline" loading={loading} onPress={handleSubmit(onSubmit)} style={{ flex: 1 }} />}
        </FooterActions>
      </ScreenShell>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: Colors.bgPage },
  scroll: { padding: Spacing.lg, paddingBottom: 40 },
});
