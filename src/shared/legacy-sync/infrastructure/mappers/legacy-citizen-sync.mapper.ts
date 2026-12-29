import type {
  CitizenContactItem,
  CompanySyncSource,
  CustomerSyncSource,
  LegacyCitizenSyncPayload,
} from '../../domain/ports/legacy-citizen-sync.port';

export interface CustomerCatalogLabels {
  readonly sexo?: string | null;
  readonly estadoCivil?: string | null;
  readonly profesion?: string | null;
  readonly ciudadDomicilio?: string | null;
  readonly canton?: string | null;
}

export interface CompanyLocationLabels {
  readonly ciudadDomicilio?: string | null;
  readonly canton?: string | null;
}

const PHONE_OBJECT_KEYS: ReadonlyArray<string> = [
  'numero',
  'phone',
  'telefono',
  'celular',
  'number',
  'value',
];

const EMAIL_OBJECT_KEYS: ReadonlyArray<string> = [
  'correo',
  'email',
  'value',
];

const INVALID_OBJECT_STRING = /^\[object\s+[^\]]+\]$/i;

function extractContactValues(
  items: readonly CitizenContactItem[] | undefined,
  candidateKeys: ReadonlyArray<string>,
): string[] {
  const result: string[] = [];
  const seen = new Set<string>();

  const pushClean = (raw: string): void => {
    for (const part of raw.split(',')) {
      const trimmed = part.trim();
      if (!trimmed || INVALID_OBJECT_STRING.test(trimmed)) continue;
      const key = trimmed.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        result.push(trimmed);
      }
    }
  };

  for (const item of items ?? []) {
    if (typeof item === 'string') {
      pushClean(item);
      continue;
    }
    if (item && typeof item === 'object') {
      for (const prop of candidateKeys) {
        const value = item[prop];
        if (typeof value === 'string' && value.trim().length > 0) {
          pushClean(value);
          break;
        }
        if (typeof value === 'number' && Number.isFinite(value)) {
          pushClean(String(value));
          break;
        }
      }
    }
  }

  return result;
}

function normalizePhoneBuckets(phones?: readonly CitizenContactItem[]): {
  telefono?: string;
  celular?: string;
  celular2?: string;
} {
  const cleaned = extractContactValues(phones, PHONE_OBJECT_KEYS);
  if (cleaned.length === 0) return {};

  const mobiles: string[] = [];
  const landlines: string[] = [];

  for (const phone of cleaned) {
    const digits = phone.replace(/\D/g, '');
    const isMobile =
      digits.startsWith('09') ||
      (digits.startsWith('5939') && digits.length >= 12) ||
      digits.length === 10;

    if (isMobile) {
      mobiles.push(phone);
    } else {
      landlines.push(phone);
    }
  }

  return {
    telefono: landlines.length > 0 ? landlines.join(',') : undefined,
    celular: mobiles.length > 0 ? mobiles.join(',') : undefined,
    celular2: mobiles.length > 1 ? mobiles[1] : undefined,
  };
}

function toIsoDateOrUndefined(
  value?: Date | string | null,
): string | undefined {
  if (!value) return undefined;
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

function cleanText(value?: string | null): string | undefined {
  if (value === undefined || value === null) return undefined;
  const trimmed = String(value).trim();
  return trimmed === '' ? undefined : trimmed;
}

/**
 * LegacyCitizenSyncMapper — Pure Mapper (SRP)
 *
 * Traduce entidades de Persona Natural (`clients`) y Empresa (`company`) al contrato
 * de sincronización `epaa-legacy.citizens.sync-upsert` (`dbo.CIUDADANO`).
 */
export class LegacyCitizenSyncMapper {
  public static fromCustomer(
    customer: CustomerSyncSource,
    labels: CustomerCatalogLabels = {},
  ): LegacyCitizenSyncPayload {
    const phones = normalizePhoneBuckets(customer.phoneNumbers);
    const emails = extractContactValues(customer.emails, EMAIL_OBJECT_KEYS);

    return {
      cedula: String(customer.customerId).trim(),
      apellidos: String(customer.lastName ?? '').trim() || 'SIN APELLIDO',
      nombres: String(customer.firstName ?? '').trim() || 'SIN NOMBRE',
      canton: cleanText(labels.canton),
      ciudadDomicilio: cleanText(labels.ciudadDomicilio),
      direccionDomicilio: cleanText(customer.address),
      telefono: phones.telefono,
      celular: phones.celular,
      celular2: phones.celular2,
      email: emails.length > 0 ? emails.join(',') : undefined,
      fechaNacimiento: toIsoDateOrUndefined(customer.dateOfBirth),
      estadoCivil: cleanText(labels.estadoCivil),
      pais: cleanText(customer.originCountry) ?? 'ECUADOR',
      sexo: cleanText(labels.sexo),
      fallecido:
        customer.deceased !== undefined ? Boolean(customer.deceased) : undefined,
      profesion: cleanText(labels.profesion),
      tipoIdentificacion: cleanText(customer.identificationType),
    };
  }

  public static fromCompany(
    company: CompanySyncSource,
    labels: CompanyLocationLabels = {},
  ): LegacyCitizenSyncPayload {
    const phones = normalizePhoneBuckets(company.companyPhones);
    const emails = extractContactValues(
      company.companyEmails,
      EMAIL_OBJECT_KEYS,
    );

    const socialReason = cleanText(company.socialReason);
    const commercialName = cleanText(company.companyName);

    return {
      cedula: String(company.companyRuc).trim(),
      apellidos: socialReason ?? commercialName ?? 'SIN RAZON SOCIAL',
      nombres: commercialName ?? socialReason ?? 'SIN NOMBRE',
      canton: cleanText(labels.canton),
      ciudadDomicilio: cleanText(labels.ciudadDomicilio),
      direccionDomicilio: cleanText(company.companyAddress),
      telefono: phones.telefono,
      celular: phones.celular,
      celular2: phones.celular2,
      email: emails.length > 0 ? emails.join(',') : undefined,
      pais: cleanText(company.companyCountry) ?? 'ECUADOR',
      tipoIdentificacion: cleanText(company.identificationType) ?? 'RUC',
    };
  }
}
