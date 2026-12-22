import {
  CustomerResponse,
  GeneralCustomerResponse,
  ProfessionResponse,
} from '../schemas/dto/response/customer.response';
import { CustomerModel } from '../schemas/models/customer.model';

export interface InterfaceCustomerRepository {
  createCustomer(customer: CustomerModel): Promise<CustomerResponse>;
  updateCustomer(
    customerId: string,
    customer: CustomerModel,
  ): Promise<CustomerResponse>;
  getCustomerById(customerId: string): Promise<CustomerResponse | null>;
  deleteCustomer(customerId: string): Promise<boolean>;
  getAllCustomers(limit: number, offset: number): Promise<CustomerResponse[]>;
  verifyCustomerExists(customerId: string): Promise<boolean>;

  getGeneralCustomers(
    limit: number,
    offset: number,
  ): Promise<GeneralCustomerResponse[]>;
  getProfessions(
    search: string | null,
    limit: number,
    offset: number,
  ): Promise<ProfessionResponse[]>;
}
