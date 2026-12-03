export type SameSitePolicy = 'Strict' | 'Lax' | 'None' | '';

export interface CookieItem {
  id: string;
  name: string;
  value: string;
  domain: string;
  path: string;
  expires: string;
  secure: boolean;
  httpOnly: boolean;
  sameSite: SameSitePolicy;
  enabled: boolean;
}

export type ExportFormat = 'header' | 'prefixed' | 'json' | 'curl' | 'netscape';

export interface PresetConfig {
  id: string;
  label: string;
  url: string;
  cookies: CookieItem[];
}
