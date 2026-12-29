export const LEGACY_CITIZEN_SYNC_PORT = Symbol('LEGACY_CITIZEN_SYNC_PORT');

export type CitizenContactItem = string | Readonly<Record<string, unknown>>;

export interface CustomerSyncSource {
  readonly customerId: string | number;
  readonly firstName: string;
  readonly lastName: string;
  readonly emails?: readonly CitizenContactItem[];
  readonly phoneNumbers?: readonly CitizenContactItem[];
  readonly dateOfBirth?: Date | string | null;
  readonly sexId?: number | null;
  readonly civilStatus?: number | null;
  readonly address?: string | null;
  readonly professionId?: number | null;
  readonly originCountry?: string | null;
  readonly identificationType?: string | null;
  readonly parishId?: string | null;
  readonly deceased?: boolean;
}

export interface CompanySyncSource {
  readonly companyRuc: string;
  readonly companyName: string;
  readonly socialReason: string;
  readonly companyAddress?: string | null;
  readonly companyParishId?: string | null;
  readonly companyCountry?: string | null;
  readonly companyEmails?: readonly CitizenContactItem[];
  readonly companyPhones?: readonly CitizenContactItem[];
  readonly identificationType?: string | null;
}

export interface LegacyCitizenSyncPayload {
  readonly cedula: string;
  readonly apellidos: string;
  readonly nombres: string;
  readonly canton?: string | null;
  readonly ciudadDomicilio?: string | null;
  readonly direccionDomicilio?: string | null;
  readonly telefono?: string | null;
  readonly celular?: string | null;
  readonly celular2?: string | null;
  readonly email?: string | null;
  readonly fechaNacimiento?: string | null;
  readonly estadoCivil?: string | null;
  readonly pais?: string | null;
  readonly sexo?: string | null;
  readonly fallecido?: boolean;
  readonly profesion?: string | null;
  readonly tipoIdentificacion?: string | null;
}

/**
 * ILegacyCitizenSyncPort — Domain Output Port (DIP + ISP)
 *
 * Desacopla `CustomerService` y `CompanyService` del transporte Kafka y de SQL Server.
 * Todas las implementaciones deben ser fire-and-forget y nunca propagar excepciones
 * al flujo transaccional principal de PostgreSQL.
 */
export interface ILegacyCitizenSyncPort {
  syncCustomer(customer: CustomerSyncSource): void;
  syncCompany(company: CompanySyncSource): void;
}
