// src/services/api.ts
import axios, { AxiosInstance, AxiosError } from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Municipality, AuthState, Application, ApplicationMember,
  ApplicationIncome, ApplicationAsset, PriorityCondition,
  LookupItem, AppComment, DocRequested, StatusHistory,
  WaitListInfo, MunicipioFormSchema, PortalConfig,
} from '../types';

const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:5000';


function getFirstDefined(obj: any, keys: string[]): any {
  if (!obj) return undefined;
  for (const key of keys) {
    if (obj[key] !== undefined && obj[key] !== null) return obj[key];
    const foundKey = Object.keys(obj).find((k) => k.toLowerCase() === key.toLowerCase());
    if (foundKey && obj[foundKey] !== undefined && obj[foundKey] !== null) return obj[foundKey];
  }
  return undefined;
}

function normalizeLookupResponse(rows: any): LookupItem[] {
  if (!Array.isArray(rows)) return [];

  // IMPORTANTE:
  // ZipCode ahora llega con id/value tipo "00949|123|TOA BAJA".
  // La versión anterior hacía Number(idRaw) y descartaba cualquier id que no fuera numérico.
  // Eso vaciaba lookupCache.ZipCode y por eso el textbox de ciudad nunca se llenaba.
  const map = new Map<string, LookupItem>();

  for (const row of rows) {
    const idRaw = getFirstDefined(row, [
      'id', 'ID', 'value', 'VALUE',
      'P_ID', 'LOOKUP_ID', 'P_LOOKUP_ID',
      'P_GENDER_TYPE_ID', 'P_RELATION_CODE_ID', 'P_RACE_TYPE_ID', 'P_ETHNICITY_ID',
      'P_CITIZENSHIP_ID', 'P_INCOME_TYPE_ID', 'P_INCOME_FREQUENCY_ID', 'P_ASSETS_TYPE_ID',
      'P_PROGRAM_TYPE_ID', 'P_JOB_STATUS_TYPE_ID', 'P_STATUS_CIVIL_TYPE_ID',
      'P_LIVING_TYPE_ID', 'P_RESIDENCE_TYPE_ID', 'P_SOURCE_TYPE_ID',
      'P_PRIORITY_TYPE_ID', 'P_STATUS_TYPE_ID', 'P_TEL_TYPE_ID', 'P_CITY_ID', 'P_ZIP_CODE_ID'
    ]);

    const nameRaw = getFirstDefined(row, [
      'name', 'NAME', 'label', 'LABEL', 'text', 'TEXT', 'description', 'DESCRIPTION',
      'LOOKUP_NM', 'DISPLAY_NM', 'VALUE_NM', 'TYPE_NM', 'NM',
      'GENDER_TYPE_NM', 'RELATION_NM', 'RELATION_CODE_NM', 'RACE_TYPE_NM', 'ETHNICITY_NM',
      'CITIZENSHIP_NM', 'INCOME_TYPE_NM', 'INCOME_FREQUENCY_NM', 'ASSETS_TYPE_NM',
      'PROGRAM_TYPE_NM', 'JOB_STATUS_NM', 'STATUS_CIVIL_NM', 'LIVING_TYPE_NM',
      'RESIDENCE_TYPE_NM', 'SOURCE_TYPE_NM', 'PRIORITY_NM', 'STATUS_NM', 'TEL_TYPE_NM',
      'CITY_NM', 'CITY_NAME', 'ZIP_CODE', 'ZIPCODE'
    ]);

    if (idRaw === undefined || idRaw === null || idRaw === '') continue;

    const numericId = Number(idRaw);
    const id: any = Number.isFinite(numericId) && !String(idRaw).includes('|')
      ? numericId
      : String(idRaw);

    const name = String(nameRaw ?? getFirstDefined(row, ['label', 'text', 'zipCode', 'ZIP_CODE']) ?? idRaw).trim();
    const key = String(id);

    if (!map.has(key)) {
      map.set(key, {
        ...row, // NO BORRAR: preserva value, label, zipCode, cityId, cityName, isExcByDef, etc.
        id,
        value: getFirstDefined(row, ['value', 'VALUE']) ?? id,
        label: getFirstDefined(row, ['label', 'LABEL', 'text', 'TEXT']) ?? name,
        name,
        hudCode: getFirstDefined(row, ['hudCode', 'HUD_CODE'])?.toString(),
        factor: Number(getFirstDefined(row, ['factor','Factor','FACTOR']) ?? 0) || undefined,
        orderView: Number(getFirstDefined(row, ['orderView', 'ORDER_VIEW']) ?? 0) || undefined,
        zipCode: getFirstDefined(row, ['zipCode', 'ZipCode', 'ZIP_CODE', 'ZIPCODE'])?.toString(),
        cityId: getFirstDefined(row, ['cityId', 'CityId', 'CITY_ID', 'F_CITY_ID', 'fCityId']),
        cityName: getFirstDefined(row, ['cityName', 'CityName', 'CITY_NM', 'CITY_NAME', 'City', 'CITY'])?.toString(),
        isExcByDef: getFirstDefined(row, ['isExcByDef', 'IsExcByDef', 'IS_EXC_BY_DEF']),
      } as any);
    }
  }

  return Array.from(map.values()).sort((a: any, b: any) =>
    (a.orderView ?? 9999) - (b.orderView ?? 9999) || String(a.name ?? '').localeCompare(String(b.name ?? ''))
  );
}

class ApiService {
  private http: AxiosInstance;

  constructor() {
    this.http = axios.create({
      baseURL: BASE_URL,
      timeout: 15000,
      headers: { 'Content-Type': 'application/json' },
    });

    // Attach JWT on every request
    this.http.interceptors.request.use(async (cfg) => {
      const token = await AsyncStorage.getItem('auth_token');
      if (token) cfg.headers.Authorization = `Bearer ${token}`;
      return cfg;
    });

    // Handle 401 globally
    this.http.interceptors.response.use(
      (r) => r,
      async (err: AxiosError) => {
        if (err.response?.status === 401)
          await AsyncStorage.multiRemove(['auth_token', 'auth_user', 'auth_client']);
        return Promise.reject(this.parseError(err));
      }
    );
  }

  private parseError(err: AxiosError): Error {
    const d = err.response?.data as any;
    return new Error(d?.message ?? d?.title ?? err.message ?? 'Error de conexión');
  }

  // ── Auth storage helpers ──────────────────────────────────────────────────
  async saveSession(auth: AuthState): Promise<void> {
    await AsyncStorage.setItem('auth_token',  auth.token);
    await AsyncStorage.setItem('auth_user',   JSON.stringify(auth.user));
    await AsyncStorage.setItem('auth_client', JSON.stringify(auth.client));
  }

  async clearSession(): Promise<void> {
    await AsyncStorage.multiRemove(['auth_token', 'auth_user', 'auth_client',
                                    'last_municipality']);
  }

  async getStoredUser() {
    const raw = await AsyncStorage.getItem('auth_user');
    return raw ? JSON.parse(raw) : null;
  }

  async getStoredClient() {
    const raw = await AsyncStorage.getItem('auth_client');
    return raw ? JSON.parse(raw) : null;
  }

  // ── Municipalities ────────────────────────────────────────────────────────
  async getMunicipalities(): Promise<Municipality[]> {
    const { data } = await this.http.get('/api/municipalities');
    return data;
  }

  // ── Auth ──────────────────────────────────────────────────────────────────
  async register(payload: {
    municipalityId: number; email: string; password: string;
    firstName: string; middleName?: string; lastName1: string; lastName2?: string; phone: string;
  }): Promise<AuthState> {
    const { data } = await this.http.post('/api/auth/register', payload);
    const auth: AuthState = { token: data.token, user: data.user, client: data.client };
    await this.saveSession(auth);
    await AsyncStorage.setItem('last_municipality', String(payload.municipalityId));
    return auth;
  }

  async login(municipalityId: number, email: string, password: string): Promise<AuthState> {
    const { data } = await this.http.post('/api/auth/login', { municipalityId, email, password });
    const auth: AuthState = { token: data.token, user: data.user, client: data.client };
    await this.saveSession(auth);
    await AsyncStorage.setItem('last_municipality', String(municipalityId));
    return auth;
  }

  async recover(municipalityId: number, email: string): Promise<void> {
    await this.http.post('/api/auth/recover', { municipalityId, email });
  }

  async logout(): Promise<void> { await this.clearSession(); }

  async getLastMunicipalityId(): Promise<number | null> {
    const raw = await AsyncStorage.getItem('last_municipality');
    return raw ? parseInt(raw, 10) : null;
  }

  // ── Applications ──────────────────────────────────────────────────────────
  async getMyApplication(): Promise<Application | null> {
    const { data } = await this.http.get('/api/applications/my');
    if (!data || data.length === 0) return null;
    const row = data[0];
    const appId = row['P_APPLICATION_ID'] ?? row['p_APPLICATION_ID']
        ?? row['p_application_id'] ?? row['applicationId'];

    if (!appId) return null; // evita que llegue applicationId=undefined
    return {
      applicationId:       row['P_APPLICATION_ID']   ?? row['p_APPLICATION_ID'],
      applicationNo:       row['APPLICATION_NO'],
      statusId:            row['F_STATUS_ID'],
      statusNm:            row['STATUS_NM'],
      createdAt:           row['CREATE_DT'],
      isEditable:          !!row['IS_EDITABLE'],
      waitListNum:         row['WAIT_LIST_NUM'],
      notes:               row['NOTES'],
      certificationsJson:  row['CERTIFICATIONS_JSON'],
      logoUrl:             row['CURRENT_LOGO_URL'],
      clientNm:            row['CLIENT_NM'],
    };
  }

  async createApplication(): Promise<number> {
    const { data } = await this.http.post('/api/applications');
    return data.applicationId;
  }

  async saveApplication(id: number, payload: any): Promise<any> {
    return (await this.http.put(`/api/applications/${id}`, payload)).data;
  }

  async submitApplication(id: number): Promise<void> {
    await this.http.post(`/api/applications/${id}/submit`);
  }

  async validateSsn(ssn: string, excludeAppId?: number) {
    const { data } = await this.http.get('/api/applications/validate-ssn',
      { params: { ssn, excludeAppId } });
    return data as { isValid: boolean; errorMsg: string };
  }

  async getHistory(id: number): Promise<StatusHistory[]> {
    const { data } = await this.http.get(`/api/applications/${id}/history`);
    return data;
  }

  async getWaitlist(id: number): Promise<WaitListInfo | null> {
    try {
      const { data } = await this.http.get(`/api/applications/${id}/waitlist`);
      return { position: data['POSITION'], waitListDate: data['WAIT_LIST_DATE'], totalInList: data['TOTAL_IN_LIST'] };
    } catch { return null; }
  }

  async getComments(id: number): Promise<AppComment[]> {
    const { data } = await this.http.get(`/api/applications/${id}/comments`);
    return data;
  }

  async getAddress(addressId: number): Promise<any | null> {
    if (!addressId || addressId <= 0) return null;

    try {
      const { data } = await this.http.get(`/api/applications/addresses/${addressId}`);
      return Array.isArray(data) ? data[0] : data;
    } catch {
      return null;
    }
  }

  async getDocuments(id: number): Promise<DocRequested[]> {
    const { data } = await this.http.get(`/api/applications/${id}/documents`);
    return data;
  }

  // ── Members ───────────────────────────────────────────────────────────────
  async getMembers(appId: number): Promise<ApplicationMember[]> {
    const { data } = await this.http.get(`/api/applications/${appId}/members`);
    return data;
  }

  async addMember(appId: number, m: Omit<ApplicationMember, 'pApplicationMemberId' | 'fApplicationId'>): Promise<any> {
    const { data } = await this.http.post(`/api/applications/${appId}/members`, m);
    return data;
  }

  async updateMember(appId: number, memberId: number, m: any): Promise<void> {
    await this.http.put(`/api/applications/${appId}/members/${memberId}`, m);
  }

  async deleteMember(appId: number, memberId: number): Promise<void> {
    await this.http.delete(`/api/applications/${appId}/members/${memberId}`);
  }

  // ── Incomes ───────────────────────────────────────────────────────────────
  async getIncomes(appId: number): Promise<ApplicationIncome[]> {
    const { data } = await this.http.get(`/api/applications/${appId}/incomes`);
    return data;
  }

  async addIncome(appId: number, inc: any): Promise<any> {
    const { data } = await this.http.post(`/api/applications/${appId}/incomes`, inc);
    return data;
  }

  async updateIncome(appId: number, incomeId: number, inc: any): Promise<void> {
    await this.http.put(`/api/applications/${appId}/incomes/${incomeId}`, inc);
  }

  async deleteIncome(appId: number, incomeId: number): Promise<void> {
    await this.http.delete(`/api/applications/${appId}/incomes/${incomeId}`);
  }

  async getIncomeLimit(applicationId: number, familySize: number, annualNetIncome: number): Promise<any> {
    const { data } = await this.http.get(
        `/api/applications/income-limit?applicationId=${applicationId}&familySize=${familySize}&annualNetIncome=${annualNetIncome}`
    );
    return data;
  }

  // ── Assets ────────────────────────────────────────────────────────────────
  async getAssets(appId: number): Promise<ApplicationAsset[]> {
    const { data } = await this.http.get(`/api/applications/${appId}/assets`);
    return data;
  }

  async addAsset(appId: number, a: any): Promise<any> {
    const { data } = await this.http.post(`/api/applications/${appId}/assets`, a);
    return data;
  }

  async updateAsset(appId: number, assetId: number, a: any): Promise<void> {
    await this.http.put(`/api/applications/${appId}/assets/${assetId}`, a);
  }

  async deleteAsset(appId: number, assetId: number): Promise<void> {
    await this.http.delete(`/api/applications/${appId}/assets/${assetId}`);
  }

  // ── Conditions ────────────────────────────────────────────────────────────
  async getConditions(appId: number): Promise<PriorityCondition[]> {
    const { data } = await this.http.get(`/api/applications/${appId}/conditions`);
    return data;
  }

  async saveConditions(appId: number, priorityTypeString: string): Promise<void> {
    await this.http.put(`/api/applications/${appId}/conditions`, { priorityTypeString });
  }


  // ── Temporary application draft ───────────────────────────────────────────
  async getApplicationDraft(): Promise<any | null> {
    const { data } = await this.http.get('/api/application-draft');
    return data;
  }

  async saveApplicationDraft(payload: { formVersion?: string; currentStep: number; jsonData?: string; notes?: string; certificationsJson?: string }): Promise<any> {
    const { data } = await this.http.put('/api/application-draft', payload);
    return data;
  }

  async getApplicationDraftRows(entity?: string): Promise<any[]> {
    const { data } = await this.http.get('/api/application-draft/rows', { params: { entity } });
    return Array.isArray(data) ? data : [];
  }

  async saveApplicationDraftRow(payload: { entityName: string; tempRowId?: string; realRowId?: number; jsonData: string; delFlag?: boolean }): Promise<any> {
    const { data } = await this.http.put('/api/application-draft/rows', payload);
    return data;
  }

  async markApplicationDraftSubmitted(applicationId: number): Promise<any> {
    const { data } = await this.http.post(`/api/application-draft/mark-submitted/${applicationId}`);
    return data;
  }

  async getApplicationDetail(appId: number): Promise<any> {
    const { data } = await this.http.get(`/api/applications/${appId}/detail`);
    return data;
  }

  // ── JSON Forms schema ─────────────────────────────────────────────────────
  async getFormSchema(clientId: number): Promise<MunicipioFormSchema> {
    const { data } = await this.http.get(`/api/forms/${clientId}`);
    return data;
  }

  async upsertFormSchema(clientId: number, payload: { formVersion: string; jsonSchema: string; uiSchema: string }): Promise<void> {
    await this.http.put(`/api/forms/${clientId}`, payload);
  }

  // ── Lookups ───────────────────────────────────────────────────────────────
  async getLookup(type: string): Promise<LookupItem[]> {
    const { data } = await this.http.get(`/api/lookups/${type}`);
    return normalizeLookupResponse(data);
  }


  // ── Metadata-driven generic request ───────────────────────────────────────
  async metadataRequest(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, payload?: any): Promise<any> {
    if (!path || !path.startsWith('/api/')) {
      throw new Error('Ruta metadata inválida. La ruta debe comenzar con /api/.');
    }

    if (method === 'GET') {
      const { data } = await this.http.get(path);
      return data;
    }

    if (method === 'POST') {
      const { data } = await this.http.post(path, payload ?? {});
      return data;
    }

    if (method === 'PUT') {
      const { data } = await this.http.put(path, payload ?? {});
      return data;
    }

    if (method === 'DELETE') {
      const { data } = await this.http.delete(path);
      return data;
    }

    throw new Error(`Método metadata no soportado: ${method}`);
  }

  // ── Config ────────────────────────────────────────────────────────────────
  async getConfig(): Promise<PortalConfig> {
    const { data } = await this.http.get('/api/config');
    return data;
  }
}

export const api = new ApiService();
