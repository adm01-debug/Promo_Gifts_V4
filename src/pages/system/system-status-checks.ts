export interface StatusItem {
  name: string;
  status: 'error' | 'loading' | 'ok' | 'warning';
  message: string;
  icon: React.ReactNode;
}

export interface CrmTableCheck {
  name: string;
  status: 'error' | 'loading' | 'ok';
  rowCount?: number;
  message: string;
}

export interface RlsCheck {
  table: string;
  status: 'error' | 'ok' | 'warning';
  msg: string;
  code?: string;
  httpStatus: number;
  suggestion: string;
}

export const CRM_CRITICAL_TABLES = [
  'companies',
  'contacts',
  'contact_emails',
  'contact_phones',
  'company_addresses',
  'company_social_media',
  'customers',
  'suppliers',
  'carriers',
];
