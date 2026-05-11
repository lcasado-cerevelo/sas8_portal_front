// app/(auth)/register.tsx
import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Toast from 'react-native-toast-message';
import { useForm, Controller } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { api } from '../../src/services/api';
import { Municipality } from '../../src/types';
import { useAuthStore } from '../../src/services/store';
import {
  SASHeader, SubHeader, FormField, Button,
  AlertBanner, FooterActions, Card, CommonButtonStyles,
} from '../../src/components/ui';
import { Colors } from '../../src/theme/colors';
import { Spacing } from '../../src/theme/typography';
import { ScreenShell } from "@/components/ui/ScreenShell";

const schema = z.object({
  firstName:  z.string().min(1, 'Requerido'),
  middleName: z.string().optional(),
  lastName1:  z.string().min(1, 'Requerido'),
  lastName2:  z.string().optional(),
  email:      z.string().email('Correo inválido'),
  phone:      z.string().min(10, 'Mínimo 10 dígitos'),
  password:   z.string().min(8, 'Mínimo 8 caracteres'),
  confirm:    z.string(),
}).refine((d) => d.password === d.confirm, {
  message: 'Las contraseñas no coinciden',
  path: ['confirm'],
});

type FormData = z.infer<typeof schema>;

export default function RegisterScreen() {
  const router  = useRouter();
  const { setAuth } = useAuthStore();
  const [muni,    setMuni]    = useState<Municipality | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem('selected_municipality').then((raw) => {
      if (raw) setMuni(JSON.parse(raw));
      else router.replace('/(auth)/select-municipality');
    });
  }, []);

  const { control, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  const onSubmit = async (data: FormData) => {
    if (!muni) return;
    setLoading(true);
    try {
      const auth = await api.register({
        municipalityId: muni.id,
        email:     data.email,
        password:  data.password,
        firstName: data.firstName,
        middleName:data.middleName,
        lastName1: data.lastName1,
        lastName2: data.lastName2,
        phone:     data.phone,
      });
      setAuth(auth.user, auth.client, auth.token);
      Toast.show({ type: 'success', text1: '¡Cuenta creada!', text2: `Bienvenido/a, ${auth.user.firstName}` });
      router.replace('/(app)/dashboard');
    } catch (e: any) {
      Toast.show({ type: 'error', text1: 'Error al registrarse', text2: e.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <SASHeader onBack={() => router.back()} />
      <ScreenShell>

        <SubHeader title="Crear cuenta" subtitle={muni ? `Municipio: ${muni.name} (${muni.code})` : ''} />

        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">

            {muni && (
              <AlertBanner type="info" message={`Se creará su cuenta en la base de datos del ${muni.name}.`} />
            )}

            <Card title="Información personal" icon="person-outline">
              <Controller control={control} name="firstName" render={({ field }) => (
                <FormField label="Nombre" required value={field.value ?? ''} onChangeText={field.onChange} error={errors.firstName?.message} autoCapitalize="words" />
              )} />
              <Controller control={control} name="middleName" render={({ field }) => (
                <FormField label="Segundo nombre" value={field.value ?? ''} onChangeText={field.onChange} autoCapitalize="words" />
              )} />
              <Controller control={control} name="lastName1" render={({ field }) => (
                <FormField label="Primer apellido" required value={field.value ?? ''} onChangeText={field.onChange} error={errors.lastName1?.message} autoCapitalize="words" />
              )} />
              <Controller control={control} name="lastName2" render={({ field }) => (
                <FormField label="Segundo apellido" value={field.value ?? ''} onChangeText={field.onChange} autoCapitalize="words" />
              )} />
            </Card>

            <Card title="Información de acceso" icon="lock-closed-outline">
              <Controller control={control} name="email" render={({ field }) => (
                <FormField label="Correo electrónico" required value={field.value ?? ''} onChangeText={field.onChange} error={errors.email?.message} keyboardType="email-address" autoCapitalize="none" />
              )} />
              <Controller control={control} name="phone" render={({ field }) => (
                <FormField label="Teléfono" required value={field.value ?? ''} onChangeText={field.onChange} error={errors.phone?.message} keyboardType="phone-pad" />
              )} />
              <Controller control={control} name="password" render={({ field }) => (
                <FormField label="Contraseña" required value={field.value ?? ''} onChangeText={field.onChange} error={errors.password?.message} secureTextEntry autoCapitalize="none" />
              )} />
              <Controller control={control} name="confirm" render={({ field }) => (
                <FormField label="Confirmar contraseña" required value={field.value ?? ''} onChangeText={field.onChange} error={errors.confirm?.message} secureTextEntry autoCapitalize="none" />
              )} />
            </Card>

            <Text style={styles.terms}>
              Al crear su cuenta acepta que la información provista sea usada para el proceso de solicitud de asistencia de vivienda bajo el programa Sección 8.
            </Text>

          </ScrollView>
        </KeyboardAvoidingView>

        <FooterActions>
          <Button
              label="Cancelar"
              variant="secondary"
              onPress={() => router.back()}
              style={CommonButtonStyles.footerLeft}
          />
          <Button label="Crear cuenta" icon="person-add-outline" loading={loading} onPress={handleSubmit(onSubmit)} style={CommonButtonStyles.footerRight} />
        </FooterActions>
      </ScreenShell>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: Colors.bgPage },
  scroll: { padding: Spacing.lg, paddingBottom: 40 },
  terms:  { fontSize: 11, color: Colors.textMuted, textAlign: 'center', lineHeight: 17, marginTop: Spacing.sm },
});
