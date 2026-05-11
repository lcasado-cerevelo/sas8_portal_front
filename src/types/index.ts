// src/types/index.ts

// ── Municipality / PHA ────────────────────────────────────────────────────────
export interface Municipality {
  id:   number;
  name: string;
  code: string;   // PHA code e.g. "RQ009"
}

// ── Auth / User ───────────────────────────────────────────────────────────────
export interface PortalUser {
  id:             number;
  email:          string;
  firstName:      string;
  lastName1:      string;
  municipalityId: number;
  clientId:       number;
  phaCode:        string;
  dbServer:       string;
}

export interface ClientInfo {
  name:         string;
  logoUrl:      string;
  logoH:        number;
  supportEmail: string;
}

export interface AuthState {
  token:    string;
  user:     PortalUser;
  client:   ClientInfo;
}

// ── Application ───────────────────────────────────────────────────────────────
export type ApplicationStatus = 'Draft' | 'Submitted' | 'UnderReview' | 'WaitList' | 'Approved' | 'Denied';

export interface Application {
  applicationId:   number;
  applicationNo:   string;
  statusId:        number;
  statusNm:        string;
  createdAt:       string;
  isEditable:      boolean;
  waitListNum?:    number;
  notes?:          string;
  certificationsJson?: string;
  logoUrl?:        string;
  clientNm?:       string;
}

// ── Application sub-records ───────────────────────────────────────────────────
export interface ApplicationMember {
  pApplicationMemberId?: number;
  fApplicationId:        number;
  ssn:                   string;   // formatted XXX-XX-XXXX in UI, stored without hyphens
  fSexCodeId:            number;
  firstNm:               string;
  middleNm?:             string;
  lastNm1:               string;
  lastNm2?:              string;
  birthDt:               string;   // YYYY-MM-DD
  fRelationCodeId:       number;
  fRaceTypeId:           number;
  fEthnicityId:          number;
  fCitizenshipId:        number;
  isDisability:          boolean;
  isImpedido:            boolean;
  alienNo?:              string;
  occupation?:           string;
  // Display fields (from SELECT joins)
  fullNm?:               string;
  relationNm?:           string;
  genderNm?:             string;
}

export interface ApplicationIncome {
  pApplicationIncomeId?:  number;
  fApplicationMemberId:   number;
  fApplicationId:         number;
  fIncomeTypeId:          number;
  incomeTypeDay:          number;
  incomeTypeAmt:          number;
  fIncomeFrequency:       number;
  annualAmount:           number;
  annualExclusion:        number;
  netIncome:              number;
  // Display
  fullNm?:                string;
  incomeNm?:              string;
  frecuencyNm?:           string;
}

export interface ApplicationAsset {
  pApplicationAssetsId?:  number;
  fApplicationMemberId:   number;
  fApplicationId:         number;
  fAssetsTypeId:          number;
  cashValueAmt:           number;
  anticipatedIncomeAmt:   number;
  // Display
  fullNm?:                string;
  assetsNm?:              string;
}

export interface PriorityCondition {
  isSelected:     boolean;
  pPriorityId:    number;
  priorityNm:     string;
  priorityPoint:  number;
}

// ── Lookup item (all dropdowns) ───────────────────────────────────────────────
export interface LookupItem {
  id:        number;
  name:      string;
  hudCode?:  string;
  factor?:   number;  // for IncomeFrecuency
  orderView?: number;
  [key: string]: any;
}

// ── Comments / Documents / Status ────────────────────────────────────────────
export interface AppComment {
  pCommentId:   number;
  commentDescr: string;
  createDt:     string;
  authorNm:     string;
}

export interface DocRequested {
  pDocRequestedId: number;
  docName:         string;
  description:     string;
  dateRequested:   string;
  dateDue?:        string;
  docStatus:       'Pending' | 'Expired';
}

export interface StatusHistory {
  pApplicationStatHistId: number;
  fStatusId:              number;
  statusNm:               string;
  statusDt:               string;
  commentChanged?:        string;
}

export interface WaitListInfo {
  position:      number;
  waitListDate:  string;
  totalInList:   number;
}

// ── JSON Forms schema (loaded from DB) ───────────────────────────────────────
export interface MunicipioFormSchema {
  formSchemaId:       number;
  clientId:           number;
  formVersion:        string;
  jsonSchema:         object;
  uiSchema:           object;
  fechaActualizacion: string;
}

// ── Portal config ─────────────────────────────────────────────────────────────
export interface PortalConfig {
  dbConfig: Array<{ configKey: string; configValue: string; configDescr: string }>;
  app: {
    defaultLogoUrl: string;
    defaultLogoH:   number;
    appName:        string;
    appDescription: string;
  };
}
