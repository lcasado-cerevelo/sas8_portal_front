// app/(app)/dashboard.tsx
import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, RefreshControl,
  TouchableOpacity, ActivityIndicator, Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { api } from '../../src/services/api';
import { useAuthStore, useAppStore, useConfigStore } from '../../src/services/store';
import {
  Application, StatusHistory, AppComment,
  DocRequested, WaitListInfo,
} from '../../src/types';
import {
  SASHeader, SubHeader, Card, Button, AlertBanner,
  StatusBadge, InfoRow, Divider,
} from '../../src/components/ui';
import { Colors } from '../../src/theme/colors';
import { Spacing, Radius } from '../../src/theme/typography';
import { ScreenShell } from "@/components/ui/ScreenShell";

type Tab = 'resumen' | 'estatus' | 'documentos' | 'comentarios';

export default function DashboardScreen() {
  const router = useRouter();
  const { user, client, clearAuth } = useAuthStore();
  const { application, setApplication } = useAppStore();
  const { getConfigValue } = useConfigStore();

  const [tab,        setTab]        = useState<Tab>('resumen');
  const [loading,    setLoading]    = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [history,    setHistory]    = useState<StatusHistory[]>([]);
  const [comments,   setComments]   = useState<AppComment[]>([]);
  const [docs,       setDocs]       = useState<DocRequested[]>([]);
  const [waitlist,   setWaitlist]   = useState<WaitListInfo | null>(null);

  const draftId = parseInt(getConfigValue('PORTAL_STATUS_DRAFT_ID') ?? '75', 10);

  const loadData = useCallback(async () => {
    try {
      let app = await api.getMyApplication();
      if (!app) {
        const draft = await api.getApplicationDraft();
        const hasActiveDraft = draft && !(draft.DEL_FLAG ?? draft.delFlag ?? false);
        if (hasActiveDraft) {
          app = {
            applicationId: 0,
            statusId: draftId,
            statusNm: 'Borrador',
            createdAt: draft.CREATE_DT ?? draft.createDt ?? new Date().toISOString(),
            isEditable: true,
          } as any;
        }
      }
      setApplication(app);
      if (app && app.applicationId > 0) {
        const [hist, comms, docsData, wl] = await Promise.allSettled([
          api.getHistory(app.applicationId),
          api.getComments(app.applicationId),
          api.getDocuments(app.applicationId),
          api.getWaitlist(app.applicationId),
        ]);
        if (hist.status     === 'fulfilled') setHistory(hist.value);
        if (comms.status    === 'fulfilled') setComments(comms.value);
        if (docsData.status === 'fulfilled') setDocs(docsData.value);
        if (wl.status       === 'fulfilled') setWaitlist(wl.value);
      }
    } catch (e: any) {
      Toast.show({ type: 'error', text1: 'Error cargando datos', text2: e.message });
    }
  }, []);

  useEffect(() => {
    loadData().finally(() => setLoading(false));
    api.getConfig().then((c) => useConfigStore.getState().setConfig(c)).catch(() => {});
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }, [loadData]);

  const handleLogout = async () => {
    await api.logout();
    clearAuth();
    router.replace('/');
  };

  const TABS: { id: Tab; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
    { id: 'resumen',     label: 'Resumen',     icon: 'home-outline' },
    { id: 'estatus',     label: 'Estatus',     icon: 'git-branch-outline' },
    { id: 'documentos',  label: 'Documentos',  icon: 'document-text-outline' },
    { id: 'comentarios', label: 'Comentarios', icon: 'chatbubble-outline' },
  ];

  if (loading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: Colors.bgPage }} edges={['top']}>
        <SASHeader client={client} onLogout={handleLogout} />
        <ScreenShell>
          <View style={styles.center}><ActivityIndicator color={Colors.teal} size="large" /></View>
        </ScreenShell>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <SASHeader client={client} onLogout={handleLogout} subtitle={client?.name} />
      <ScreenShell>

        {/* Hero welcome band */}
        <View style={styles.webShell}>
        <View style={styles.heroBand}>
          <View style={styles.heroAvatar}>
            <Ionicons name="person" size={20} color={Colors.primaryMid} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroGreeting}>Hola, {user?.firstName}</Text>
            <Text style={styles.heroSub}>Portal de Solicitudes · Sección 8</Text>
          </View>
        </View>

        </View>

        {/* Tab bar */}
        <View style={styles.webShell}>
        <View style={styles.tabBar}>
          {TABS.map(({ id, label, icon }) => (
            <TouchableOpacity
              key={id}
              style={[styles.tabBtn, tab === id && styles.tabBtnActive]}
              onPress={() => setTab(id)}
            >
              <Ionicons name={icon} size={16} color={tab === id ? Colors.teal : Colors.textMuted} />
              <Text style={[styles.tabTxt, tab === id && styles.tabTxtActive]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[styles.content, Platform.OS === 'web' && styles.webContent]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.teal} />}
        >

          {/* ── RESUMEN TAB ── */}
          {tab === 'resumen' && (
            <>
              {!application ? (
                <View style={styles.noApp}>
                  <View style={styles.noAppIconWrap}>
                    <Ionicons name="document-text-outline" size={40} color={Colors.primary} />
                  </View>
                  <Text style={styles.noAppTxt}>No tiene una solicitud activa</Text>
                  <Text style={styles.noAppSub}>
                    Cree su solicitud para iniciar el proceso de asistencia de vivienda bajo el programa Sección 8.
                  </Text>
                  <Button
                    label="Crear solicitud nueva"
                    icon="add-circle-outline"
                    onPress={async () => {
                      try {
                        setApplication({
                          applicationId: 0,
                          statusId: draftId,
                          statusNm: 'Borrador',
                          isEditable: true,
                        } as any);
                        router.push('/application');
                      } catch (e: any) {
                        Toast.show({ type: 'error', text1: 'Error', text2: e.message });
                      }
                    }}
                    style={{ marginTop: Spacing.lg, alignSelf: 'stretch' }}
                    full
                  />
                </View>
              ) : (
                <>
                  {/* Status card with accent stripe */}
                  <View style={styles.statusCard}>
                    <View style={styles.statusCardStripe} />
                    <View style={styles.statusCardBody}>
                      <View style={styles.statusCardHeader}>
                        <Ionicons name="information-circle-outline" size={15} color={Colors.textSecondary} />
                        <Text style={styles.statusCardTitle}>Estado de solicitud</Text>
                      </View>
                      <InfoRow label="No. Solicitud" value={application.applicationNo ?? '—'} />
                      <InfoRow label="Fecha creación" value={new Date(application.createdAt).toLocaleDateString('es-PR')} />
                      <InfoRow
                        label="Estatus"
                        value={<StatusBadge statusId={application.statusId} statusNm={application.statusNm} draftId={draftId} />}
                      />
                      {!application.isEditable && (
                        <View style={{ marginTop: 10 }}>
                          <AlertBanner type="warning" message="Esta solicitud ya fue sometida o procesada por el municipio y no puede editarse." />
                        </View>
                      )}
                    </View>
                  </View>

                  {waitlist && (
                    <Card title="Lista de espera" icon="list-outline">
                      <View style={styles.waitlistBox}>
                        <Text style={styles.waitlistNum}>{waitlist.position}</Text>
                        <Text style={styles.waitlistLabel}>Su posición en lista</Text>
                      </View>
                      <Divider />
                      <InfoRow label="Total en lista" value={String(waitlist.totalInList)} />
                      <InfoRow label="Fecha registro"  value={new Date(waitlist.waitListDate).toLocaleDateString('es-PR')} />
                    </Card>
                  )}

                  <View style={styles.actionRow}>
                    {application.isEditable && (
                      <Button
                        label="Editar solicitud"
                        icon="create-outline"
                        variant="primary"
                        onPress={() => router.push('/application')}
                        style={{ flex: 1 }}
                      />
                    )}
                    <Button
                        label="Ver detalles"
                        icon="eye-outline"
                        variant="secondary"
                        onPress={() => router.push({
                          pathname: '/application',
                          params: { mode: 'details' },
                        })}
                        style={{ flex: 1 }}
                    />
                  </View>
                </>
              )}
            </>
          )}

          {/* ── ESTATUS TAB ── */}
          {tab === 'estatus' && (
            <Card title="Historial de estatus" icon="git-branch-outline">
              {history.length === 0 ? (
                <View style={styles.emptyWrap}>
                  <Ionicons name="git-branch-outline" size={32} color={Colors.border} />
                  <Text style={styles.emptyTxt}>No hay historial disponible.</Text>
                </View>
              ) : (
                <View style={{ paddingLeft: 6 }}>
                  {history.map((h, i) => (
                    <View key={h.pApplicationStatHistId} style={styles.histItem}>
                      <View style={styles.histTrack}>
                        <View style={[styles.histDot, i === history.length - 1 && styles.histDotActive]} />
                        {i < history.length - 1 && <View style={styles.histLine} />}
                      </View>
                      <View style={styles.histContent}>
                        <Text style={styles.histStatus}>{h.statusNm}</Text>
                        <Text style={styles.histDate}>{new Date(h.statusDt).toLocaleDateString('es-PR')}</Text>
                        {h.commentChanged && <Text style={styles.histComment}>{h.commentChanged}</Text>}
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </Card>
          )}

          {/* ── DOCUMENTOS TAB ── */}
          {tab === 'documentos' && (
            <Card title="Documentos requeridos" icon="document-text-outline">
              {docs.length === 0 ? (
                <View style={styles.emptyWrap}>
                  <Ionicons name="document-text-outline" size={32} color={Colors.border} />
                  <Text style={styles.emptyTxt}>No hay documentos requeridos en este momento.</Text>
                </View>
              ) : (
                docs.map((d, i) => (
                  <View key={d.pDocRequestedId}>
                    {i > 0 && <Divider />}
                    <View style={styles.docItem}>
                      <View style={styles.docIconWrap}>
                        <Ionicons name="document-attach-outline" size={18} color={Colors.primary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.docName}>{d.docName}</Text>
                        <Text style={styles.docDesc}>{d.description}</Text>
                        <View style={styles.docRow}>
                          <Text style={styles.docMeta}>Solicitado: {new Date(d.dateRequested).toLocaleDateString('es-PR')}</Text>
                          {d.dateDue && <Text style={styles.docMeta}>Vence: {new Date(d.dateDue).toLocaleDateString('es-PR')}</Text>}
                          <View style={[styles.docBadge, d.docStatus === 'Expired' && styles.docBadgeExpired]}>
                            <Text style={styles.docBadgeTxt}>{d.docStatus === 'Expired' ? 'Expirado' : 'Pendiente'}</Text>
                          </View>
                        </View>
                      </View>
                    </View>
                  </View>
                ))
              )}
            </Card>
          )}

          {/* ── COMENTARIOS TAB ── */}
          {tab === 'comentarios' && (
            <Card title="Comentarios visibles" icon="chatbubble-outline">
              <AlertBanner type="info" message="Solo se muestran comentarios que el municipio ha marcado como visibles para el solicitante." />
              {comments.length === 0 ? (
                <View style={styles.emptyWrap}>
                  <Ionicons name="chatbubble-outline" size={32} color={Colors.border} />
                  <Text style={styles.emptyTxt}>No hay comentarios disponibles.</Text>
                </View>
              ) : (
                comments.map((c, i) => (
                  <View key={c.pCommentId}>
                    {i > 0 && <Divider />}
                    <View style={styles.commentItem}>
                      <View style={styles.commentAvatar}>
                        <Ionicons name="person-outline" size={12} color={Colors.primary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <View style={styles.commentMeta}>
                          <Text style={styles.commentAuthor}>{c.authorNm}</Text>
                          <Text style={styles.commentDate}>{new Date(c.createDt).toLocaleDateString('es-PR')}</Text>
                        </View>
                        <Text style={styles.commentText}>{c.commentDescr}</Text>
                      </View>
                    </View>
                  </View>
                ))
              )}
            </Card>
          )}
        </ScrollView>
      </ScreenShell>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: Colors.bgPage },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  // Hero welcome
  heroBand:     { backgroundColor: Colors.primaryMid, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: Spacing.lg, paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: Colors.teal },
  heroAvatar:   { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  heroGreeting: { fontSize: 15, fontWeight: '700', color: Colors.textWhite },
  heroSub:      { fontSize: 11, color: Colors.textWhiteMuted, marginTop: 1 },

  // Tab bar
  tabBar:       { flexDirection: 'row', backgroundColor: Colors.bgCard, borderBottomWidth: 1, borderBottomColor: Colors.border },
  tabBtn:       { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 10 },
  tabBtnActive: { borderBottomWidth: 2, borderBottomColor: Colors.teal },
  tabTxt:       { fontSize: 10, color: Colors.textMuted, fontWeight: '500' },
  tabTxtActive: { color: Colors.teal, fontWeight: '700' },

  content: { padding: Spacing.lg, paddingBottom: 40 },
  webShell: { width: '100%', maxWidth: Platform.OS === 'web' ? 1100 : undefined, alignSelf: 'center' },
  webContent: { width: '100%', maxWidth: Platform.OS === 'web' ? 1100 : undefined, alignSelf: 'center' },

  // No application
  noApp:        { alignItems: 'center', paddingVertical: 36, paddingHorizontal: Spacing.lg },
  noAppIconWrap:{ width: 72, height: 72, borderRadius: 36, backgroundColor: Colors.bgCard, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.lg },
  noAppTxt:     { fontSize: 17, fontWeight: '700', color: Colors.primary, textAlign: 'center', marginBottom: 8 },
  noAppSub:     { fontSize: 13, color: Colors.textSecondary, textAlign: 'center', lineHeight: 20 },

  // Status card with left stripe
  statusCard:       { backgroundColor: Colors.bgCard, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.sm, marginBottom: Spacing.md, overflow: 'hidden', flexDirection: 'row' },
  statusCardStripe: { width: 4, backgroundColor: Colors.teal },
  statusCardBody:   { flex: 1, padding: 14 },
  statusCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: Colors.borderLight },
  statusCardTitle:  { fontSize: 13, fontWeight: '600', color: Colors.primary },

  // Waitlist
  waitlistBox:   { alignItems: 'center', paddingVertical: 20 },
  waitlistNum:   { fontSize: 52, fontWeight: '800', color: Colors.primary, lineHeight: 58 },
  waitlistLabel: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },

  actionRow: { flexDirection: 'row', gap: 10, marginTop: Spacing.sm },

  // Empty state
  emptyWrap: { alignItems: 'center', paddingVertical: 28 },
  emptyTxt:  { fontSize: 13, color: Colors.textMuted, marginTop: 10, textAlign: 'center' },

  // History timeline
  histItem:      { flexDirection: 'row', gap: 12, marginBottom: 16 },
  histTrack:     { alignItems: 'center', width: 10 },
  histDot:       { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.border },
  histDotActive: { backgroundColor: Colors.teal },
  histLine:      { flex: 1, width: 2, backgroundColor: Colors.borderLight, marginTop: 2 },
  histContent:   { flex: 1, paddingBottom: 8 },
  histStatus:    { fontSize: 13, fontWeight: '600', color: Colors.textPrimary },
  histDate:      { fontSize: 11, color: Colors.textMuted, marginTop: 2 },
  histComment:   { fontSize: 12, color: Colors.textSecondary, marginTop: 4, fontStyle: 'italic' },

  // Documents
  docItem:         { flexDirection: 'row', gap: 12, paddingVertical: 4 },
  docIconWrap:     { width: 34, height: 34, borderRadius: Radius.sm, backgroundColor: Colors.bgCardHeader, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  docName:         { fontSize: 13, fontWeight: '600', color: Colors.textPrimary, marginBottom: 2 },
  docDesc:         { fontSize: 12, color: Colors.textSecondary, marginBottom: 6 },
  docRow:          { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  docMeta:         { fontSize: 11, color: Colors.textMuted },
  docBadge:        { backgroundColor: Colors.cyanBg, borderRadius: 3, paddingHorizontal: 8, paddingVertical: 2, borderWidth: 1, borderColor: Colors.cyan },
  docBadgeExpired: { backgroundColor: Colors.redBg, borderColor: Colors.red },
  docBadgeTxt:     { fontSize: 10, fontWeight: '700', color: Colors.textSecondary },

  // Comments
  commentItem:   { flexDirection: 'row', gap: 10, paddingVertical: 4 },
  commentAvatar: { width: 28, height: 28, borderRadius: 14, backgroundColor: Colors.bgCardHeader, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  commentMeta:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  commentAuthor: { fontSize: 13, fontWeight: '600', color: Colors.primary },
  commentDate:   { fontSize: 11, color: Colors.textMuted },
  commentText:   { fontSize: 13, color: Colors.textPrimary, lineHeight: 19 },
});
