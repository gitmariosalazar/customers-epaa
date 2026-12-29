import type {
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

function normalizePhoneBuckets(phones?: readonly string[]): {
  telefono?: string;
  celular?: string;
  celular2?: string;
} {
  const cleaned = (phones ?? [])
    .map((p) => String(p ?? '').trim())
    .filter((p) => p.length > 0);

  if (cleaned.length === 0) return {};

  const mobiles: string[] = [];
  const landlines: string[] = [];

  for (const phone of cleaned) {
    const digits = phone.replace(/\D/g, '');
    if (digits.startsWith('09') || digits.length === 10) {
      mobiles.push(phone);
    } else {
      landlines.push(phone);
    }
  }

  return {
    telefono: landlines[0],
    celular: mobiles[0] ?? cleaned[0],
    celular2: mobiles[1],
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
    const firstEmail = (customer.emails ?? [])
      .map((e) => String(e ?? '').trim())
      .find((e) => e.length > 0);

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
      email: firstEmail,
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
    const firstEmail = (company.companyEmails ?? [])
      .map((e) => String(e ?? '').trim())
      .find((e) => e.length > 0);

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
      email: firstEmail,
      pais: cleanText(company.companyCountry) ?? 'ECUADOR',
      tipoIdentificacion: cleanText(company.identificationType) ?? 'RUC',
    };
  }
}
