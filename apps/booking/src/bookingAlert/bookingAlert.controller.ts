import {
  Controller,
  Get,
  Put,
  Query,
  Param,
  Body,
  UseGuards,
} from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { ApiTags, ApiOperation, ApiParam, ApiQuery } from '@nestjs/swagger';
import {
  AdminAuthGuard,
  CurrentUser,
  PasscodeAuthGuard,
  UserDocument,
  sendResponse,
} from '@app/common';
import { BookingAlertService } from './bookingAlert.service';
import { GetAlertsDto } from './dto/getAlerts.dto';
import { ResolveAlertDto, AcknowledgeAlertDto } from './dto/updateAlert.dto';

@ApiTags('Booking Alerts')
@Controller('booking-alerts')
export class BookingAlertController {
  constructor(private readonly bookingAlertService: BookingAlertService) {}

  // ─────────────────── REST (HTTP) Endpoints ───────────────────

  /**
   * GET /booking-alerts
   * Paginated list with filters — Admin Dashboard
   */
  @Get()
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  @ApiOperation({ summary: 'List booking alerts (paginated, filterable)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'severity', required: false, type: String })
  @ApiQuery({ name: 'alertType', required: false, type: String })
  @ApiQuery({ name: 'from', required: false, type: String })
  @ApiQuery({ name: 'to', required: false, type: String })
  async getAlerts(@Query() query: GetAlertsDto) {
    const data = await this.bookingAlertService.getAlertsDashboard({
      page: query.page ? +query.page : 1,
      limit: query.limit ? +query.limit : 20,
      status: query.status,
      severity: query.severity,
      alertType: query.alertType,
      from: query.from,
      to: query.to,
    });
    return sendResponse('Booking alerts fetched', data);
  }

  /**
   * GET /booking-alerts/summary
   * Aggregated counts by type, severity, status
   */
  @Get('summary')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  @ApiOperation({ summary: 'Get alert summary (counts by type/severity/status)' })
  async getSummary() {
    const data = await this.bookingAlertService.getAlertSummary();
    return sendResponse('Alert summary fetched', data);
  }

  /**
   * GET /booking-alerts/:alertId
   * Single alert detail
   */
  @Get(':alertId')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  @ApiOperation({ summary: 'Get single alert by ID' })
  @ApiParam({ name: 'alertId', type: String })
  async getAlert(@Param('alertId') alertId: string) {
    const data = await this.bookingAlertService.getAlertById(alertId);
    return sendResponse('Alert fetched', data);
  }

  /**
   * PUT /booking-alerts/:alertId/acknowledge
   * Mark alert as acknowledged
   */
  @Put(':alertId/acknowledge')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  @ApiOperation({ summary: 'Acknowledge a booking alert' })
  @ApiParam({ name: 'alertId', type: String })
  async acknowledge(
    @Param('alertId') alertId: string,
    @CurrentUser() user: UserDocument,
  ) {
    const data = await this.bookingAlertService.acknowledgeAlert({
      alertId,
      acknowledgedBy: user._id.toString(),
    });
    return sendResponse('Alert acknowledged', data);
  }

  /**
   * PUT /booking-alerts/:alertId/resolve
   * Resolve an alert with optional note
   */
  @Put(':alertId/resolve')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  @ApiOperation({ summary: 'Resolve a booking alert' })
  @ApiParam({ name: 'alertId', type: String })
  async resolve(
    @Param('alertId') alertId: string,
    @Body() body: { note?: string },
    @CurrentUser() user: UserDocument,
  ) {
    const data = await this.bookingAlertService.resolveAlert({
      alertId,
      resolvedBy: user._id.toString(),
      note: body.note,
    });
    return sendResponse('Alert resolved', data);
  }

  // ─────────────────── TCP (Microservice) Handlers ───────────────────

  @MessagePattern('getStuckBookings')
  async getStuckBookings(
    @Payload() data: { type: string; timeoutMinutes: number; maxAgeHours: number },
  ) {
    return this.bookingAlertService.getStuckBookings(data);
  }

  @MessagePattern('verifyRazorpayOrderStatus')
  async verifyRazorpayOrderStatus(@Payload() data: { orderId: string }) {
    return this.bookingAlertService.verifyRazorpayOrderStatus(data.orderId);
  }

  @MessagePattern('upsertBookingAlert')
  async upsertBookingAlert(@Payload() data: any) {
    return this.bookingAlertService.upsertBookingAlert(data);
  }

  @MessagePattern('getExistingAlert')
  async getExistingAlert(
    @Payload() data: { bookingId: string; alertType: string },
  ) {
    return this.bookingAlertService.getExistingAlert(
      data.bookingId,
      data.alertType,
    );
  }

  @MessagePattern('getAlertsDashboard')
  async getAlertsDashboard(
    @Payload()
    data: {
      page: number;
      limit: number;
      status?: string;
      severity?: string;
      alertType?: string;
      from?: string;
      to?: string;
    },
  ) {
    return this.bookingAlertService.getAlertsDashboard(data);
  }

  @MessagePattern('getAlertSummary')
  async getAlertSummaryTCP() {
    return this.bookingAlertService.getAlertSummary();
  }

  @MessagePattern('getAlertById')
  async getAlertByIdTCP(@Payload() data: { alertId: string }) {
    return this.bookingAlertService.getAlertById(data.alertId);
  }

  @MessagePattern('resolveAlert')
  async resolveAlertTCP(
    @Payload() data: { alertId: string; resolvedBy: string; note?: string },
  ) {
    return this.bookingAlertService.resolveAlert(data);
  }

  @MessagePattern('acknowledgeAlert')
  async acknowledgeAlertTCP(
    @Payload() data: { alertId: string; acknowledgedBy: string },
  ) {
    return this.bookingAlertService.acknowledgeAlert(data);
  }
}
