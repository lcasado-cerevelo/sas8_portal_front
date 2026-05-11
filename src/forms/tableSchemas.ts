// src/forms/tableSchemas.ts
// These schemas drive the EditableTable modals for:
//   - Composición familiar  → APPLICATION_MEMBER_INSERT/UPDATE
//   - Ingresos              → APPLICATION_INCOME_INSERT/UPDATE
//   - Activos               → APPLICATION_ASSETS_INSERT/UPDATE
//
// Enums are populated dynamically from API lookups (/api/lookups/{type}).
// The buildXxxSchema functions accept lookup arrays so the UI always shows
// the real values from the municipality's database.

import { LookupItem } from '../types';

const uniqueItems = (items: LookupItem[]) => {
  const map = new Map<number, LookupItem>();
  for (const item of items ?? []) {
    if (!item || item.id === undefined || item.id === null) continue;
    if (!map.has(item.id)) map.set(item.id, item);
  }
  return Array.from(map.values());
};
const toOneOf = (items: LookupItem[]) => uniqueItems(items).map((i) => ({ const: i.id, title: String(i.name) }));

// ── MEMBER schema ─────────────────────────────────────────────────────────────
export function buildMemberSchema(lookups: {
  genderTypes:      LookupItem[];
  relationTypes:    LookupItem[];
  raceTypes:        LookupItem[];
  ethnicityTypes:   LookupItem[];
  citizenshipTypes: LookupItem[];
}) {
  return {
    jsonSchema: {
      type: 'object',
      required: ['ssn', 'firstNm', 'lastNm1', 'birthDt', 'fSexCodeId',
                 'fRelationCodeId', 'fRaceTypeId', 'fEthnicityId', 'fCitizenshipId'],
      properties: {
        ssn:             { type: 'string', title: 'Seguro Social', pattern: '^\\d{3}-\\d{2}-\\d{4}$', description: 'Formato XXX-XX-XXXX' },
        firstNm:         { type: 'string', title: 'Nombre', minLength: 1 },
        middleNm:        { type: 'string', title: 'Segundo nombre' },
        lastNm1:         { type: 'string', title: 'Primer apellido', minLength: 1 },
        lastNm2:         { type: 'string', title: 'Segundo apellido' },
        birthDt:         { type: 'string', format: 'date', title: 'Fecha de nacimiento' },
        fSexCodeId:      { type: 'integer', title: 'Sexo',
                           oneOf: toOneOf(lookups.genderTypes) },
        fRelationCodeId: { type: 'integer', title: 'Relación con jefe de familia',
                           oneOf: toOneOf(lookups.relationTypes) },
        fRaceTypeId:     { type: 'integer', title: 'Raza',
                           oneOf: toOneOf(lookups.raceTypes) },
        fEthnicityId:    { type: 'integer', title: 'Etnicidad',
                           oneOf: toOneOf(lookups.ethnicityTypes) },
        fCitizenshipId:  { type: 'integer', title: 'Ciudadanía',
                           oneOf: toOneOf(lookups.citizenshipTypes) },
        isDisability:    { type: 'boolean', title: 'Tiene incapacidad', default: false },
        isImpedido:      { type: 'boolean', title: 'Está impedido', default: false },
        alienNo:         { type: 'string', title: 'Número de extranjero (Alien No.)' },
        occupation:      { type: 'string', title: 'Ocupación' },
      },
    },
    uiSchema: {
      type: 'VerticalLayout',
      elements: [
        { type: 'HorizontalLayout', elements: [
          { type: 'Control', scope: '#/properties/firstNm' },
          { type: 'Control', scope: '#/properties/middleNm' },
        ]},
        { type: 'HorizontalLayout', elements: [
          { type: 'Control', scope: '#/properties/lastNm1' },
          { type: 'Control', scope: '#/properties/lastNm2' },
        ]},
        { type: 'HorizontalLayout', elements: [
          { type: 'Control', scope: '#/properties/ssn' },
          { type: 'Control', scope: '#/properties/birthDt' },
        ]},
        { type: 'HorizontalLayout', elements: [
          { type: 'Control', scope: '#/properties/fSexCodeId' },
          { type: 'Control', scope: '#/properties/fRelationCodeId' },
        ]},
        { type: 'HorizontalLayout', elements: [
          { type: 'Control', scope: '#/properties/fRaceTypeId' },
          { type: 'Control', scope: '#/properties/fEthnicityId' },
        ]},
        { type: 'Control', scope: '#/properties/fCitizenshipId' },
        { type: 'HorizontalLayout', elements: [
          { type: 'Control', scope: '#/properties/isDisability' },
          { type: 'Control', scope: '#/properties/isImpedido' },
        ]},
        { type: 'HorizontalLayout', elements: [
          { type: 'Control', scope: '#/properties/alienNo' },
          { type: 'Control', scope: '#/properties/occupation' },
        ]},
      ],
    },
  };
}

// ── INCOME schema ─────────────────────────────────────────────────────────────
export function buildIncomeSchema(lookups: {
  members:          LookupItem[];   // loaded from APPLICATION_MEMBER_SELECT
  incomeTypes:      LookupItem[];
  incomeFrecuency:  LookupItem[];
}) {
  return {
    jsonSchema: {
      type: 'object',
      required: ['fApplicationMemberId', 'fIncomeTypeId', 'incomeTypeAmt', 'fIncomeFrequency'],
      properties: {
        fApplicationMemberId: { type: 'integer', title: 'Miembro del hogar',
                                oneOf: toOneOf(lookups.members) },
        fIncomeTypeId:        { type: 'integer', title: 'Tipo de ingreso',
                                oneOf: toOneOf(lookups.incomeTypes) },
        incomeTypeDays:       { type: 'integer', title: 'Días laborados en período', default: 0, minimum: 0 },
        incomeTypeAmt:        { type: 'number',  title: 'Monto por período ($)', minimum: 0 },
        fIncomeFrequency:     { type: 'integer', title: 'Frecuencia de pago',
                                oneOf: toOneOf(lookups.incomeFrecuency) },
        annualAmount:         { type: 'number',  title: 'Monto anual ($)', minimum: 0, default: 0,
                                description: 'Calculado: monto × factor frecuencia' },
        annualExclusion:      { type: 'number',  title: 'Exclusión anual ($)', minimum: 0, default: 0 },
        netIncome:            { type: 'number',  title: 'Ingreso neto anual ($)', minimum: 0, default: 0 },
      },
    },
    uiSchema: {
      type: 'VerticalLayout',
      elements: [
        { type: 'Control', scope: '#/properties/fApplicationMemberId' },
        { type: 'Control', scope: '#/properties/fIncomeTypeId' },
        { type: 'HorizontalLayout', elements: [
          { type: 'Control', scope: '#/properties/incomeTypeAmt' },
          { type: 'Control', scope: '#/properties/fIncomeFrequency' },
        ]},
        { type: 'Control', scope: '#/properties/incomeTypeDays' },
        { type: 'Group', label: 'Totales anuales', elements: [
          { type: 'HorizontalLayout', elements: [
            { type: 'Control', scope: '#/properties/annualAmount' },
            { type: 'Control', scope: '#/properties/annualExclusion' },
            { type: 'Control', scope: '#/properties/netIncome' },
          ]},
        ]},
      ],
    },
  };
}

// ── ASSETS schema ─────────────────────────────────────────────────────────────
export function buildAssetSchema(lookups: {
  members:     LookupItem[];
  assetsTypes: LookupItem[];
}) {
  return {
    jsonSchema: {
      type: 'object',
      required: ['fApplicationMemberId', 'fAssetsTypeId', 'cashValueAmt'],
      properties: {
        fApplicationMemberId: { type: 'integer', title: 'Miembro del hogar',
                                oneOf: toOneOf(lookups.members) },
        fAssetsTypeId:        { type: 'integer', title: 'Tipo de activo',
                                oneOf: toOneOf(lookups.assetsTypes) },
        cashValueAmt:         { type: 'number', title: 'Valor en efectivo ($)', minimum: 0 },
        anticipatedIncomeAmt: { type: 'number', title: 'Ingreso anual anticipado ($)', minimum: 0, default: 0,
                                description: 'Intereses, dividendos u otros ingresos anuales del activo' },
      },
    },
    uiSchema: {
      type: 'VerticalLayout',
      elements: [
        { type: 'Control', scope: '#/properties/fApplicationMemberId' },
        { type: 'Control', scope: '#/properties/fAssetsTypeId' },
        { type: 'HorizontalLayout', elements: [
          { type: 'Control', scope: '#/properties/cashValueAmt' },
          { type: 'Control', scope: '#/properties/anticipatedIncomeAmt' },
        ]},
      ],
    },
  };
}

// ── Empty row defaults ────────────────────────────────────────────────────────
export const EMPTY_MEMBER = {
  ssn: '', firstNm: '', middleNm: '', lastNm1: '', lastNm2: '',
  birthDt: '', fSexCodeId: undefined, fRelationCodeId: undefined,
  fRaceTypeId: undefined, fEthnicityId: undefined, fCitizenshipId: undefined,
  isDisability: false, isImpedido: false, alienNo: '', occupation: '',
};

export const EMPTY_INCOME = {
  fApplicationMemberId: undefined, fIncomeTypeId: undefined,
  incomeTypeDays: 0, incomeTypeAmt: 0, fIncomeFrequency: undefined,
  annualAmount: 0, annualExclusion: 0, netIncome: 0,
};

export const EMPTY_ASSET = {
  fApplicationMemberId: undefined, fAssetsTypeId: undefined,
  cashValueAmt: 0, anticipatedIncomeAmt: 0,
};
