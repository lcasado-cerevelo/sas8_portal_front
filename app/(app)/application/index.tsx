// app/(app)/application/index.tsx
// Metadata-driven application wizard.
// The screen is driven by MUNICIPIO_FORM_SCHEMA.JSON_SCHEMA and UI_SCHEMA.
// Form steps, table steps, lookups, API targets, columns, defaults and save mappings
// must come from JSON metadata so form changes do not require reinstalling the app.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  Switch, Alert, ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { NativeMetadataForm } from '../../../src/forms/NativeMetadataForm';

import { api } from '../../../src/services/api';
import {
  useAuthStore, useAppStore, useFormSchemaStore,
  useLookupStore, useConfigStore,
} from '../../../src/services/store';
import { LookupItem, PriorityCondition } from '../../../src/types';
import { EditableTable } from '../../../src/components/tables/EditableTable';
import {
  SASHeader, SubHeader, Card, Button, AlertBanner,
  FooterActions, InfoRow,
} from '../../../src/components/ui';
import { StepWizard } from '../../../src/components/ui/StepWizard';
import { Colors } from '../../../src/theme/colors';
import { Spacing } from '../../../src/theme/typography';

const FALLBACK_STEPS = [
  'Demográfico', 'Contacto', 'Dirección',
  'Familia', 'Ingresos', 'Activos',
  'Condiciones', 'Notas', 'Certificaciones', 'Revisión',
];

type MetadataTableConfig = {
  key: string;
  step: number;
  title: string;
  icon?: keyof typeof Ionicons.glyphMap;
  addLabel?: string;
  warningMsg?: string;
  disabledWhenEmptyTable?: string;
  sourceTable?: string;
  idFieldCandidates?: string[];
  options?: any;
  api: {
    select: string;
    insert: string;
    update: string;
    delete: string;
  };
  jsonSchema: any;
  uiSchema: any;
};

type MetadataComponentConfig = {
  type: 'conditions' | 'certifications' | 'review' | 'singleRecord' | 'spouse';
  step: number;
  title: string;
  icon?: keyof typeof Ionicons.glyphMap;
  options: any;
};

const labelOf = (items: LookupItem[], id?: any) =>
  items.find((i) => String(i.id) === String(id))?.name ?? String(id ?? '—');

export default function ApplicationFormScreen() {
  const router = useRouter();
  const { user, client } = useAuthStore();
  const { application, setApplication } = useAppStore();
  const { schema: formSchema, setSchema } = useFormSchemaStore();
  const { cache: lookupCache, setLookup, getLookup } = useLookupStore();
  const { getConfigValue } = useConfigStore();
  const scrollRef = useRef<ScrollView>(null);

  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState<any>(() => applyFormDefaults({}, undefined, user));

  const params = useLocalSearchParams();
  const viewDetailsMode = params.mode === 'details';

  const [formErrors, setFormErrors] = useState<any[]>([]);
  const [tableData, setTableData] = useState<Record<string, any[]>>({});
  const [singleRecordData, setSingleRecordData] = useState<Record<string, any>>({});
  const [singleRecordErrors, setSingleRecordErrors] = useState<Record<string, any[]>>({});
  const [conditions, setConditions] = useState<PriorityCondition[]>([]);
  const [priorityTypes, setPriorityTypes] = useState<LookupItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [incomeLimitResult, setIncomeLimitResult] = useState<any>(null);

  const appId = application?.applicationId ?? 0;
  const draftMode = appId <= 0;
  const clientId = user?.clientId ?? 1;
  const draftId = parseInt(getConfigValue('PORTAL_STATUS_DRAFT_ID') ?? '75', 10);
  const isLocked = appId > 0 && application?.statusId !== draftId;
  const isSubmittedView = appId > 0;
  const footerBackButtonStyle =
      Platform.OS === 'web'
          ? { flex: 0, paddingHorizontal: 16, minWidth: 140, maxWidth: 180, marginLeft: 20 }
          : { flex: 0, paddingHorizontal: 16 };

  const footerNextButtonStyle =
      Platform.OS === 'web'
          ? { flex: 0, minWidth: 180, maxWidth: 220, marginRight: 20 }
          : { flex: 1 };

  const jsonSchema = formSchema?.jsonSchema as any ?? {};
  const uiSchema = formSchema?.uiSchema as any ?? {};

  const tableConfigs = useMemo(() => extractTableConfigs(uiSchema), [uiSchema]);
  const componentConfigs = useMemo(() => extractComponentConfigs(uiSchema), [uiSchema]);

  const steps = useMemo(
    () => buildStepLabels(uiSchema, tableConfigs, componentConfigs, FALLBACK_STEPS),
    [uiSchema, tableConfigs, componentConfigs]
  );

  const enhancedUiSchema = useMemo(
    () => buildUiSchemaForStep(uiSchema, step),
    [uiSchema, step]
  );

  const stepKeys = useMemo(
    () => getPropertyNamesFromUiSchema(enhancedUiSchema),
    [enhancedUiSchema]
  );

  const enhancedJsonSchema = useMemo(
    () => buildStepJsonSchema(jsonSchema, lookupCache, tableData, stepKeys),
    [jsonSchema, lookupCache, tableData, stepKeys]
  );

  const stepTitle = useMemo(
    () => getStepCardTitle(step, enhancedUiSchema, steps),
    [step, enhancedUiSchema, steps]
  );

  const currentTables = useMemo(
    () => tableConfigs.filter((cfg) => cfg.step === step),
    [tableConfigs, step]
  );

  const currentComponents = useMemo(
    () => componentConfigs.filter((cfg) => cfg.step === step),
    [componentConfigs, step]
  );


  const persistDraftState = async (nextFormData = formData, nextTableData = tableData, nextSingleRecordData = singleRecordData, nextConditions = conditions, nextStep = step) => {
    const payload = {
      formData: nextFormData,
      tableData: nextTableData,
      singleRecordData: nextSingleRecordData,
      conditions: nextConditions,
      completedSteps: Array.from(completedSteps),
    };
    await api.saveApplicationDraft({
      formVersion: String((formSchema as any)?.formVersion ?? 'metadata'),
      currentStep: nextStep,
      jsonData: JSON.stringify(payload),
      notes: nextFormData?.notes,
      certificationsJson: nextFormData?.certifications,
    });
  };

  const rebuildDraftMembers = (baseTables = tableData, nextFormData = formData, nextSingleRecordData = singleRecordData) => {
    const membersTable = tableConfigs.find((t) => t.key === 'members' || t.options?.isHeadSource);
    if (!membersTable) return baseTables;

    // IMPORTANTE:
    // La tabla visible de Composición Familiar NO debe incluir el jefe de familia
    // ni el cónyuge automático. Esa tabla muestra solamente los familiares
    // añadidos manualmente con "Agregar familiar".
    //
    // Para los dropdowns de Ingresos y Activos sí se necesita una lista completa
    // de miembros del hogar. Esa lista se guarda en una llave interna que no se
    // renderiza como tabla: __householdLookupRows.
    const familyRowsOnly = (baseTables[membersTable.key] ?? []).filter((row) => {
      const rel = Number(getValueByCandidates(row, ['fRelationCodeId', 'relationCodeId', 'F_RELATION_CODE_ID']));
      const id = Number(getValueByCandidates(row, ['__recordId', 'P_APPLICATION_MEMBER_ID', 'pApplicationMemberId']));
      return rel !== 1 && rel !== 2 && id !== -1 && id !== -2;
    });

    const head = buildHeadMemberDraftRow(nextFormData);
    const spouseCfg = componentConfigs.find((c) => c.type === 'spouse');
    const spouseKey = spouseCfg?.options?.key ?? spouseCfg?.title;
    const spouseData = spouseKey ? nextSingleRecordData[spouseKey] : undefined;
    const spouseVisible = spouseCfg ? componentVisible(spouseCfg, nextFormData, lookupCache) : false;
    const spouse = spouseVisible && spouseData ? buildSpouseDraftRow(spouseData) : null;

    return {
      ...baseTables,
      [membersTable.key]: familyRowsOnly,
      __householdLookupRows: [head, ...(spouse ? [spouse] : []), ...familyRowsOnly],
    };
  };

  const refreshIncomeLimit = async (nextTableData = tableData) => {
    try {
      const householdRows = nextTableData.__householdLookupRows ?? nextTableData.members ?? [];
      const familySize = householdRows.length;

      const incomes = nextTableData.incomes ?? [];
      const annualNetIncome = incomes.reduce((sum, row) => {
        const calculated = applyIncomeCalculations(row, lookupCache);
        return sum + Number(getValueByCandidates(calculated, [
          'netIncome',
          'NetIncome',
          'NET_INCOME'
        ]) ?? 0);
      }, 0);

      if (familySize <= 0) {
        setIncomeLimitResult(null);
        return;
      }

      const result = await api.getIncomeLimit(appId ?? 0, familySize, annualNetIncome);
      setIncomeLimitResult(result);
    } catch {
      setIncomeLimitResult(null);
    }
  };
  useEffect(() => {
    const hasFrequencyLookup =
        (lookupCache.IncomeFrecuency?.length ?? 0) > 0 ||
        (lookupCache.IncomeFrequency?.length ?? 0) > 0;

    const hasIncomes = (tableData.incomes?.length ?? 0) > 0;

    if (!hasFrequencyLookup || !hasIncomes) return;

    refreshIncomeLimit(tableData);
  }, [lookupCache.IncomeFrecuency, lookupCache.IncomeFrequency, tableData.incomes]);

  const [navigatingStep, setNavigatingStep] = useState(false);
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());

  useEffect(() => {
    setFormData((prev: any) => {
      if (prev.PostalSameAsPhys !== undefined) return prev;

      return {
        ...prev,
        PostalSameAsPhys: true,
      };
    });
  }, []);

  useEffect(() => {
    (async () => {
      try {
        let activeFormSchema = formSchema;
        if (!activeFormSchema) {
          activeFormSchema = await api.getFormSchema(clientId);
          setSchema(activeFormSchema);
        }

        setFormData((prev: any) => applyFormDefaults(prev, activeFormSchema?.jsonSchema, user));

        const activeJsonSchema = activeFormSchema?.jsonSchema as any;
        const activeUiSchema = activeFormSchema?.uiSchema as any;
        const activeTableConfigs = extractTableConfigs(activeUiSchema);
        const activeComponentConfigs = extractComponentConfigs(activeUiSchema);

        const lookupTypes = Array.from(new Set([
          ...extractLookupTypes(activeJsonSchema),
          ...activeTableConfigs.flatMap((cfg) => extractLookupTypes(cfg.jsonSchema)),
          ...activeComponentConfigs.flatMap((cfg) => extractLookupTypes(cfg.options?.jsonSchema)),
          'PriorityType',
        ].filter(Boolean)));

        await Promise.all(lookupTypes.map(async (t) => {
          if (!getLookup(t)) {
            const items = await api.getLookup(t);
            setLookup(t, items);
          }
        }));

        const priority = getLookup('PriorityType') ?? await api.getLookup('PriorityType');
        setPriorityTypes(priority);
        if (!getLookup('PriorityType')) setLookup('PriorityType', priority);

        if (appId > 0) {
          const appDetail = await api.getApplicationDetail(appId);

          const nextForm = {
            ...applyFormDefaults({}, activeJsonSchema, user),
            ...readFormDataFromSource(activeJsonSchema, appDetail),
          };

          // ── DIRECCIONES ─────────────────────────────────────────────
          const physAddressId = Number(getValueByCandidates(appDetail, [
            'F_PHIS_ADD_ID',
            'fPhisAddId',
            'physAddressId',
            'PhysAddressId'
          ]) ?? 0);

          const postAddressId = Number(getValueByCandidates(appDetail, [
            'F_POST_ADD_ID',
            'fPostAddId',
            'postAddressId',
            'PostAddressId'
          ]) ?? 0);

          const physAddress = physAddressId > 0 ? await api.getAddress(physAddressId) : null;
          const postAddress = postAddressId > 0 ? await api.getAddress(postAddressId) : null;

          const physMapped = mapAddressToFormFields(physAddress, 'phys');
          const postMapped = mapAddressToFormFields(postAddress, 'postal');

          Object.assign(nextForm, physMapped);

          const samePostal = addressesAreSame(physAddress, postAddress);

          nextForm.postalSameAsPhys = samePostal;

          if (samePostal) {
            nextForm.postalAddress1 = nextForm.physAddress1;
            nextForm.postalAddress2 = nextForm.physAddress2;
            nextForm.postalZip = nextForm.physZip;
            nextForm.postalCityId = nextForm.physCityId;
          } else {
            Object.assign(nextForm, postMapped);
          }

          // ── TABLAS APPLICATION: miembros, ingresos, activos ──────────
          const nextTableData: Record<string, any[]> = {};

          await Promise.all(activeTableConfigs.map(async (cfg) => {
            try {
              const rows = await metadataRequest('GET', cfg.api.select, { appId });
              nextTableData[cfg.key] = Array.isArray(rows) ? rows : [];
            } catch {
              nextTableData[cfg.key] = [];
            }
          }));

          // ── MIEMBROS: separar jefe/cónyuge DESPUÉS de cargar incomes ─
          const membersTable = activeTableConfigs.find((cfg) => cfg.key === 'members' || cfg.options?.isHeadSource);
          let nextSingleRecordData: Record<string, any> = {};

          if (membersTable) {
            const normalizedMemberSchema = normalizeSchemaLookups(
                membersTable.jsonSchema,
                lookupCache,
                nextTableData
            );

            const mappedMembers = mapRowsForTable(
                nextTableData[membersTable.key] ?? [],
                normalizedMemberSchema,
                membersTable.idFieldCandidates
            );

            const head = mappedMembers.find((m) =>
                Number(getValueByCandidates(m, [
                  'fRelationCodeId',
                  'relationCodeId',
                  'F_RELATION_CODE_ID'
                ])) === 1
            );

            const spouse = mappedMembers.find((m) =>
                Number(getValueByCandidates(m, [
                  'fRelationCodeId',
                  'relationCodeId',
                  'F_RELATION_CODE_ID'
                ])) === 2
            );

            const familyOnly = mappedMembers.filter((m) => {
              const rel = Number(getValueByCandidates(m, [
                'fRelationCodeId',
                'relationCodeId',
                'F_RELATION_CODE_ID'
              ]));

              return rel !== 1 && rel !== 2;
            });

            // El jefe llena paso demográfico
            if (head) {
              Object.assign(nextForm, readFormDataFromSource(activeJsonSchema, head));
            }

            // IMPORTANTE:
            // Para ingresos/activos el lookup necesita TODOS los miembros,
            // incluyendo jefe y cónyuge.
            nextTableData.__householdLookupRows = [
              ...(head ? [head] : []),
              ...(spouse ? [spouse] : []),
              ...familyOnly,
            ];

            // Pero la tabla visible de composición familiar NO debe mostrar jefe/cónyuge.
            nextTableData[membersTable.key] = familyOnly;

            // El cónyuge va al componente spouse
            const spouseCfg = activeComponentConfigs.find((c) => c.type === 'spouse');

            if (spouseCfg && spouse) {
              const spouseKey = spouseCfg.options?.key ?? spouseCfg.title;
              nextSingleRecordData[spouseKey] = spouse;
            }
          }

          // ── NOTAS Y CERTIFICACIONES DESDE DRAFT PORTAL ───────────────
          const draft = await api.getApplicationDraft();
          let draftPayload: any = null;
          const rawJson = draft?.JSON_DATA ?? draft?.jsonData ?? draft?.JsonData;

          if (rawJson) {
            try {
              draftPayload = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
            } catch {
              draftPayload = null;
            }
          }

          const draftNotes = draftPayload?.formData?.notes ?? draft?.NOTES ?? draft?.notes;
          const draftCertifications =
              draftPayload?.formData?.certifications ??
              draft?.CERTIFICATIONS_JSON ??
              draft?.certificationsJson;

          if (draftNotes !== undefined) nextForm.notes = draftNotes;
          if (draftCertifications !== undefined) nextForm.certifications = draftCertifications;

          const incomesTable = activeTableConfigs.find((cfg) => cfg.key === 'incomes');
          if (incomesTable) {
            const normalizedIncomeSchema = normalizeSchemaLookups(
                incomesTable.jsonSchema,
                lookupCache,
                nextTableData
            );

            nextTableData[incomesTable.key] = mapRowsForTable(
                nextTableData[incomesTable.key] ?? [],
                normalizedIncomeSchema,
                incomesTable.idFieldCandidates
            ).map((row) => applyIncomeCalculations(row, lookupCache));
          }

          const assetsTable = activeTableConfigs.find((cfg) => cfg.key === 'assets');
          if (assetsTable) {
            const normalizedAssetsSchema = normalizeSchemaLookups(
                assetsTable.jsonSchema,
                lookupCache,
                nextTableData
            );

            nextTableData[assetsTable.key] = mapRowsForTable(
                nextTableData[assetsTable.key] ?? [],
                normalizedAssetsSchema,
                assetsTable.idFieldCandidates
            );
          }
          // ── SET FINAL ────────────────────────────────────────────────
          setFormData(nextForm);
          setTableData(nextTableData);

          nextSingleRecordData = {
            ...buildSingleRecordState(
                activeComponentConfigs.filter((c) => c.type !== 'spouse'),
                activeTableConfigs,
                nextTableData,
                lookupCache
            ),
            ...nextSingleRecordData,
          };

          setSingleRecordData(nextSingleRecordData);

          await refreshIncomeLimit(nextTableData);

          // ── CONDITIONS ───────────────────────────────────────────────
          const conditionsConfig = activeComponentConfigs.find((c) => c.type === 'conditions');

          if (conditionsConfig?.options?.api?.select) {
            try {
              const rows = await metadataRequest('GET', conditionsConfig.options.api.select, { appId });
              setConditions(mapConditions(rows));
            } catch {
              setConditions([]);
            }
          } else {
            try {
              setConditions(mapConditions(await api.getConditions(appId)));
            } catch {
              setConditions([]);
            }
          }
        } else {
          const emptyTables = Object.fromEntries(activeTableConfigs.map((cfg) => [cfg.key, []]));
          const draft = await api.getApplicationDraft();
          let draftPayload: any = null;
          const rawJson = draft?.JSON_DATA ?? draft?.jsonData ?? draft?.JsonData;
          if (rawJson) {
            try { draftPayload = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson; } catch { draftPayload = null; }
          }
          const nextForm = applyFormDefaults(draftPayload?.formData ?? {}, activeJsonSchema, user);
          const nextTables = draftPayload?.tableData ?? emptyTables;
          const nextSingle = draftPayload?.singleRecordData ?? buildSingleRecordState(activeComponentConfigs, activeTableConfigs, nextTables, lookupCache);
          setFormData(nextForm);
          setTableData(nextTables);
          await refreshIncomeLimit(nextTables);
          setSingleRecordData(nextSingle);
          setConditions(Array.isArray(draftPayload?.conditions) ? draftPayload.conditions : []);
          if (Array.isArray(draftPayload?.completedSteps)) setCompletedSteps(new Set(draftPayload.completedSteps));
          if (Number.isFinite(Number(draft?.CURRENT_STEP ?? draft?.currentStep))) setStep(Number(draft?.CURRENT_STEP ?? draft?.currentStep));
        }
      } catch (e: any) {
        Toast.show({ type: 'error', text1: 'Error cargando datos', text2: e.message });
      } finally {
        setLoading(false);
      }
    })();
  }, [appId]);

  const saveCurrentStep = async () => {
    if (isLocked) return;
    setSaving(true);
    try {
      let workingTableData = tableData;
      if (draftMode) {
        workingTableData = rebuildDraftMembers(tableData, formData, singleRecordData);
        setTableData(workingTableData);
        await persistDraftState(formData, workingTableData, singleRecordData, conditions, step);
      } else if (stepKeys.length > 0) {
        await api.saveApplication(appId, buildSaveApplicationPayload(jsonSchema, formData));

        const membersTable = tableConfigs.find((t) => t.key === 'members' || t.options?.isHeadSource);
        if (membersTable?.api?.select) {
          try {
            const freshMembers = await metadataRequest('GET', membersTable.api.select, { appId });
            setTableData((prev) => ({ ...prev, [membersTable.key]: Array.isArray(freshMembers) ? freshMembers : [] }));
          } catch { }
        }
      }

      for (const cfg of currentComponents.filter((c) => c.type === 'singleRecord' || c.type === 'spouse')) {
        if (!componentVisible(cfg, formData, lookupCache)) continue;
        const tableKey = cfg.options?.tableKey ?? cfg.options?.saveAsTable ?? cfg.options?.sourceTable;
        const table = tableConfigs.find((t) => t.key === tableKey);
        if (table) {
          const key = cfg.options?.key ?? cfg.title;
          const normalizedSchema = normalizeSchemaLookups(table.jsonSchema, lookupCache, workingTableData);
          const data = singleRecordData[key] ?? buildSingleRecordDefaults(cfg, normalizedSchema, lookupCache);
          const validation = validateCurrentStep(normalizedSchema, data);
          setSingleRecordErrors((prev) => ({ ...prev, [key]: validation.errors }));
          if (!validation.valid) throw new Error(`Complete la sección ${cfg.title}.`);
        }
        if (draftMode) {
          workingTableData = upsertSingleRecordInDraftTable(cfg, tableConfigs, workingTableData, singleRecordData, lookupCache);
          setTableData(workingTableData);
          await persistDraftState(formData, workingTableData, singleRecordData, conditions, step);
        } else {
          await saveSingleRecord(cfg, tableConfigs, tableData, singleRecordData, setTableData, appId, lookupCache);
        }
      }
    } catch (e: any) {
      Toast.show({ type: 'error', text1: 'Error guardando', text2: e.message });
      throw e;
    } finally {
      setSaving(false);
    }
  };

  const goNext = async () => {
    if (navigatingStep || saving) return;
    if (isSubmittedView) {
      setStep((s) => Math.min(s + 1, steps.length - 1));
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    if (stepKeys.length > 0) {
      const result = validateCurrentStep(enhancedJsonSchema, formData);
      setFormErrors(result.errors);
      if (!result.valid) {
        Toast.show({ type: 'error', text1: 'Corrija los errores de este paso antes de continuar' });
        return;
      }
    }

    setNavigatingStep(true);
    try {
      await saveCurrentStep();
      setCompletedSteps((prev) => {
        const next = new Set(prev);
        next.add(step);
        return next;
      });
      setStep((s) => Math.min(s + 1, steps.length - 1));
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    } catch {
    } finally {
      setNavigatingStep(false);
    }
  };

  const goBack = async () => {
    if (navigatingStep || saving) return;

    setNavigatingStep(true);
    try {
      setStep((s) => Math.max(s - 1, 0));
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    } finally {
      setNavigatingStep(false);
    }
  };

  const handleWizardStepPress = async (targetStep: number) => {
    if (targetStep === step) return;
    if (navigatingStep || saving) return;
    if (isSubmittedView) {
      setStep(targetStep);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    // Solo se puede navegar por click hacia pasos ya completados.
    // Antes de abandonar el paso actual, se valida y se guarda el borrador del paso actual.
    if (!isSubmittedView && !completedSteps.has(targetStep)) return;

    if (stepKeys.length > 0) {
      const result = validateCurrentStep(enhancedJsonSchema, formData);
      setFormErrors(result.errors);
      if (!result.valid) {
        Toast.show({ type: 'error', text1: 'Corrija los errores de este paso antes de cambiar de paso' });
        return;
      }
    }

    setNavigatingStep(true);
    try {
      await saveCurrentStep();
      setCompletedSteps((prev) => {
        const next = new Set(prev);
        next.add(step);
        return next;
      });
      setStep(targetStep);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    } catch {
      // saveCurrentStep ya muestra el error correspondiente.
    } finally {
      setNavigatingStep(false);
    }
  };

  const handleSubmit = async () => {
    // En modo borrador/new application appId es 0. No se puede salir aquí,
    // porque precisamente al someter se crea la solicitud final en APPLICATION.
    if (!draftMode && !appId) return;
    const doSubmit = async () => {
      setSaving(true);
      try {

        const finalAppId = await createFinalApplicationFromDraft(jsonSchema, formData, tableConfigs, tableData, conditions, lookupCache);
        await api.submitApplication(finalAppId);

        if (draftMode) {
          await api.markApplicationDraftSubmitted(finalAppId);
        }

        const freshApplication = await api.getMyApplication();
        if (freshApplication) {
          setApplication(freshApplication);
        } else {
          setApplication({
            ...(application ?? {}),
            applicationId: finalAppId,
            isEditable: false,
          } as any);
        }

        router.replace('/(app)/application/submitted');
      } catch (e: any) {
        Toast.show({
          type: 'error',
          text1: 'Error al someter',
          text2: e.message,
        });
      } finally {
        setSaving(false);
      }
    };

    if (Platform.OS === 'web') {
      const ok = window.confirm(
          '¿Está seguro que desea someter su solicitud? Una vez sometida no podrá editarla.'
      );

      if (ok) {
        await doSubmit();
      }

      return;
    }

    Alert.alert(
        'Someter solicitud',
        '¿Está seguro que desea someter su solicitud? Una vez sometida no podrá editarla.',
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Someter',
            style: 'destructive',
            onPress: doSubmit,
          },
        ]
    );
  };

  const selectedConditions = useMemo(
    () => new Set(conditions.map((c) => c.pPriorityId)),
    [conditions]
  );

  const toggleCondition = async (config: MetadataComponentConfig, priorityId: number) => {
    if (isLocked) return;
    const updated = new Set(selectedConditions);
    if (updated.has(priorityId)) updated.delete(priorityId);
    else updated.add(priorityId);

    try {
      const priorityTypeString = Array.from(updated).join(',');
      const nextConditions = Array.from(updated).map((id) => {
        const pt = priorityTypes.find((p) => p.id === id);
        return { isSelected: true, pPriorityId: id, priorityNm: pt?.name ?? '', priorityPoint: 0 };
      });
      if (draftMode) {
        setConditions(nextConditions);
        await persistDraftState(formData, tableData, singleRecordData, nextConditions, step);
        return;
      }
      const path = config.options?.api?.save;
      if (path) await metadataRequest('PUT', path, { appId }, { priorityTypeString });
      else await api.saveConditions(appId, priorityTypeString);

      setConditions(Array.from(updated).map((id) => {
        const pt = priorityTypes.find((p) => p.id === id);
        return { isSelected: true, pPriorityId: id, priorityNm: pt?.name ?? '', priorityPoint: 0 };
      }));
    } catch (e: any) {
      Toast.show({ type: 'error', text1: 'Error guardando condición', text2: e.message });
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: Colors.bgPage }} edges={['top']}>
        <SASHeader client={client} defaultLogoUrl="/logo-4.jpg" onBack={() => router.back()} />
        <View style={styles.center}><ActivityIndicator color={Colors.teal} size="large" /></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <SASHeader client={client} defaultLogoUrl="/logo-4.jpg" onBack={() => router.push('/(app)/dashboard')} subtitle={client?.name} />
      <View style={styles.webShell}>
        <SubHeader
            title={steps[step] ?? `Paso ${step + 1}`}
            subtitle={application?.applicationNo ? `Solicitud ${application.applicationNo}` : 'Nueva solicitud'}
        />
        <StepWizard
            steps={steps}
            currentStep={step}
            completedSteps={
              isSubmittedView
                  ? new Set(steps.map((_, i) => i))
                  : completedSteps
            }
            disabled={navigatingStep || saving ? true : false}
            onStepPress={handleWizardStepPress}
        />
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={[
          styles.content,
          Platform.OS === 'web' && styles.webContent,
        ]} keyboardShouldPersistTaps="handled">
          {isLocked && (
              <AlertBanner type="warning" message="Esta solicitud ya fue sometida o fue procesada por el técnico. No puede editarse." />
          )}
          {stepKeys.length > 0 && (
            <Card title={stepTitle} icon={getStepIcon(step, currentComponents, currentTables)}>
              <NativeMetadataForm
                schema={enhancedJsonSchema}
                uiSchema={enhancedUiSchema}
                data={formData}
                readonly={isLocked}
                validationErrors={formErrors}
                lookupCache={lookupCache}
                onChange={(d) => {
                  setFormData(d);
                  if (formErrors.length > 0) setFormErrors(validateCurrentStep(enhancedJsonSchema, d).errors);
                }}
              />
            </Card>
          )}

          {currentTables.map((cfg) => renderMetadataTable({
            cfg,
            appId,
            isLocked,
            lookupCache,
            tableData,
            setTableData,
            draftMode,
            persistDraftState,
            formData,
            singleRecordData,
            conditions,
            step,
            refreshIncomeLimit,
            incomeLimitResult
          }))}

          {currentComponents.map((cfg) => {
            if (cfg.type === 'singleRecord' || cfg.type === 'spouse') {
              if (!componentVisible(cfg, formData, lookupCache)) return null;
              const tableKey = cfg.options?.tableKey ?? cfg.options?.saveAsTable ?? cfg.options?.sourceTable;
              const table = tableConfigs.find((t) => t.key === tableKey);
              if (!table) return null;
              const normalizedSchema = normalizeSchemaLookups(table.jsonSchema, lookupCache, tableData);
              const key = cfg.options?.key ?? cfg.title;
              return (
                <Card key={`component-${cfg.type}-${cfg.step}-${key}`} title={cfg.title} icon={cfg.icon ?? 'people-outline'}>
                  <NativeMetadataForm
                    schema={normalizedSchema}
                    uiSchema={cfg.options?.uiSchema ?? table.uiSchema}
                    data={singleRecordData[key] ?? buildSingleRecordDefaults(cfg, normalizedSchema, lookupCache)}
                    readonly={isLocked}
                    validationErrors={singleRecordErrors[key] ?? []}
                    lookupCache={lookupCache}
                    onChange={(d) => {
                      const nextData = applyPostalFromPhysical(d);

                      setSingleRecordData((prev) => ({
                        ...prev,
                        [key]: nextData,
                      }));

                      if ((singleRecordErrors[key] ?? []).length > 0) {
                        setSingleRecordErrors((prev) => ({
                          ...prev,
                          [key]: validateCurrentStep(normalizedSchema, nextData).errors,
                        }));
                      }
                    }}
                  />
                </Card>
              );
            }

            if (cfg.type === 'conditions') {
              return (
                <Card key={`component-${cfg.type}-${cfg.step}`} title={cfg.title} icon={cfg.icon ?? 'ribbon-outline'}>
                  <AlertBanner type="info" message={cfg.options?.message ?? 'Seleccione todas las condiciones que apliquen. El municipio verificará estas condiciones.'} />
                  {priorityTypes.length === 0 ? (
                    <Text style={styles.emptyTxt}>No hay condiciones configuradas para este municipio.</Text>
                  ) : (
                    priorityTypes.map((pt) => (
                      <View key={pt.id} style={styles.condRow}>
                        <Switch
                          value={selectedConditions.has(pt.id)}
                          onValueChange={() => toggleCondition(cfg, pt.id)}
                          disabled={isLocked}
                          trackColor={{ false: Colors.border, true: Colors.teal }}
                          thumbColor={Colors.bgCard}
                        />
                        <Text style={styles.condTxt}>{pt.name}</Text>
                      </View>
                    ))
                  )}
                </Card>
              );
            }

            if (cfg.type === 'certifications') {
              return (
                <Card key={`component-${cfg.type}-${cfg.step}`} title={cfg.title} icon={cfg.icon ?? 'checkmark-done-outline'}>
                  <AlertBanner type="warning" message={cfg.options?.message ?? 'Lea cuidadosamente las certificaciones antes de continuar.'} />
                  {renderCertifications(
                    application?.certificationsJson,
                    cfg.options?.fallbackText ?? 'Certifico que la información provista en esta solicitud es verdadera, correcta y completa.'
                  )}
                </Card>
              );
            }

            if (cfg.type === 'review') {
              return (
                <View key={`component-${cfg.type}-${cfg.step}`}>
                  <AlertBanner type="warning" message={cfg.options?.message ?? 'Revise toda la información antes de someter. Una vez sometida no podrá editarla.'} />
                  <Card title={cfg.title} icon={cfg.icon ?? 'document-text-outline'}>
                    {buildReviewRows(jsonSchema, formData, lookupCache).map((row) => (
                      <InfoRow key={row.label} label={row.label} value={row.value} />
                    ))}
                    {buildReviewSummaryRows(tableConfigs, tableData, lookupCache).map((row) => (
                        <InfoRow key={row.label} label={row.label} value={row.value} />
                    ))}

                    <InfoRow label="Condiciones seleccionadas" value={String(conditions.length)} />
                  </Card>
                  {!isLocked && (
                    <Button label="Someter solicitud" icon="send-outline" loading={saving} onPress={handleSubmit} full />
                  )}
                </View>
              );
            }

            return null;
          })}

        </ScrollView>
      </KeyboardAvoidingView>
      <FooterActions>
        <View style={styles.footerLeft}>
          {step > 0 && (
              <Button
                  label={navigatingStep ? 'Cargando...' : 'Anterior'}
                  icon="arrow-back"
                  variant="secondary"
                  loading={navigatingStep}
                  disabled={navigatingStep || saving}
                  onPress={goBack}
                  style={footerBackButtonStyle}
              />
          )}
        </View>

        <View style={styles.footerRight}>
          {step < steps.length - 1 && (
              <Button
                  label={navigatingStep || saving ? 'Cargando...' : 'Siguiente'}
                  iconRight="arrow-forward"
                  loading={navigatingStep || saving}
                  disabled={navigatingStep || saving}
                  onPress={goNext}
                  style={footerNextButtonStyle}
              />
          )}
        </View>
      </FooterActions>
    </SafeAreaView>
  );
}

function buildIncomeLimitPreview(
    appId: number,
    tableData: Record<string, any[]>,
    lookupCache: Record<string, LookupItem[]>
): any {
  const incomes = tableData.incomes ?? [];

  const annualNetIncome = incomes.reduce((sum, row) => {
    const calculated = applyIncomeCalculations(row, lookupCache);
    return sum + Number(getValueByCandidates(calculated, [
      'netIncome',
      'NetIncome',
      'NET_INCOME'
    ]) ?? 0);
  }, 0);

  if (annualNetIncome <= 0) return null;

  return {
    label: `Ingreso neto anual: ${formatMoney(annualNetIncome)}`,
    color: 'green',
  };
}
function renderMetadataTable(args: {
  cfg: MetadataTableConfig;
  appId: number;
  isLocked: boolean;
  lookupCache: Record<string, LookupItem[]>;
  tableData: Record<string, any[]>;
  setTableData: React.Dispatch<React.SetStateAction<Record<string, any[]>>>;
  draftMode?: boolean;
  persistDraftState?: (formData?: any, tableData?: Record<string, any[]>, singleRecordData?: Record<string, any>, conditions?: PriorityCondition[], step?: number) => Promise<void>;
  formData?: any;
  singleRecordData?: Record<string, any>;
  conditions?: PriorityCondition[];
  step?: number;
  refreshIncomeLimit?: (nextTableData?: Record<string, any[]>) => Promise<void>;
  incomeLimitResult?: any;
}) {
  const { cfg, appId, isLocked, lookupCache, tableData, setTableData, draftMode, persistDraftState, formData, singleRecordData, conditions, step, refreshIncomeLimit, incomeLimitResult } = args;
  const rows = mapRowsForTable(tableData[cfg.key] ?? [], cfg.jsonSchema, cfg.idFieldCandidates);
  const normalizedSchema = normalizeSchemaLookups(cfg.jsonSchema, lookupCache, tableData);
  const columns = buildTableColumns(normalizedSchema, cfg.uiSchema, lookupCache, tableData);
  const emptyRow = buildEmptyRow(normalizedSchema);
  const disabled = isLocked || (cfg.options?.disableWhenEmpty === true && !!cfg.disabledWhenEmptyTable && (tableData[cfg.disabledWhenEmptyTable] ?? []).length === 0);
  const warningMsg = cfg.warningMsg ?? (cfg.disabledWhenEmptyTable && disabled ? 'Agregue primero los registros requeridos en el paso anterior.' : undefined);

  const reload = async () => {
    if (!appId) return;
    const fresh = await metadataRequest('GET', cfg.api.select, { appId });
    setTableData((prev) => ({ ...prev, [cfg.key]: Array.isArray(fresh) ? fresh : [] }));
  };

  const incomeLimit =
      cfg.key === 'incomes'
          ? buildIncomeLimitPreview(appId, tableData, lookupCache)
          : null;

  return (
    <View key={`table-wrap-${cfg.key}`}>
      <EditableTable
        key={cfg.key}
        title={cfg.title}
        icon={cfg.icon}
        data={rows}
        columns={columns}
        jsonSchema={normalizedSchema}
        uiSchema={cfg.uiSchema}
        emptyRow={emptyRow}
        disabled={disabled}
        warningMsg={warningMsg}
        lookupCache={lookupCache}
        addLabel={cfg.addLabel ?? 'Agregar'}
        onAdd={async (row: any) => {
          if (draftMode) {
            const draftRow = { ...row, __recordId: makeTempId() };
            const nextTableData = { ...tableData, [cfg.key]: [...(tableData[cfg.key] ?? []), draftRow] };
            setTableData(nextTableData);
            if (cfg.key === 'incomes') await refreshIncomeLimit?.(nextTableData);
            await persistDraftState?.(formData, nextTableData, singleRecordData, conditions, step);
            Toast.show({ type: 'success', text1: `${cfg.title} guardado en borrador` });
            return;
          }
          if (!appId) return;

          await metadataRequest(
              'POST',
              cfg.api.insert,
              { appId },
              buildApiPayloadFromSchema(normalizedSchema, row)
          );

          const fresh = await metadataRequest('GET', cfg.api.select, { appId });

          const nextTableData = {
            ...tableData,
            [cfg.key]: Array.isArray(fresh) ? fresh : [],
          };

          setTableData(nextTableData);

          if (cfg.key === 'incomes') {
            await refreshIncomeLimit?.(nextTableData);
          }

          Toast.show({
            type: 'success',
            text1: `${cfg.title} guardado correctamente`,
          });
        }}
        onUpdate={async (idx: number, row: any) => {
          if (draftMode) {
            const current = [...(tableData[cfg.key] ?? [])];
            current[idx] = { ...current[idx], ...row, __recordId: getRecordId(current[idx], cfg.idFieldCandidates) ?? makeTempId() };
            const nextTableData = { ...tableData, [cfg.key]: current };
            setTableData(nextTableData);
            if (cfg.key === 'incomes') await refreshIncomeLimit?.(nextTableData);
            await persistDraftState?.(formData, nextTableData, singleRecordData, conditions, step);
            return;
          }
          if (!appId) return;
          const recordId = getRecordId(rows[idx], cfg.idFieldCandidates);
          if (!recordId) throw new Error(`No se pudo identificar el registro de ${cfg.title} a actualizar.`);
          await metadataRequest('PUT', cfg.api.update, { appId, recordId }, buildApiPayloadFromSchema(normalizedSchema, row));
          await reload();
        }}
        onDelete={async (idx: number) => {
          if (draftMode) {
            const current = [...(tableData[cfg.key] ?? [])];
            current.splice(idx, 1);
            const nextTableData = { ...tableData, [cfg.key]: current };
            setTableData(nextTableData);
            if (cfg.key === 'incomes') await refreshIncomeLimit?.(nextTableData);
            await persistDraftState?.(formData, nextTableData, singleRecordData, conditions, step);
            return;
          }
          if (!appId) return;
          const recordId = getRecordId(rows[idx], cfg.idFieldCandidates);
          if (!recordId) throw new Error(`No se pudo identificar el registro de ${cfg.title} a eliminar.`);
          await metadataRequest('DELETE', cfg.api.delete, { appId, recordId });
          await reload();
        }}
      />
      {cfg.key === 'incomes' && incomeLimitResult && (
          <View
              style={[
                styles.incomeLimitAlert,
                incomeLimitResult.color === 'green' && styles.incomeLimitAlertSuccess,
                incomeLimitResult.color === 'yellow' && styles.incomeLimitAlertWarning,
                incomeLimitResult.color === 'red' && styles.incomeLimitAlertError,
              ]}
          >
            <Ionicons
                name={
                  incomeLimitResult.color === 'red'
                      ? 'alert-circle'
                      : incomeLimitResult.color === 'yellow'
                          ? 'warning'
                          : 'checkmark-circle'
                }
                size={18}
                color={
                  incomeLimitResult.color === 'red'
                      ? '#991b1b'
                      : incomeLimitResult.color === 'yellow'
                          ? '#92400e'
                          : '#065f46'
                }
                style={{ marginRight: 8 }}
            />

            <Text
                style={[
                  styles.incomeLimitAlertText,
                  incomeLimitResult.color === 'green' && styles.incomeLimitAlertTextSuccess,
                  incomeLimitResult.color === 'yellow' && styles.incomeLimitAlertTextWarning,
                  incomeLimitResult.color === 'red' && styles.incomeLimitAlertTextError,
                ]}
            >
              {incomeLimitResult.label}
            </Text>
          </View>
      )}
    </View>
  );
}

async function metadataRequest(method: 'GET' | 'POST' | 'PUT' | 'DELETE', template: string, routeValues: any, payload?: any): Promise<any> {
  const path = applyRouteValues(template, routeValues);
  return api.metadataRequest(method, path, payload);
}

function applyRouteValues(template: string, values: any): string {
  return String(template ?? '').replace(/\{(\w+)\}/g, (_, key) => encodeURIComponent(String(values?.[key] ?? '')));
}

function extractTableConfigs(uiSchema: any): MetadataTableConfig[] {
  const results: MetadataTableConfig[] = [];
  const visit = (node: any) => {
    if (!node) return;
    const options = node.options ?? {};
    const component = options.component ?? options['x-component'];
    if (component === 'table') {
      const key = String(options.key ?? options.entity ?? node.label ?? `table${results.length + 1}`);
      results.push({
        key,
        step: readConfiguredStep(node) ?? Number(options.step ?? 0),
        title: String(options.title ?? node.label ?? key),
        icon: options.icon,
        addLabel: options.addLabel,
        warningMsg: options.warningMsg,
        disabledWhenEmptyTable: options.disabledWhenEmptyTable,
        sourceTable: options.sourceTable,
        idFieldCandidates: options.idFieldCandidates,
        options,
        api: options.api ?? {},
        jsonSchema: options.jsonSchema ?? {},
        uiSchema: options.uiSchema ?? { type: 'VerticalLayout', elements: [] },
      });
    }
    if (Array.isArray(node.elements)) node.elements.forEach(visit);
  };
  visit(uiSchema);
  return results.filter((cfg) => cfg.api?.select && cfg.api?.insert && cfg.api?.update && cfg.api?.delete);
}

function extractComponentConfigs(uiSchema: any): MetadataComponentConfig[] {
  const results: MetadataComponentConfig[] = [];
  const visit = (node: any) => {
    if (!node) return;
    const options = node.options ?? {};
    const component = options.component ?? options['x-component'];
    if (component === 'conditions' || component === 'certifications' || component === 'review' || component === 'singleRecord' || component === 'spouse') {
      results.push({
        type: component,
        step: readConfiguredStep(node) ?? Number(options.step ?? 0),
        title: String(options.title ?? node.label ?? component),
        icon: options.icon,
        options,
      });
    }
    if (Array.isArray(node.elements)) node.elements.forEach(visit);
  };
  visit(uiSchema);
  return results;
}

function getStepIcon(step: number, components: MetadataComponentConfig[], tables: MetadataTableConfig[]): keyof typeof Ionicons.glyphMap {
  const fromComponent = components.find((c) => c.icon)?.icon;
  if (fromComponent) return fromComponent;
  const fromTable = tables.find((t) => t.icon)?.icon;
  if (fromTable) return fromTable;
  const icons: Record<number, keyof typeof Ionicons.glyphMap> = {
    0: 'person-outline', 1: 'call-outline', 2: 'home-outline', 3: 'people-outline',
    4: 'cash-outline', 5: 'wallet-outline', 6: 'ribbon-outline', 7: 'create-outline',
    8: 'checkmark-done-outline', 9: 'document-text-outline',
  };
  return icons[step] ?? 'document-text-outline';
}

function findHeadRecord(rows: any[], schema?: any): any | null {
  const relationField = Object.entries<any>(schema?.properties ?? {}).find(([, prop]) => prop?.['x-headRelation'] === true)?.[0];
  const relationConst = Object.entries<any>(schema?.properties ?? {}).find(([, prop]) => prop?.['x-headRelation'] === true)?.[1]?.['x-headValue'] ?? 1;
  if (relationField) {
    return (rows ?? []).find((row) => Number(readValueForField(row, relationField, schema.properties[relationField])) === Number(relationConst)) ?? null;
  }
  return (rows ?? [])[0] ?? null;
}

function readFormDataFromSource(schema: any, source: any): any {
  const props = schema?.properties ?? {};
  const data: Record<string, any> = {};
  for (const [fieldName, prop] of Object.entries<any>(props)) {
    const value = readValueForField(source, fieldName, prop);
    if (value === undefined) continue;
    const transform = prop?.['x-readTransform'] ?? prop?.options?.readTransform;
    data[fieldName] = normalizeValueForRead(value, transform);
  }
  return data;
}

function readValueForField(source: any, fieldName: string, prop: any): any {
  return getValueByCandidates(source, buildReadCandidates(fieldName, prop));
}

function buildReadCandidates(fieldName: string, prop: any): string[] {
  const configured = prop?.['x-readFrom'] ?? prop?.['x-sourceField'] ?? prop?.['x-saveAs'] ?? prop?.options?.readFrom;
  const candidates = Array.isArray(configured) ? configured : typeof configured === 'string' && configured.trim() ? [configured.trim()] : [];
  candidates.push(fieldName, toPascalApiName(fieldName), camelToDbName(fieldName), camelToDbName(toPascalApiName(fieldName)));
  return Array.from(new Set(candidates.filter(Boolean)));
}

function getValueByCandidates(source: any, candidates: string[]): any {
  if (!source) return undefined;
  for (const key of candidates) if (Object.prototype.hasOwnProperty.call(source, key)) return source[key];
  const normalizedLookup = new Map<string, any>();
  Object.keys(source).forEach((key) => normalizedLookup.set(normalizeKey(key), source[key]));
  for (const key of candidates) {
    const value = normalizedLookup.get(normalizeKey(key));
    if (value !== undefined) return value;
  }
  return undefined;
}

function mapAddressToFormFields(address: any, prefix: 'phys' | 'postal'): any {
  if (!address) return {};

  const address1 = getValueByCandidates(address, [
    'ADDRESS_1',
    'Address1',
    'address1'
  ]);

  const address2 = getValueByCandidates(address, [
    'ADDRESS_2',
    'Address2',
    'address2'
  ]);

  const zip = getValueByCandidates(address, [
    'F_ZIP_CODE_ID',
    'ZipCodeId',
    'zipCodeId',
    'ZIP_CODE',
    'ZipCode',
    'zipCode'
  ]);

  const cityId = getValueByCandidates(address, [
    'F_CITY_ID',
    'CityId',
    'cityId'
  ]);

  if (prefix === 'phys') {
    return {
      physAddress1: address1 ?? '',
      physAddress2: address2 ?? '',
      physZip: zip ? String(zip).padStart(5, '0').slice(-5) : '',
      physCityId: cityId ?? '',
      physCityId__cityId: cityId ?? '',
    };
  }

  return {
    postalAddress1: address1 ?? '',
    postalAddress2: address2 ?? '',
    postalZip: zip ? String(zip).padStart(5, '0').slice(-5) : '',
    postalCityId: cityId ?? '',
    postalCityId__cityId: cityId ?? '',
  };
}

function addressesAreSame(phys: any, postal: any): boolean {
  if (!phys || !postal) return false;

  const p1 = normalizeAddressPart(getValueByCandidates(phys, ['ADDRESS_1', 'Address1', 'address1']));
  const p2 = normalizeAddressPart(getValueByCandidates(phys, ['ADDRESS_2', 'Address2', 'address2']));
  const pZip = normalizeAddressPart(getValueByCandidates(phys, ['F_ZIP_CODE_ID', 'ZIP_CODE', 'ZipCode', 'zipCode']));
  const pCity = normalizeAddressPart(getValueByCandidates(phys, ['F_CITY_ID', 'CityId', 'cityId']));

  const m1 = normalizeAddressPart(getValueByCandidates(postal, ['ADDRESS_1', 'Address1', 'address1']));
  const m2 = normalizeAddressPart(getValueByCandidates(postal, ['ADDRESS_2', 'Address2', 'address2']));
  const mZip = normalizeAddressPart(getValueByCandidates(postal, ['F_ZIP_CODE_ID', 'ZIP_CODE', 'ZipCode', 'zipCode']));
  const mCity = normalizeAddressPart(getValueByCandidates(postal, ['F_CITY_ID', 'CityId', 'cityId']));

  return p1 === m1 && p2 === m2 && pZip === mZip && pCity === mCity;
}

function normalizeAddressPart(value: any): string {
  return String(value ?? '')
      .trim()
      .toUpperCase()
      .replace(/\s+/g, ' ');
}

function normalizeValueForRead(value: any, transform?: string): any {
  if (value === undefined || value === null) return value;
  if (transform === 'ssn' && typeof value === 'string') return maskSsn(value);
  if (transform === 'phone' && typeof value === 'string') return maskPhone(value);
  if (transform === 'date' && typeof value === 'string') return value.slice(0, 10);
  return value;
}

function mapRowsForTable(rows: any[], schema: any, idCandidates?: string[]): any[] {
  return (rows ?? []).map((row) => ({ ...readFormDataFromSource(schema, row), __recordId: getRecordId(row, idCandidates) }));
}

function getRecordId(row: any, idCandidates?: string[]): number | undefined {
  if (!row) return undefined;
  if (row.__recordId !== undefined && row.__recordId !== null) return Number(row.__recordId);
  const candidates = [...(idCandidates ?? []), 'id', 'Id', 'ID'];
  const exact = getValueByCandidates(row, candidates);
  if (exact !== undefined && exact !== null && exact !== '') return Number(exact);
  const key = Object.keys(row).find((k) => /^P_.*_ID$/i.test(k) || /^p[A-Z].*Id$/.test(k));
  const value = key ? row[key] : undefined;
  return value === undefined || value === null || value === '' ? undefined : Number(value);
}

function buildTableColumns(schema: any, uiSchema: any, lookupCache: Record<string, LookupItem[]>, tableData: Record<string, any[]>): any[] {
  const explicit = (schema?.['x-table']?.columns ?? schema?.options?.columns) as any[] | undefined;
  const keys = explicit?.map((c) => c.field ?? c.key).filter(Boolean) ?? getPropertyNamesFromUiSchema(uiSchema).filter((key) => schema?.properties?.[key]);
  return keys.filter((key) => schema?.properties?.[key]?.['x-hideColumn'] !== true).slice(0, 8).map((key) => {
    const prop = schema.properties[key] ?? {};
    const explicitCol = explicit?.find((c) => (c.field ?? c.key) === key) ?? {};
    return {
      key,
      label: explicitCol.label ?? prop?.['x-columnLabel'] ?? prop.title ?? key,
      width: explicitCol.width ?? readColumnWidth(prop),
      render: (value: any) => formatDisplayValue(value, prop, lookupCache, tableData),
    };
  });
}

function readColumnWidth(prop: any): number {
  const configured = prop?.['x-columnWidth'] ?? prop?.options?.columnWidth;
  const parsed = Number(configured);
  if (Number.isFinite(parsed) && parsed > 0) return parsed;
  const title = String(prop?.title ?? '');
  if (title.length > 18) return 150;
  if (prop?.type === 'number') return 110;
  return 120;
}

function formatDisplayValue(value: any, prop: any, lookupCache: Record<string, LookupItem[]>, tableData: Record<string, any[]>): string {
  if (value === undefined || value === null || value === '') return '—';
  const lookupType = getLookupTypeFromProperty(prop);
  if (lookupType) return labelOf(lookupCache[lookupType] ?? [], value);
  const lookupFromTable = prop?.['x-lookupFromTable'];
  if (lookupFromTable) {
    const sourceRows = lookupFromTable === 'members'
      ? (tableData.__householdLookupRows ?? tableData[lookupFromTable] ?? [])
      : (tableData[lookupFromTable] ?? []);
    return labelOf(buildLookupItemsFromTable(sourceRows, prop), value);
  }
  if (prop?.oneOf && Array.isArray(prop.oneOf)) {
    const found = prop.oneOf.find((x: any) => String(x.const) === String(value));
    if (found?.title) return String(found.title);
  }
  if (prop?.format === 'date') return String(value).slice(0, 10);
  if (prop?.['x-display'] === 'money' || prop?.options?.display === 'money') return `$${Number(value).toFixed(2)}`;
  const title = String(prop?.title ?? '').toLowerCase();
  if (title.includes('seguro social') || title === 'ssn') {
    const digits = String(value).replace(/\D/g, '');
    return digits.length >= 4 ? `***-**-${digits.slice(-4)}` : String(value);
  }
  return String(value);
}

function buildStepLabels(uiSchema: any, tables: MetadataTableConfig[], components: MetadataComponentConfig[], fallback: string[]): string[] {
  const maxStep = Math.max(
    fallback.length - 1,
    ...tables.map((t) => t.step),
    ...components.map((c) => c.step),
    ...getUiStepNumbers(uiSchema)
  );
  const labels = Array.from({ length: maxStep + 1 }, (_, i) => fallback[i] ?? `Paso ${i + 1}`);
  const rootElements = Array.isArray(uiSchema?.elements) ? uiSchema.elements : [];

  // Only stepTitle/tabTitle controls the wizard label.  A section title such as
  // "Información del cónyuge" must NOT rename the whole step.
  for (const element of rootElements) {
    const step = readConfiguredStep(element);
    if (step === undefined || step < 0) continue;
    const configured = element?.options?.stepTitle ?? element?.options?.['x-stepTitle'] ?? element?.options?.tabTitle;
    if (configured) labels[step] = String(configured);
  }

  for (const table of tables) {
    const configured = table.options?.stepTitle ?? table.options?.['x-stepTitle'] ?? table.options?.tabTitle;
    if (configured) labels[table.step] = String(configured);
  }

  for (const component of components) {
    const configured = component.options?.stepTitle ?? component.options?.['x-stepTitle'] ?? component.options?.tabTitle;
    if (configured) labels[component.step] = String(configured);
  }

  return labels;
}

function getUiStepNumbers(uiSchema: any): number[] {
  const numbers: number[] = [];
  const visit = (node: any) => {
    const n = readConfiguredStep(node);
    if (n !== undefined) numbers.push(n);
    if (Array.isArray(node?.elements)) node.elements.forEach(visit);
  };
  visit(uiSchema);
  return numbers;
}

function buildReviewRows(schema: any, data: any, lookupCache: Record<string, LookupItem[]>): { label: string; value: string }[] {
  const props = schema?.properties ?? {};
  return Object.entries<any>(props)
    .filter(([key, prop]) => prop?.['x-hideReview'] !== true && data?.[key] !== undefined && data?.[key] !== null && data?.[key] !== '')
    .map(([key, prop]) => ({ label: prop?.title ?? key, value: formatDisplayValue(data[key], prop, lookupCache, {}) }));
}

function buildReviewSummaryRows(
    tableConfigs: MetadataTableConfig[],
    tableData: Record<string, any[]>,
    lookupCache: Record<string, LookupItem[]>
): { label: string; value: string }[] {
  const membersTable = tableConfigs.find((t) => t.key === 'members' || t.options?.isHeadSource);

  const householdRows =
      tableData.__householdLookupRows ??
      (membersTable ? tableData[membersTable.key] : []) ??
      [];

  const incomes = tableData.incomes ?? [];
  const assets = tableData.assets ?? [];

  let adults = 0;
  let minors = 0;

  for (const member of householdRows) {
    const age = getAgeFromMember(member);

    if (age !== null && age < 18) {
      minors++;
    } else {
      adults++;
    }
  }

  const incomeNetTotal = incomes.reduce((sum, row) => {
    const calculated = applyIncomeCalculations(row, lookupCache);
    return sum + Number(getValueByCandidates(calculated, [
      'netIncome',
      'NetIncome',
      'NET_INCOME'
    ]) ?? 0);
  }, 0);

  const assetsTotal = assets.reduce((sum, row) => {
    return sum + Number(getValueByCandidates(row, [
      'cashValueAmt',
      'CashValueAmt',
      'CASH_VALUE_AMT'
    ]) ?? 0);
  }, 0);

  return [
    { label: 'Composición familiar - adultos', value: String(adults) },
    { label: 'Composición familiar - menores', value: String(minors) },
    { label: 'Total ingreso neto anual', value: formatMoney(incomeNetTotal) },
    { label: 'Total activos', value: formatMoney(assetsTotal) },
  ];
}

function getAgeFromMember(member: any): number | null {
  const birthRaw = getValueByCandidates(member, [
    'birthDt',
    'BirthDt',
    'BIRTH_DT',
    'birthDate',
    'BirthDate'
  ]);

  if (!birthRaw) return null;

  const birth = new Date(birthRaw);
  if (Number.isNaN(birth.getTime())) return null;

  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();

  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
    age--;
  }

  return age;
}

function formatMoney(value: number): string {
  return `$${Number(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function buildSaveApplicationPayload(schema: any, data: any): any {
  return buildApiPayloadFromSchema(schema, data, { requireSaveTarget: true });
}

function buildApiPayloadFromSchema(schema: any, data: any, options?: { requireSaveTarget?: boolean }): any {
  const props = schema?.properties ?? {};
  const payload: Record<string, any> = {};
  for (const [fieldName, prop] of Object.entries<any>(props)) {
    const value = getValueForApiSave(fieldName, prop, props, data);
    if (value === undefined) continue;
    const target = readSaveTarget(fieldName, prop, options?.requireSaveTarget ?? false);
    if (!target) continue;
    payload[target] = normalizeValueForSave(value, prop);
  }
  return payload;
}

function getValueForApiSave(fieldName: string, prop: any, props: Record<string, any>, data: any): any {
  // Los campos physCityId/postalCityId son textbox con el nombre de la ciudad.
  // Para grabar en ADDRESS / APPLICATION se usa el hidden <campo>__cityId.
  if (isCityTextboxFromZip(fieldName, props)) {
    const hiddenCityId = data?.[`${fieldName}__cityId`];
    if (hiddenCityId !== undefined && hiddenCityId !== null && hiddenCityId !== '') return Number(hiddenCityId);
  }

  return data?.[fieldName];
}

function isCityTextboxFromZip(fieldName: string, props: Record<string, any>): boolean {
  return Object.values(props ?? {}).some((candidate: any) => {
    const autofill = candidate?.['x-autofill'];
    return autofill?.action === 'zipToCity' && autofill?.target === fieldName;
  });
}

function readSaveTarget(fieldName: string, prop: any, requireConfiguredTarget = false): string | undefined {
  const configured = prop?.['x-saveAs'] ?? prop?.['x-apiField'] ?? prop?.['x-saveField'] ?? prop?.options?.saveAs;
  if (typeof configured === 'string' && configured.trim()) return configured.trim();
  return requireConfiguredTarget ? undefined : toPascalApiName(fieldName);
}

function normalizeValueForSave(value: any, prop: any): any {
  if (value === '') return null;
  const transform = prop?.['x-saveTransform'] ?? prop?.options?.saveTransform;
  if (transform === 'digitsOnly' && typeof value === 'string') return value.replace(/\D/g, '');
  if (transform === 'boolean') return !!value;
  return value;
}

function toPascalApiName(fieldName: string): string {
  if (!fieldName) return fieldName;
  const withoutFkPrefix = /^f[A-Z]/.test(fieldName) ? fieldName.slice(1) : fieldName;
  return withoutFkPrefix.charAt(0).toUpperCase() + withoutFkPrefix.slice(1);
}

function buildStepJsonSchema(schema: any, cache: Record<string, LookupItem[]>, tableData: Record<string, any[]>, stepKeys: string[]): any {
  if (!schema?.properties) return schema;
  const properties: Record<string, any> = {};
  for (const key of stepKeys) {
    if (!schema.properties[key]) continue;
    properties[key] = normalizeLookupProperty(schema.properties[key], cache, tableData);
  }
  const originalRequired = Array.isArray(schema.required) ? schema.required : [];
  return { type: 'object', properties, required: originalRequired.filter((key: string) => stepKeys.includes(key)) };
}

function normalizeSchemaLookups(schema: any, cache: Record<string, LookupItem[]>, tableData: Record<string, any[]>): any {
  const next = structuredCloneSafe(schema ?? {});
  const props = next.properties ?? {};
  for (const key of Object.keys(props)) props[key] = normalizeLookupProperty(props[key], cache, tableData);
  return next;
}


function normalizeZipForDropdown(value: any): string {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (!digits) return String(value ?? '');
  return digits.padStart(5, '0').slice(-5);
}

function normalizeLookupProperty(prop: any, cache: Record<string, LookupItem[]>, tableData: Record<string, any[]>): any {
  const lookupType = getLookupTypeFromProperty(prop);
  const lookupFromTable = prop?.['x-lookupFromTable'];
  if (prop?.['x-renderAs'] === 'text' || prop?.['x-control'] === 'text') return prop;
  if (!lookupType && !lookupFromTable) return prop;
  const sourceRows = lookupFromTable === 'members'
    ? (tableData.__householdLookupRows ?? tableData[lookupFromTable] ?? [])
    : (tableData[lookupFromTable] ?? []);
  const items = lookupType ? uniqueLookupItems(cache[lookupType] ?? []) : buildLookupItemsFromTable(sourceRows, prop);
  const cleanProp: any = { ...prop };
  delete cleanProp.description;
  delete cleanProp.oneOf;
  delete cleanProp.anyOf;
  delete cleanProp.enum;
  delete cleanProp.enumNames;

  if (lookupType === 'ZipCode') {
    // ZIP: display = zipcode; value interno de sugerencia = zipcode|cityId|cityName.
    // NativeMetadataForm guarda solo el zipcode en physZip/postalZip,
    // mantiene el id en physCityId/postalCityId y muestra cityName en textbox.
    cleanProp.type = 'string';
    cleanProp.enum = items.map((i: any) => {
      const zip = normalizeZipForDropdown(i.zipCode ?? i.id ?? i.name);
      const cityId = i.cityId ?? i.CityId ?? i.F_CITY_ID ?? i.fCityId ?? '';
      const cityName = i.cityName ?? i.CityName ?? i.CITY_NM ?? i.CITY_NAME ?? '';
      return `${zip}|${cityId}|${cityName}`;
    });
    cleanProp.enumNames = items.map((i: any) => normalizeZipForDropdown(i.zipCode ?? i.id ?? i.name));
    return cleanProp;
  }

  const wantsString = cleanProp.type === 'string';
  cleanProp.enum = items.map((i) => wantsString ? String(i.id) : Number(i.id));
  cleanProp.enumNames = items.map((i) => String(i.name));
  return cleanProp;
}

function buildLookupItemsFromTable(rows: any[], prop: any): LookupItem[] {
  const valueField = prop?.['x-lookupValueField'] ?? '__recordId';
  const labelTemplate = prop?.['x-lookupLabelTemplate'] ?? '{firstNm} {lastNm1}';
  return (rows ?? []).map((row, index) => {
    const idRaw = getValueByCandidates(row, [valueField, '__recordId', 'id', 'ID']) ?? index;
    const label = applyTemplate(labelTemplate, row).trim() || `Registro ${index + 1}`;
    return { id: Number(idRaw), name: label };
  }).filter((x) => Number.isFinite(x.id));
}

function applyTemplate(template: string, row: any): string {
  return String(template).replace(/\{([^}]+)\}/g, (_, key) => String(getValueByCandidates(row, [key]) ?? ''));
}

function getLookupTypeFromProperty(prop: any): string | undefined {
  if (!prop) return undefined;
  if (typeof prop['x-lookup'] === 'string') return prop['x-lookup'].trim();
  const description = typeof prop.description === 'string' ? prop.description : '';
  if (description.startsWith('lookup:')) return description.replace('lookup:', '').trim();
  return undefined;
}

function extractLookupTypes(schema: any): string[] {
  if (!schema?.properties) return [];
  const found: string[] = [];
  Object.values(schema.properties).forEach((prop: any) => {
    const lookupType = getLookupTypeFromProperty(prop);
    if (lookupType) found.push(lookupType);
  });
  return found;
}

function uniqueLookupItems(items: LookupItem[]): LookupItem[] {
  const map = new Map<any, LookupItem>();
  for (const item of items ?? []) {
    if (!item || item.id === undefined || item.id === null) continue;
    if (!map.has(item.id)) map.set(item.id, item);
  }
  return Array.from(map.values());
}

function buildUiSchemaForStep(uiSchema: any, step: number): any {
  const rootElements = Array.isArray(uiSchema?.elements) ? uiSchema.elements : [];
  const selected = rootElements.filter((element: any, index: number) => {
    const component = element?.options?.component ?? element?.options?.['x-component'];
    if (component) return false;
    return uiElementBelongsToStep(element, index, step);
  });
  return { type: 'VerticalLayout', elements: selected.length > 0 ? selected : [] };
}

function uiElementBelongsToStep(element: any, index: number, step: number): boolean {
  const configuredStep = readConfiguredStep(element);
  if (configuredStep !== undefined) return configuredStep === step;
  const label = String(element?.label ?? '').toLowerCase();
  if (step === 0) return includesAny(label, ['solicitante', 'demogr', 'hud', 'clasific']);
  if (step === 1) return includesAny(label, ['contacto', 'teléfono', 'telefono']);
  if (step === 2) return includesAny(label, ['dirección', 'direccion', 'postal', 'vivienda', 'residencia']);
  return false;
}

function readConfiguredStep(element: any): number | undefined {
  const raw = element?.options?.step ?? element?.options?.['x-step'] ?? element?.['x-step'];
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (typeof raw === 'number') return raw;
  const normalized = String(raw).toLowerCase().trim();
  const named: Record<string, number> = {
    demographic: 0, demografico: 0, 'demográfico': 0,
    contact: 1, contacto: 1,
    address: 2, direccion: 2, 'dirección': 2,
    family: 3, familia: 3,
    income: 4, ingresos: 4,
    assets: 5, activos: 5,
    conditions: 6, condiciones: 6,
    notes: 7, notas: 7,
    certifications: 8, certificaciones: 8,
    review: 9, revision: 9, 'revisión': 9,
  };
  if (named[normalized] !== undefined) return named[normalized];
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function includesAny(value: string, parts: string[]): boolean {
  return parts.some((part) => value.includes(part));
}

function getPropertyNamesFromUiSchema(uiSchema: any): string[] {
  const keys: string[] = [];
  const visit = (node: any) => {
    if (!node) return;
    const scope = typeof node.scope === 'string' ? node.scope : '';
    const marker = '#/properties/';
    if (scope.startsWith(marker)) {
      const key = scope.slice(marker.length).split('/')[0];
      if (key && !keys.includes(key)) keys.push(key);
    }
    if (Array.isArray(node.elements)) node.elements.forEach(visit);
  };
  visit(uiSchema);
  return keys;
}

function getStepCardTitle(step: number, uiSchema?: any, steps?: string[]): string {
  const firstGroup = Array.isArray(uiSchema?.elements) ? uiSchema.elements.find((e: any) => e?.label) : undefined;
  const configured = firstGroup?.options?.cardTitle ?? firstGroup?.options?.['x-cardTitle'];
  if (configured) return String(configured);
  return steps?.[step] ?? 'Información de la solicitud';
}

function applyFormDefaults(data: any, schema: any, user: any): any {
  const next = { ...(data ?? {}) };
  const props = schema?.properties ?? {};
  for (const [key, prop] of Object.entries<any>(props)) {
    if (next[key] !== undefined && next[key] !== null && next[key] !== '') continue;
    const source = prop?.['x-defaultFrom'] ?? prop?.defaultFrom;
    if (source === 'user.email') next[key] = user?.email ?? '';
    else if (source === 'user.firstName') next[key] = user?.firstName ?? '';
    else if (source === 'user.lastName1') next[key] = user?.lastName1 ?? '';
    else if (prop?.default !== undefined) next[key] = prop.default;
  }
  return next;
}

function buildEmptyRow(schema: any): any {
  const row: any = {};
  const props = schema?.properties ?? {};
  for (const [key, prop] of Object.entries<any>(props)) {
    if (prop.default !== undefined) row[key] = prop.default;
    else if (prop.type === 'boolean') row[key] = false;
    else if (prop.type === 'number' || prop.type === 'integer') row[key] = undefined;
    else row[key] = '';
  }
  return row;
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
  return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
}

function validateCurrentStep(schema: any, data: any): { valid: boolean; errors: any[] } {
  const errors: any[] = [];
  const required = Array.isArray(schema?.required) ? schema.required : [];
  const properties = schema?.properties ?? {};
  for (const key of required) {
    const value = data?.[key];
    if (value === undefined || value === null || value === '') errors.push({ instancePath: `/${key}`, message: 'Este campo es requerido.' });
  }
  for (const key of Object.keys(properties)) {
    const prop = properties[key];
    const value = data?.[key];
    if (value === undefined || value === null || value === '') continue;
    if (prop.pattern) {
      const regex = new RegExp(prop.pattern);
      if (!regex.test(String(value))) errors.push({ instancePath: `/${key}`, message: getFriendlyValidationMessage(key, prop) });
    }
    if (prop.format === 'email' && !/^\S+@\S+\.\S+$/.test(String(value))) {
      errors.push({ instancePath: `/${key}`, message: 'Escriba un correo electrónico válido.' });
    }
  }
  return { valid: errors.length === 0, errors };
}

function getFriendlyValidationMessage(key: string, prop: any): string {
  const custom = prop?.['x-errorMessage'] ?? prop?.errorMessage;
  if (typeof custom === 'string' && custom.trim()) return custom;
  if (key.toLowerCase().includes('ssn')) return 'El Seguro Social debe tener el formato 000-00-0000.';
  if (key.toLowerCase().includes('phone') || key.toLowerCase().includes('tel')) return 'El teléfono debe tener un formato válido.';
  return `${prop.title ?? 'El campo'} tiene un formato inválido.`;
}

function renderCertifications(json: string | undefined, fallbackText: string) {
  if (!json) return <Text style={certStyles.certText}>{fallbackText}</Text>;
  try {
    const data = JSON.parse(json);
    if (Array.isArray(data)) {
      return (
        <View>
          {data.map((cert: any, i: number) => (
            <View key={i} style={certStyles.certItem}>
              <Text style={certStyles.certTitle}>{cert.title ?? `Certificación ${i + 1}`}</Text>
              <Text style={certStyles.certText}>{cert.text ?? cert}</Text>
            </View>
          ))}
        </View>
      );
    }
    return <Text style={certStyles.certText}>{JSON.stringify(data)}</Text>;
  } catch {
    return <Text style={certStyles.certText}>{json}</Text>;
  }
}

function mapConditions(rows: any): PriorityCondition[] {
  return Array.isArray(rows) ? rows.map((c: any) => ({
    isSelected: true,
    pPriorityId: c['F_PRIORITY_ID'] ?? c.pPriorityId ?? c.id,
    priorityNm: c['PRIORITY_NM'] ?? c.priorityNm ?? c.name ?? '',
    priorityPoint: c['PRIORITY_POINT'] ?? c.priorityPoint ?? 0,
  })) : [];
}

function camelToDbName(value: string): string {
  if (!value) return value;
  const withoutLeadingFk = /^f[A-Z]/.test(value) ? value.slice(1) : value;
  return withoutLeadingFk
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1_$2')
    .toUpperCase();
}

function normalizeKey(value: string): string {
  return String(value).replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
}

function structuredCloneSafe<T>(value: T): T {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function stripAccents(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function applyPostalFromPhysical(data: any): any {
  if (!data.samePostalAddress) return data;

  return {
    ...data,
    postalAddress1: data.physicalAddress1,
    postalAddress2: data.physicalAddress2,
    postalCity: data.physicalCity,
    postalState: data.physicalState,
    postalZip: data.physicalZip,
  };
}

function componentVisible(cfg: MetadataComponentConfig, data: any, lookupCache: Record<string, LookupItem[]>): boolean {
  const visibleWhen = cfg.options?.visibleWhen ?? cfg.options?.visibleWhenLookupText;
  if (!visibleWhen?.field) return true;
  const value = data?.[visibleWhen.field];

  // Fast exact-id rule. The spouse section must only show when maritalStatusId = 2.
  if (visibleWhen.equals !== undefined) return String(value) === String(visibleWhen.equals);
  if (visibleWhen.id !== undefined) return String(value) === String(visibleWhen.id);

  const lookupName = visibleWhen.lookup;
  const contains = visibleWhen.textIncludes ?? visibleWhen.contains;
  if (lookupName && contains) {
    const item = (lookupCache[lookupName] ?? []).find((x) => String(x.id) === String(value));
    return stripAccents(String(item?.name ?? '').toLowerCase()).includes(stripAccents(String(contains).toLowerCase()));
  }

  return true;
}

function buildSingleRecordState(
  components: MetadataComponentConfig[],
  tables: MetadataTableConfig[],
  tableData: Record<string, any[]>,
  lookupCache: Record<string, LookupItem[]>
): Record<string, any> {
  const result: Record<string, any> = {};
  for (const cfg of components.filter((c) => c.type === 'singleRecord' || c.type === 'spouse')) {
    const key = cfg.options?.key ?? cfg.title;
    const tableKey = cfg.options?.tableKey ?? cfg.options?.saveAsTable ?? cfg.options?.sourceTable;
    const table = tables.find((t) => t.key === tableKey);
    if (!table) continue;
    const normalizedSchema = normalizeSchemaLookups(table.jsonSchema, lookupCache, tableData);
    const rows = mapRowsForTable(tableData[table.key] ?? [], normalizedSchema, table.idFieldCandidates);
    const existing = findSingleRecord(rows, cfg, normalizedSchema, lookupCache);
    result[key] = existing ?? buildSingleRecordDefaults(cfg, normalizedSchema, lookupCache);
  }
  return result;
}

function findSingleRecord(rows: any[], cfg: MetadataComponentConfig, schema: any, lookupCache: Record<string, LookupItem[]>): any | undefined {
  const filter = cfg.options?.recordFilter;
  if (!filter?.field) return undefined;
  const expected = resolveMetadataValue(filter.value, filter, lookupCache);
  return (rows ?? []).find((row) => String(row?.[filter.field]) === String(expected));
}

function buildSingleRecordDefaults(cfg: MetadataComponentConfig, schema: any, lookupCache: Record<string, LookupItem[]>): any {
  const row = buildEmptyRow(schema);
  const fixedValues = cfg.options?.fixedValues ?? {};
  for (const [field, valueConfig] of Object.entries<any>(fixedValues)) {
    row[field] = resolveMetadataValue(valueConfig, valueConfig, lookupCache);
  }

  // Default spouse relation to 2 when metadata identifies the component as spouse.
  if (cfg.type === 'spouse') {
    if (row.fRelationCodeId === undefined || row.fRelationCodeId === null || row.fRelationCodeId === '') row.fRelationCodeId = 2;
    if (row.relationCodeId === undefined || row.relationCodeId === null || row.relationCodeId === '') row.relationCodeId = 2;
  }
  return row;
}

function resolveMetadataValue(valueConfig: any, parentConfig: any, lookupCache: Record<string, LookupItem[]>): any {
  if (typeof valueConfig !== 'object' || valueConfig === null || Array.isArray(valueConfig)) return valueConfig;
  const lookupType = valueConfig.lookup ?? parentConfig?.lookup;
  const textIncludes = valueConfig.textIncludes ?? parentConfig?.textIncludes;
  if (lookupType && textIncludes) {
    const item = (lookupCache[lookupType] ?? []).find((x) => stripAccents(String(x.name ?? '').toLowerCase()).includes(stripAccents(String(textIncludes).toLowerCase())));
    return item?.id;
  }
  if (valueConfig.value !== undefined) return valueConfig.value;
  return undefined;
}

async function saveSingleRecord(
  cfg: MetadataComponentConfig,
  tables: MetadataTableConfig[],
  tableData: Record<string, any[]>,
  singleRecordData: Record<string, any>,
  setTableData: React.Dispatch<React.SetStateAction<Record<string, any[]>>>,
  appId: number,
  lookupCache: Record<string, LookupItem[]>
) {
  const tableKey = cfg.options?.tableKey ?? cfg.options?.saveAsTable ?? cfg.options?.sourceTable;
  const table = tables.find((t) => t.key === tableKey);
  if (!table) return;
  const key = cfg.options?.key ?? cfg.title;
  const schema = normalizeSchemaLookups(table.jsonSchema, lookupCache, tableData);
  const data = singleRecordData[key] ?? buildSingleRecordDefaults(cfg, schema, lookupCache);
  const validation = validateCurrentStep(schema, data);
  if (!validation.valid) throw new Error(`Complete la sección ${cfg.title}.`);

  const rows = mapRowsForTable(tableData[table.key] ?? [], schema, table.idFieldCandidates);
  const existing = findSingleRecord(rows, cfg, schema, lookupCache);
  const payload = buildApiPayloadFromSchema(schema, data);

  if (existing?.__recordId) {
    await metadataRequest('PUT', table.api.update, { appId, recordId: existing.__recordId }, payload);
  } else {
    await metadataRequest('POST', table.api.insert, { appId }, payload);
  }

  const fresh = await metadataRequest('GET', table.api.select, { appId });
  setTableData((prev) => ({ ...prev, [table.key]: Array.isArray(fresh) ? fresh : [] }));
}


function makeTempId(): number {
  return -1 * Math.floor(Date.now() + Math.random() * 100000);
}

function buildHeadMemberDraftRow(data: any): any {
  return {
    __recordId: -1,
    ssn: data?.ssn,
    firstNm: data?.firstName ?? data?.firstNm ?? data?.FirstNm,
    middleNm: data?.middleName ?? data?.middleNm ?? data?.MiddleNm,
    lastNm1: data?.lastName1 ?? data?.lastNm1 ?? data?.LastNm1,
    lastNm2: data?.lastName2 ?? data?.lastNm2 ?? data?.LastNm2,
    birthDt: data?.birthDate ?? data?.birthDt ?? data?.BirthDt,
    fSexCodeId: data?.sexCodeId ?? data?.fSexCodeId,
    fRelationCodeId: 1,
    relationCodeId: 1,
    fRaceTypeId: data?.raceTypeId ?? data?.fRaceTypeId,
    fEthnicityId: data?.ethnicityId ?? data?.fEthnicityId,
    fCitizenshipId: data?.citizenshipId ?? data?.fCitizenshipId,
    isDisability: data?.isDisability ?? false,
    isImpedido: data?.isImpedido ?? false,
    occupation: data?.occupation,
  };
}

function buildSpouseDraftRow(data: any): any {
  return {
    ...data,
    __recordId: -2,
    // El cónyuge siempre se graba con RELATION_TYPE = 2.
    // No depende de un dropdown visible en pantalla.
    fRelationCodeId: 2,
    relationCodeId: 2,
  };
}

function upsertSingleRecordInDraftTable(
  cfg: MetadataComponentConfig,
  tables: MetadataTableConfig[],
  tableData: Record<string, any[]>,
  singleRecordData: Record<string, any>,
  lookupCache: Record<string, LookupItem[]>
): Record<string, any[]> {
  const tableKey = cfg.options?.tableKey ?? cfg.options?.saveAsTable ?? cfg.options?.sourceTable;
  const table = tables.find((t) => t.key === tableKey);
  if (!table) return tableData;

  // El cónyuge automático NO se inserta en la tabla visible de Composición Familiar.
  // Se mantiene solo como dato de singleRecordData y como parte de __householdLookupRows,
  // para que aparezca en los dropdowns de Ingresos y Activos y para insertarlo al someter.
  const key = cfg.options?.key ?? cfg.title;
  const schema = normalizeSchemaLookups(table.jsonSchema, lookupCache, tableData);
  const data = singleRecordData[key] ?? buildSingleRecordDefaults(cfg, schema, lookupCache);
  if (cfg.type === 'spouse') {
    const spouse = buildSpouseDraftRow(data);
    const existingLookup = tableData.__householdLookupRows ?? [];
    const withoutSpouse = existingLookup.filter((r) => Number(getValueByCandidates(r, ['__recordId'])) !== -2);
    return { ...tableData, __householdLookupRows: [...withoutSpouse.slice(0, 1), spouse, ...withoutSpouse.slice(1)] };
  }

  const rows = [...(tableData[table.key] ?? [])];
  const tempId = makeTempId();
  const row = { ...data, __recordId: tempId };
  rows.unshift(row);
  return { ...tableData, [table.key]: rows };
}

function applyIncomeCalculations(row: any, lookupCache: Record<string, LookupItem[]>): any {
  const incomeTypeId = Number(getValueByCandidates(row, [
    'incomeTypeId',
    'fIncomeTypeId',
    'F_INCOME_TYPE_ID'
  ]));

  const frequencyId = Number(getValueByCandidates(row, [
    'incomeFrecuency',
    'incomeFrequency',
    'fIncomeFrecuency',
    'fIncomeFrequency',
    'F_INCOME_FRECUENCY',
    'F_INCOME_FREQUENCY',
    'incomeFrequencyId',
    'incomeFrecuencyId'
  ]));

  const amount = Number(getValueByCandidates(row, [
    'incomeTypeAmt',
    'incomeTypeAmount',
    'INCOME_TYPE_AMT'
  ]) ?? 0);

  const incomeTypes = lookupCache.IncomeType ?? [];
  const frequencies =
      lookupCache.IncomeFrecuency ??
      lookupCache.IncomeFrequency ??
      [];

  const incomeType = incomeTypes.find((x: any) =>
      Number(x.id ?? x.value ?? x.P_INCOME_TYPE_ID ?? x.pIncomeTypeId) === incomeTypeId
  );

  const frequency = frequencies.find((x: any) =>
      Number(x.id ?? x.value ?? x.P_INCOME_FREQUENCY_ID ?? x.pIncomeFrequencyId) === frequencyId
  );

  const factor = Number(getValueByCandidates(frequency, [
    'factor',
    'Factor',
    'FACTOR'
  ]) ?? 1);
  console.log('income row', row);
  console.log('frequencyId', frequencyId);
  console.log('frequency found', frequency);
  console.log('factor raw', getValueByCandidates(frequency, ['factor', 'Factor', 'FACTOR']));

  const annualAmount = amount * factor;

  const isExcludedRaw = getValueByCandidates(incomeType, [
    'isExcByDef',
    'IsExcByDef',
    'IS_EXC_BY_DEF',
    'isExecByDef',
    'IsExecByDef',
    'IS_EXEC_BY_DEF'
  ]);

  const isExcluded =
      isExcludedRaw === true ||
      isExcludedRaw === 1 ||
      isExcludedRaw === '1' ||
      String(isExcludedRaw).toLowerCase() === 'true';

  const annualExclusion = isExcluded ? annualAmount : 0;
  const netIncome = annualAmount - annualExclusion;
const result ={
  ...row,
  annualAmount,
  annualExclusion,
  netIncome,
};
  return result;
}


function normalizeApplicationMemberIdPayload(payload: any, memberIdMap: Map<number, number>, entityName: string) {
  const rawMemberId = getValueByCandidates(payload, [
    'ApplicationMemberId',
    'applicationMemberId',
    'fApplicationMemberId',
    'FApplicationMemberId',
    'F_APPLICATION_MEMBER_ID',
  ]);

  // No todos los tables necesitan miembro. Solo validamos cuando el payload trae campo de miembro.
  if (rawMemberId === undefined || rawMemberId === null || rawMemberId === '') return;

  const numericRaw = Number(rawMemberId);
  const resolvedMemberId = memberIdMap.get(numericRaw) ?? numericRaw;

  if (!Number.isFinite(resolvedMemberId) || resolvedMemberId <= 0) {
    throw new Error(`${entityName}: no se pudo asociar el registro a un miembro válido. Valor recibido: ${rawMemberId}.`);
  }

  // El API espera ApplicationMemberId en IncomeRequest/AssetRequest.
  payload.ApplicationMemberId = resolvedMemberId;

  // Quitamos aliases para que no viaje un -1/-2 o nombres que no pertenecen al DTO.
  delete payload.applicationMemberId;
  delete payload.fApplicationMemberId;
  delete payload.FApplicationMemberId;
  delete payload.F_APPLICATION_MEMBER_ID;
}

async function createFinalApplicationFromDraft(
  jsonSchema: any,
  formData: any,
  tableConfigs: MetadataTableConfig[],
  tableData: Record<string, any[]>,
  conditions: PriorityCondition[],
  lookupCache: Record<string, LookupItem[]>
): Promise<number> {
  const finalAppId = await api.createApplication();
  const saveApplicationResult = await api.saveApplication(
      finalAppId,
      buildSaveApplicationPayload(jsonSchema, formData)
  );

  const memberIdMap = new Map<number, number>();
  const membersTable = tableConfigs.find((t) => t.key === 'members' || t.options?.isHeadSource);
  if (membersTable) {
    const headRealId =
        getRecordId(saveApplicationResult, membersTable?.idFieldCandidates) ??
        Number(getValueByCandidates(saveApplicationResult, [
          'P_APPLICATION_MEMBER_ID',
          'pApplicationMemberId',
          'applicationMemberId',
          'ApplicationMemberId',
          'headMemberId',
          'HeadMemberId',
          'memberId',
          'MemberId',
          'id',
          'value'
        ]));

    if (Number.isFinite(headRealId) && headRealId > 0) {
      memberIdMap.set(-1, Number(headRealId));
    } else {
      throw new Error('api.saveApplication no devolvió el APPLICATION_MEMBER_ID del jefe de familia.');
    }

    const memberRows = [
      ...(tableData.__householdLookupRows ?? []),
      ...(tableData[membersTable.key] ?? []),
    ].filter((row, index, arr) => {
      const id = getRecordId(row, membersTable.idFieldCandidates);
      return id === undefined || arr.findIndex((x) => getRecordId(x, membersTable.idFieldCandidates) === id) === index;
    });
    for (const row of memberRows) {
      const tempId = getRecordId(row, membersTable.idFieldCandidates);
      const rel = Number(getValueByCandidates(row, ['fRelationCodeId', 'relationCodeId', 'F_RELATION_CODE_ID']));
      if (tempId === -1 || rel === 1) continue; // head is created by saveApplication
      const created = await metadataRequest(
          'POST',
          membersTable.api.insert,
          { appId: finalAppId },
          buildApiPayloadFromSchema(membersTable.jsonSchema, row)
      );

      const createdRow = Array.isArray(created) ? created[0] : created;
      const realId =
          getRecordId(createdRow, membersTable.idFieldCandidates) ??
          Number(getValueByCandidates(createdRow, [
            'P_APPLICATION_MEMBER_ID',
            'pApplicationMemberId',
            'applicationMemberId',
            'ApplicationMemberId'
          ]));
      if (tempId && realId && realId > 0) {
        memberIdMap.set(Number(tempId), Number(realId));
      }
    }

  }

  for (const cfg of tableConfigs.filter((t) => t.key !== 'members')) {
    const rows = tableData[cfg.key] ?? [];
    for (const row of rows) {
      const rowToSave = cfg.key === 'incomes' ? applyIncomeCalculations(row, lookupCache) : row;
      const payload = buildApiPayloadFromSchema(cfg.jsonSchema, rowToSave);

      normalizeApplicationMemberIdPayload(payload, memberIdMap, cfg.title || cfg.key);

      await metadataRequest('POST', cfg.api.insert, { appId: finalAppId }, payload);
    }
  }

  const selected = conditions.map((c) => c.pPriorityId).filter(Boolean).join(',');
  if (selected) await api.saveConditions(finalAppId, selected);
  return finalAppId;
}

const certStyles = StyleSheet.create({
  certItem: { marginBottom: 16 },
  certTitle: { fontSize: 13, fontWeight: '600', color: Colors.primary, marginBottom: 6 },
  certText: { fontSize: 13, color: Colors.textPrimary, lineHeight: 20 },
});

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bgPage },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: {padding: Spacing.lg,paddingBottom: 40},

  condRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: Colors.borderLight },
  condTxt: { fontSize: 13, color: Colors.textPrimary, flex: 1 },
  emptyTxt: { fontSize: 13, color: Colors.textMuted, textAlign: 'center', paddingVertical: 20 },
  webContent: { width: '100%', maxWidth: 1100, alignSelf: 'center' },
  webShell: {
    width: '100%',
    maxWidth: Platform.OS === 'web' ? 1100 : undefined,
    alignSelf: 'center',
    marginTop: 16,
  },
  webFooterShell: {
    width: '100%',
    maxWidth: Platform.OS === 'web' ? 1100 : undefined,
    alignSelf: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  footerLeft: {
    flex: 1,
    alignItems: 'flex-start',
  },
  footerRight: {
    flex: 1,
    alignItems: 'flex-end',
  },
  incomeLimitAlert: {
    marginTop: 12,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },

  incomeLimitAlertSuccess: {
    backgroundColor: '#ecfdf5',
    borderColor: '#6ee7b7',
  },

  incomeLimitAlertWarning: {
    backgroundColor: '#fffbeb',
    borderColor: '#fcd34d',
  },

  incomeLimitAlertError: {
    backgroundColor: '#fef2f2',
    borderColor: '#fca5a5',
  },

  incomeLimitAlertText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
  },

  incomeLimitAlertTextSuccess: {
    color: '#065f46',
  },

  incomeLimitAlertTextWarning: {
    color: '#92400e',
  },

  incomeLimitAlertTextError: {
    color: '#991b1b',
  },
});
