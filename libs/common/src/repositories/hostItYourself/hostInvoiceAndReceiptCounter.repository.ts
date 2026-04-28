import { Injectable } from '@nestjs/common';
import { HostInvoiceAndReceiptCounterModel } from '@app/common';

@Injectable()
export class HostInvoiceAndReceiptCounterRepository {
  constructor(private readonly hostInvoiceAndReceiptCounter: HostInvoiceAndReceiptCounterModel) {}

  async generateInvoiceNumber() {
    return await this.hostInvoiceAndReceiptCounter.generateInvoiceNumber();
  }

  async generateReceiptNumber() {
    return await this.hostInvoiceAndReceiptCounter.generateReceiptNumber();
  }
}
