import { Inject, Injectable, Logger } from '@nestjs/common';
import { DatabaseAbstract } from '../../../connections/database/abstract/abstract.database';
import { LegacyOutboxRelayService } from '../../application/services/legacy-outbox-relay.service';
import {
  ILegacyOutboxRepository,
  LEGACY_OUTBOX_REPOSITORY,
} from '../../domain/contracts/legacy-outbox.repository.interface';
import type {
  CompanySyncSource,
  CustomerSyncSource,
  ILegacyCitizenSyncPort,
  LegacyCitizenSyncPayload,
} from '../../domain/ports/legacy-citizen-sync.port';
import {
  CompanyLocationLabels,
  CustomerCatalogLabels,
  LegacyCitizenSyncMapper,
} from '../mappers/legacy-citizen-sync.mapper';

const CITIZEN_SYNC_UPSERT_PATTERN = 'epaa-legacy.citizens.sync-upsert';

interface CatalogLookupRow {
  readonly sexo?: string | null;
  readonly estado_civil?: string | null;
  readonly profesion?: string | null;
  readonly ciudad?: string | null;
  readonly canton?: string | null;
}

/**
 * KafkaLegacyCitizenSyncAdapter — Outbox-Backed Adapter (SRP + DIP + OCP)
 *
 * Persiste el evento en `public.legacy_sync_outbox` (PostgreSQL) y notifica al
 * `LegacyOutboxRelayService` para entrega inmediata con confirmación ACK.
 * Garantiza cero pérdida ante caídas de Kafka, `epaa-database-legacy` o SQL Server
 * sin afectar ni revertir nunca el flujo de `clients`.
 */
@Injectable()
export class KafkaLegacyCitizenSyncAdapter implements ILegacyCitizenSyncPort {
  private readonly logger = new Logger(KafkaLegacyCitizenSyncAdapter.name);

  constructor(
    private readonly databaseService: DatabaseAbstract,
    @Inject(LEGACY_OUTBOX_REPOSITORY)
    private readonly outboxRepository: ILegacyOutboxRepository,
    private readonly outboxRelay: LegacyOutboxRelayService,
  ) {}

  public syncCustomer(customer: CustomerSyncSource): void {
    if (!this.isSyncEnabled()) return;
    void this.enqueueCustomerSync(customer);
  }

  public syncCompany(company: CompanySyncSource): void {
    if (!this.isSyncEnabled()) return;
    void this.enqueueCompanySync(company);
  }

  private isSyncEnabled(): boolean {
    return process.env.LEGACY_SYNC_ENABLED !== 'false';
  }

  private async enqueueCustomerSync(
    customer: CustomerSyncSource,
  ): Promise<void> {
    try {
      const labels = await this.resolveCustomerCatalogLabels(customer);
      const payload = LegacyCitizenSyncMapper.fromCustomer(customer, labels);
      await this.persistAndTriggerRelay(payload);
    } catch (error: unknown) {
      this.logger.error(
        `❌ [LEGACY-SYNC] Failed to enqueue customer ${customer.customerId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private async enqueueCompanySync(company: CompanySyncSource): Promise<void> {
    try {
      const labels = await this.resolveParishLocationLabels(
        company.companyParishId,
      );
      const payload = LegacyCitizenSyncMapper.fromCompany(company, labels);
      await this.persistAndTriggerRelay(payload);
    } catch (error: unknown) {
      this.logger.error(
        `❌ [LEGACY-SYNC] Failed to enqueue company ${company.companyRuc}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private async persistAndTriggerRelay(
    payload: LegacyCitizenSyncPayload,
  ): Promise<void> {
    this.logger.log(
      `📝 [LEGACY-SYNC:ENQUEUE][clients] Enqueuing CITIZEN key=${payload.cedula} pattern=${CITIZEN_SYNC_UPSERT_PATTERN} payload=${JSON.stringify(payload)}`,
    );
    await this.outboxRepository.enqueue({
      sourceService: 'clients',
      entityType: 'CITIZEN',
      entityKey: payload.cedula,
      kafkaPattern: CITIZEN_SYNC_UPSERT_PATTERN,
      payload: { ...payload },
    });
    this.outboxRelay.triggerFlush();
  }

  private async resolveCustomerCatalogLabels(
    customer: CustomerSyncSource,
  ): Promise<CustomerCatalogLabels> {
    try {
      const rows = await this.databaseService.query<CatalogLookupRow>(
        `SELECT
          (SELECT UPPER(nombre) FROM public.sexo WHERE sexo_id = $1 LIMIT 1) AS sexo,
          (SELECT UPPER(nombre) FROM public.estado_civil WHERE estado_civil_id = $2 LIMIT 1) AS estado_civil,
          (SELECT UPPER(nombre) FROM public.profesion WHERE profesion_id = $3 LIMIT 1) AS profesion,
          (SELECT UPPER(p.nombre) FROM public.parroquia p WHERE p.parroquia_id = $4 LIMIT 1) AS ciudad,
          (SELECT UPPER(c.nombre) FROM public.parroquia p INNER JOIN public.canton c ON c.canton_id = p.canton_id WHERE p.parroquia_id = $4 LIMIT 1) AS canton`,
        [
          customer.sexId ?? null,
          customer.civilStatus ?? null,
          customer.professionId ?? null,
          customer.parishId ?? null,
        ],
      );
      const row = rows[0];
      return {
        sexo: row?.sexo ?? null,
        estadoCivil: row?.estado_civil ?? null,
        profesion: row?.profesion ?? null,
        ciudadDomicilio: row?.ciudad ?? null,
        canton: row?.canton ?? null,
      };
    } catch (error: unknown) {
      this.logger.warn(
        `⚠️ [LEGACY-SYNC] Could not resolve catalog labels for customer ${customer.customerId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return {};
    }
  }

  private async resolveParishLocationLabels(
    parishId?: string | null,
  ): Promise<CompanyLocationLabels> {
    if (!parishId?.trim()) return {};
    try {
      const rows = await this.databaseService.query<CatalogLookupRow>(
        `SELECT
          UPPER(p.nombre) AS ciudad,
          UPPER(c.nombre) AS canton
         FROM public.parroquia p
         LEFT JOIN public.canton c ON c.canton_id = p.canton_id
         WHERE p.parroquia_id = $1
         LIMIT 1`,
        [parishId.trim()],
      );
      const row = rows[0];
      return {
        ciudadDomicilio: row?.ciudad ?? null,
        canton: row?.canton ?? null,
      };
    } catch (error: unknown) {
      this.logger.warn(
        `⚠️ [LEGACY-SYNC] Could not resolve parish location ${parishId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return {};
    }
  }
}
