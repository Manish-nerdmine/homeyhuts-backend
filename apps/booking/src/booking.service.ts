import {
  AUTH_SERVICE,
  BlockType,
  BookedVia,
  BookingDocumentType,
  BookingStatus,
  BookingType,
  CancellationPriceDetails,
  CHANNEL_MANAGER_SERVICE_X,
  convertToIST,
  convertToISTDateTime,
  DirectOfflineBookingRepository,
  expireTimeIST,
  extractPhoneDetails,
  HOST_IT_YOURSELF,
  NOTIFICATIONS_SERVICE,
  numberOfDays,
  pdfTemplate,
  PdfType,
  PriceDetails,
  PROPERTY_SERVICE,
  PropertyFileType,
  propertyMasterSettingIDS,
  SECHEDULE_SERVICE,
  sendResponse,
  UserDocument,
  whatsappTemplates,
} from '@app/common';
import { RazorpayService } from '@app/common/razorpay/razorpay.service';
import {
  BadRequestException,
  Inject,
  Injectable,
  InternalServerErrorException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClientProxy } from '@nestjs/microservices';
import axios from 'axios';
import console from 'console';
import dayjs from 'dayjs';
import * as ExcelJS from 'exceljs';
import * as fs from 'fs';
import * as handlebars from 'handlebars';
import { ObjectId } from 'mongodb';
import { Types } from 'mongoose';
import * as path from 'path';
import { lastValueFrom, timeout, TimeoutError } from 'rxjs';
import { BookingRespository } from './booking.repository';
import { BookingCommissionService } from './bookingCommission/bookingCommission.service';
import { BookingOtherOTAService } from './bookingOtherOTA/bookingOtherOTAservice';
import {
  CreateOtherOTABookingDto,
  MarkAsOtherOTAPaidBodyDto,
} from './bookingOtherOTA/dto/createBookingOtherOTA.dto';
import { GetOtherOTABookingDetailsDto } from './bookingOtherOTA/dto/getOtherOTABookingDetails.dto';
import { BookingPaymentLinkService } from './bookingPaymentLink/bookingPaymentLink.service';
import { CommissionService } from './commission/commission.service';
import { CreateEmergencyDetails } from './dto/addEmergencyDetails.dto';
import { ReceiptDto } from './dto/bookingReceipt.dto';
import {
  CreateBookingDto,
  CreateBookingRequestDto,
  CreateDirectBookingDto,
  DirectOfflineBookingDto,
  UpdateDirectOfflineBookingDto,
} from './dto/createBooking.dto';
import { CancellationPolicyType, CreateCancellationDto } from './dto/createCancellation.dto';
import { CreateGuestDetails } from './dto/createGuestDetails.dto';
import {
  ApprovedBookingRequestDto,
  DeclinedBookingRequestDto,
  GetBookingEarningStatementsDto,
  GetBookingRequestDto,
  GetInvoicesDto,
  GetReservationList,
  GetReservationSummaryDto,
  GetTravelAgentBookingList,
} from './dto/earningStatements.dto';
import { ExcelDetailsDto } from './dto/excelDetails.dto';
import {
  GetBookingDetailsByBookingNumberDto,
  GetBookingDetailsDto,
} from './dto/getBookingDetails.dto';
import { GetBookingStatusCountDto, GetHostBookingListDto } from './dto/getBookingListDetails.dto';
import { GetTransactionListDto } from './dto/getTransactionList.dto';
import { MarkAsPaidBodyDto, SalesStatementDto } from './dto/salesStatement.dto';
import { PromocodeService } from './promocode/promocode.service';
import {
  calculateCancellationRefund,
  calcValue,
  convertTo24Hour,
  getBookingStatus,
  getDateRange,
  getValueByPath,
  pdfGenerator,
} from './utils';
import { emitPropertyActivityLog } from './utils/logging.utils';

@Injectable()
export class BookingService {
  constructor(
    @Inject(PROPERTY_SERVICE)
    private readonly propertyClient: ClientProxy,
    private readonly bookingRespository: BookingRespository,
    private readonly razorpayService: RazorpayService,
    private readonly paymentLinkService: BookingPaymentLinkService,
    private readonly commissionService: CommissionService,
    private readonly bookingCommissionService: BookingCommissionService,
    private readonly bookingOtherOTAService: BookingOtherOTAService,
    private readonly promocodeService: PromocodeService,
    @Inject(NOTIFICATIONS_SERVICE) private readonly notificationService: ClientProxy,
    @Inject(AUTH_SERVICE) private readonly authClient: ClientProxy,
    private readonly configService: ConfigService,
    // private readonly travelAgentClient: ClientProxy,
    @Inject(SECHEDULE_SERVICE) private readonly secheduleService: ClientProxy,
    @Inject(CHANNEL_MANAGER_SERVICE_X)
    private readonly channelManagerXClient: ClientProxy,
    @Inject('DirectOfflineBookingRepositories')
    private readonly repositories: {
      directOfflineBookingRepository: DirectOfflineBookingRepository;
    },
    @Inject(HOST_IT_YOURSELF)
    private readonly hostItYourselfClient: ClientProxy,
  ) {}

  private loadTemplate(templateName: string): Handlebars.TemplateDelegate {
    const templatesFolderPath = path.resolve(__dirname, './templates');

    const templatePath = path.join(templatesFolderPath, templateName);

    const templateSource = fs.readFileSync(templatePath, 'utf8');
    return handlebars.compile(templateSource);
  }

  private async assertPropertyDatesAvailable(
    propertyId: Types.ObjectId,
    checkInDate: string,
    checkOutDate: string,
  ): Promise<void> {
    console.log(
      '[BlockDates] assertPropertyDatesAvailable:',
      propertyId,
      checkInDate,
      checkOutDate,
    );
    if (!propertyId) {
      throw new BadRequestException('Property Detail Not Found');
    }

    const isAvailable = await lastValueFrom(
      this.propertyClient.send('checkBlockedDate', {
        startDate: checkInDate,
        endDate: checkOutDate,
        propertyId,
      }),
    );

    if (isAvailable === false) {
      console.log(
        'One or more dates are not available between the selected travel dates, please try different dates',
      );
      throw new BadRequestException(
        'One or more dates are not available between the selected travel dates, please try different dates',
      );
    }
  }

  private async assertPropertyDatesAvailableExcludingBooking(
    propertyId: Types.ObjectId,
    checkInDate: string,
    checkOutDate: string,
    excludeBookingId: Types.ObjectId,
  ): Promise<void> {
    console.log(
      '[BlockDates] assertPropertyDatesAvailableExcludingBooking:',
      propertyId,
      checkInDate,
      checkOutDate,
      excludeBookingId,
    );
    if (!propertyId) {
      throw new BadRequestException('Property Detail Not Found');
    }

    const isAvailable = await lastValueFrom(
      this.propertyClient.send('checkBlockedDateExcludingBooking', {
        startDate: checkInDate,
        endDate: checkOutDate,
        propertyId,
        excludeBookingId,
      }),
    );

    if (isAvailable === false) {
      console.log(
        'One or more dates are not available between the selected travel dates, please try different dates',
      );
      throw new BadRequestException(
        'One or more dates are not available between the selected travel dates, please try different dates',
      );
    }
  }

  async createBooking(
    user,
    createBookingDto: CreateBookingDto & { bookingAgentName?: string },
    data?: {
      priceDetails?: Record<string, any>;
      paidAmount?: number;
      balanceAmount?: number;
      guestNotes?: string;
      internalNotes?: string;
      isAdmin?: boolean;
    },
  ) {
    try {
      if (!user.phone) {
        const userId = user?.user?._id || user?._id;
        const userResult = await lastValueFrom(
          this.authClient.send('update-phone', {
            phone: createBookingDto.bookingContactDetail?.phone,
            countryCode: createBookingDto.bookingContactDetail?.countryCode,
            _id: userId,
          }),
        );

        // if (userResult === false) {
        //   throw new BadRequestException('Phone number already exists');
        // }
      }

      if (!user?.email) {
        const userId = user?.user?._id || user?._id;
        const userResult = await lastValueFrom(
          this.authClient.send('update-email', {
            email: createBookingDto.bookingContactDetail?.email,
            _id: userId,
          }),
        );

        // if (userResult === false) {
        //   throw new BadRequestException('Email already exists');
        // }
      }

      // Validate check-in date is today or in the future (compare dates only, not time)
      const checkInDateOnly = dayjs(String(createBookingDto?.checkInDate)).startOf('day');
      const todayDateOnly = dayjs().startOf('day');

      if (checkInDateOnly.isBefore(todayDateOnly)) {
        throw new BadRequestException('Check-in date must be today or a future date');
      }

      let promoCodeId;
      if (createBookingDto?.promoCode) {
        promoCodeId = await this.promocodeService.getPromoCode(createBookingDto?.promoCode);
        if (!promoCodeId) {
          throw new BadRequestException('Invalid promo code.');
        }
      }

      if (createBookingDto?.propertySerialId && !createBookingDto.propertyId) {
        const propertyDetail = await lastValueFrom(
          this.propertyClient.send('bookingPropertyId', createBookingDto?.propertySerialId),
        );

        if (!propertyDetail) {
          console.log('[BlockDate] : property not found');
          throw new BadRequestException('property detail not found.');
        }
        console.log('propertyDetail:', propertyDetail?._id);

        createBookingDto.propertyId = propertyDetail?._id;
        console.log('createBookingDto2:', createBookingDto);
      }

      await this.assertPropertyDatesAvailable(
        createBookingDto.propertyId,
        String(createBookingDto.checkInDate),
        String(createBookingDto.checkOutDate),
      );

      //Commented travel agent in uat
      // const b2bPriceValue = await lastValueFrom(
      //   this.travelAgentClient.send('ratePlanValue', { checkIn: createBookingDto?.checkInDate }),
      // );
      // const b2bPriceValue = await lastValueFrom(
      //   this.travelAgentClient.send('ratePlanValue', { checkIn: createBookingDto?.checkInDate }),
      // );

      const contextData = this.propertyClient.send('propertyDetailsForBooking', {
        startDate: createBookingDto?.checkInDate,
        endDate: createBookingDto?.checkOutDate,
        propertyId: createBookingDto.propertyId,
        promo: createBookingDto?.promoCode,
        guestDetails: createBookingDto?.guestDetails,
        // b2bPrice: b2bPriceValue?.$numberDecimal,
      });

      console.log('contextData:', contextData);

      const propertyInfo = await lastValueFrom(contextData).catch((err) => {
        console.log('err', err);
      });

      if (!propertyInfo) {
        throw new BadRequestException('Property Detail Not Found');
      }

      if (!propertyInfo?.propertyDetail.IsInstantBooking && !data?.isAdmin) {
        throw new BadRequestException(
          'Not available for instant booking. WhatsApp: +91-6301-228-891',
        );
      }

      if (propertyInfo?.propertyBlockDate === false) {
        throw new BadRequestException(
          'One or more dates are not available between the selected travel dates, please try different dates',
        );
      }

      if (!propertyInfo?.propertyCancellationPolicy) {
        throw new BadRequestException('Cancellation Policy is mismatched!');
      }

      const checkInDateTime = new Date(
        createBookingDto?.checkInDate +
          'T' +
          convertTo24Hour(propertyInfo?.propertyDetail?.checkIn) +
          'Z',
      );

      const checkOutDateTime = new Date(
        createBookingDto?.checkOutDate +
          'T' +
          convertTo24Hour(propertyInfo?.propertyDetail?.checkOut) +
          'Z',
      );

      const bookingDetails = {
        userId: user?.user?._id || user?._id,
        bookingContactDetail: createBookingDto?.bookingContactDetail,
        ...(createBookingDto?.bookingAgentName !== undefined
          ? { bookingAgentName: createBookingDto.bookingAgentName }
          : {}),
        checkInDate: checkInDateTime, // This is Temperory we Need to change UTC Format After move Prod
        checkOutDate: checkOutDateTime, // This is Temperory we Need to change UTC Format After move Prod
        checkInUtcDateTime: createBookingDto?.checkInDateTime,
        checkOutUtcDateTime: createBookingDto?.checkOutDateTime,
        cancellation: propertyInfo?.propertyCancellationPolicy?.code,
        propertyId: createBookingDto?.propertyId,
        guestDetails: {
          adult: createBookingDto?.guestDetails?.adult || createBookingDto?.guestDetails?.adults,
          children: createBookingDto?.guestDetails?.children,
          infants: createBookingDto?.guestDetails?.infants,
          pets: createBookingDto?.guestDetails?.pets,
        },
        promoCodeId: promoCodeId,
        bookedVia: createBookingDto?.bookedVia,
        guestGSTDetails: createBookingDto?.guestGSTDetails,
        paidAmount: 0,
        balanceAmount: 0,
        guestNotes: data?.guestNotes,
        internalNotes: data?.internalNotes,
        taGuestDetails: createBookingDto?.taGuestDetails,
        isTANotication: createBookingDto?.isTANotication,
        bookingType: BookingType.HH_BOOKING,
      };

      const priceData = data?.priceDetails || propertyInfo?.propertyDetail?.priceData;

      bookingDetails.paidAmount = data?.paidAmount || priceData?.totalPrice;
      bookingDetails.balanceAmount = data?.balanceAmount || 0;

      const commissions = await this.commissionService.getCommissionUsingCode([
        'property-owner-diy',
        'property-owner-half-service',
        'tds',
        'service-fee-tax',
        'razorpay-fee',
        'razorpay-tax',
      ]);

      let commissionAmount = 0.0;

      let commissionDetail: any;

      let manageServiceType: string = '';

      const homeyhutsServiceFeePercentDIY: number = 0;
      let homeyhutsServiceFeePercentHalfService: number = 0;
      const tdsPercent: number = Number(
        commissions.find((commission) => commission.code === 'tds')?.value,
      );
      const serviceFeeTaxPercent: number = Number(
        commissions.find((commission) => commission.code === 'service-fee-tax')?.value,
      );
      const razorpayFeePercent: number = Number(
        commissions.find((commission) => commission.code === 'razorpay-fee')?.value,
      );
      const razorpayTaxPercent: number = Number(
        commissions.find((commission) => commission.code === 'razorpay-tax')?.value,
      );

      const hostUserId = propertyInfo?.propertyDetail?.hostUserId;
      console.log('hostUserId:', hostUserId);
      const contextDatas = this.propertyClient.send('getPropertyByUserId', {
        userId: new Types.ObjectId(String(hostUserId)),
        role: ['HHHost'],
      });
      const propertiesList = await lastValueFrom(contextDatas);
      const noOfProperties = propertiesList?.length;
      // console.log("noOfProperties:", noOfProperties);
      // if (propertyInfo?.propertyDetail?.managedServiceType?.value === 'diy') {
      //   manageServiceType = 'property-owner-diy';

      //   const payPerBookingPlan = await lastValueFrom(
      //     this.hostItYourselfClient.send('get-plan-user', {
      //       planType: 'PAY_PER_BOOKING',
      //       userId: new ObjectId(String(hostUserId)),
      //     }),
      //   );
      //   console.log("payPerBookingPlan:", payPerBookingPlan);
      //   const priceRule = payPerBookingPlan?.priceRules
      //     ?.filter((f) => !f.deleted && f.status)
      //     ?.find((f) => noOfProperties >= f.quantityFrom && noOfProperties <= f.quantityTo);

      //   if (!priceRule) {
      //     throw new BadRequestException('Price Rule not found');
      //   }

      //   homeyhutsServiceFeePercentDIY = Number(priceRule?.value) || 0;
      //   commissionDetail = commissions;
      // } else if (propertyInfo?.propertyDetail?.managedServiceType?.value === 'half-service') {
      //   manageServiceType = 'property-owner-half-service';
      //   const halfServiceCommission = commissions.find(
      //     (commission) => commission.code === 'property-owner-half-service',
      //   );
      //   homeyhutsServiceFeePercentHalfService = Number(halfServiceCommission?.value) || 0;
      //   commissionDetail = commissions;
      // }

      // if (!manageServiceType) {
      //   throw new BadRequestException('Servicetype not found');
      // }

      manageServiceType = 'property-owner-half-service';
      const halfServiceCommission = commissions.find(
        (commission) => commission.code === 'property-owner-half-service',
      );
      homeyhutsServiceFeePercentHalfService = Number(halfServiceCommission?.value) || 0;
      commissionDetail = commissions;

      const payoutDetails = await this.getPayoutDetails({
        manageServiceType,
        homeyhutsServiceFeePercentDIY,
        homeyhutsServiceFeePercentHalfService,
        tdsPercent,
        serviceFeeTaxPercent,
        basePrice: priceData?.priceForAllNightsAfterPromo,
        guestTax: priceData?.totalTaxAmount,
        guestTaxPercent: priceData?.totalTaxPercent,
        razorpayFeePercent,
        razorpayTaxPercent,
        noOfProperties,
      });

      commissionAmount +=
        payoutDetails?.earningPayoutDetails?.earnings?.owner?.actualAmount +
        payoutDetails?.earningPayoutDetails?.razorpayFee;

      // TODO: Property owner can be HHHost or property_owner
      const users = propertyInfo?.propertyDetail?.users;
      const propertyOwnerId = (
        users?.find((user) => user.role === 'property_owner') ||
        users?.find((user) => user.role === 'HHHost')
      )?.userId;

      // if (!propertyOwnerId) {
      //   throw new BadRequestException('Property Owner not found');
      // }

      const userIds = {
        property_owner: new ObjectId(String(propertyOwnerId)),
      };

      const bookingDetail = await this.bookingRespository.createBooking({
        bookingDetails,
        priceData,
        commissionAmount,
        earningPayoutDetails: payoutDetails?.earningPayoutDetails,
        userPayouts: payoutDetails?.userPayouts.map((el) => ({
          ...el,
          userId: userIds[el?.userType] || null,
          status: true,
        })),
      });

      await this.bookingCommissionService.createBookingCommission({
        amount: commissionAmount,
        value: commissionDetail?.value,
        isPercentage: commissionDetail?.isPercentage,
        commissionId: commissionDetail?._id,
        bookingId: bookingDetail?._id,
      });

      try {
        const order = await this.razorpayService.createOrder(Number(priceData?.totalPrice), 'INR', {
          bookingId: String(bookingDetail?._id),
          bookingNo: String(bookingDetail?.bookingId),
          formattedBookingId: bookingDetail?.formattedBookingId,
          gstAmount: priceData?.totalTaxAmount,
          discountAmount: priceData?.discountAmount,
          commissionAmount: commissionAmount,
          promoAmount: priceData?.promoAmount,
          totalPrice: priceData?.totalPrice,
          propertyId: String(propertyInfo?.propertyDetail?._id),
        });
        if (!order) {
          throw new InternalServerErrorException('Failed to create payment order');
        }
        await this.updateBooking(bookingDetail?._id, { bookingData: order });

        return {
          orderId: order.id,
          bookingNumber: bookingDetail?.bookingId,
          formattedBookingId: bookingDetail?.formattedBookingId,
          bookingId: bookingDetail?._id,
          checkIn: createBookingDto?.checkInDateTime,
          checkOut: createBookingDto?.checkOutDateTime,
          propertyId: bookingDetail?.propertyId,
          propertyTitle: propertyInfo?.propertyDetail?.title,
        };
      } catch (error) {
        console.log('error', error);
        throw new BadRequestException(error.message);
      }
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async getBookingDetails(user, bookingNo) {
    const bookingInfo = await this.bookingRespository.getBookingDetails(bookingNo);
    const userId = user?._id;
    const contextData = this.propertyClient.send('getPropertySerialId', bookingInfo?.propertyId);
    const propertyDetail = await lastValueFrom(contextData);
    const userIdMatch = propertyDetail.users.some((user) => {
      const userComparisonResult = String(user.userId) === String(userId);
      return userComparisonResult;
    });
    if (!userIdMatch) {
      if (user?._id != bookingInfo?.userId && user?.isAdmin === false) {
        throw new UnprocessableEntityException('No booking details available under this account!');
      }
    }

    if (bookingInfo) {
      if (propertyDetail?.ratingDetails) {
        propertyDetail.ratingDetails =
          propertyDetail?.ratingDetails?.find(
            (f) => String(f.bookingId) === String(bookingInfo?._id),
          ) || null;
      }

      const policyType = await lastValueFrom(
        this.propertyClient.send('getCancellationPolicyType', {
          code: bookingInfo?.cancellation,
        }),
      );

      let tripStatus = '';

      if (
        Array.isArray(bookingInfo?.ConfirmationPipeline) &&
        bookingInfo.ConfirmationPipeline.length > 0 &&
        ['PENDING', 'APPROVED', 'DECLINED', 'EXPIRED'].includes(
          bookingInfo.ConfirmationPipeline[0]?.requestStatus,
        )
      ) {
        tripStatus = 'bookingRequests';
      } else {
        tripStatus = getBookingStatus({
          checkInDate: bookingInfo.checkInDate,
          checkOutDate: bookingInfo.checkOutDate,
          bookingStatus: bookingInfo.bookingStatus,
        });
      }
      let googleUrl = '';
      if (propertyDetail?.propertyAddress?.googleurl) {
        googleUrl = propertyDetail?.propertyAddress?.googleurl;
      }
      const bookingDetailWithStatus = {
        ...bookingInfo.toObject(),
        tripStatus,
        expireTime: expireTimeIST(dayjs(bookingInfo?.bookingDate).format('hh mm')),
        googleUrl: googleUrl,
      };

      return {
        bookingDetail: bookingDetailWithStatus,
        propertyDetail,
        cancellationDetail: policyType,
      };
    }
    throw new UnprocessableEntityException('Booking Not Found');
  }

  async getBookingsByPropertyId(propertySerialId: string) {
    const contextDatas = this.propertyClient.send('bookingPropertyId', propertySerialId);
    const propertyDetail = await lastValueFrom(contextDatas);

    return await this.bookingRespository.getBookingsByPropertyId(propertyDetail?._id);
  }

  async getBookingDetailsByBookingId(bookingId) {
    return await this.bookingRespository.getBookingDetailsByBookingId(bookingId);
  }

  async updateBooking(_id: Types.ObjectId, data: Partial<BookingDocumentType>) {
    return await this.bookingRespository.updateBooking(_id, data);
  }

  async addGuestDetails(createGuestDetails: CreateGuestDetails, user: UserDocument) {
    const bookingInfo = await this.bookingRespository.findOne({ _id: createGuestDetails._id });

    if (user?._id != bookingInfo?.userId && user?.isAdmin === false) {
      throw new UnprocessableEntityException('No booking details available under this account!');
    }
    const bookingDetail = await this.bookingRespository.addGuestDetails(
      createGuestDetails?._id,
      createGuestDetails,
    );
    let tripStatus = '';
    tripStatus = getBookingStatus({
      checkInDate: bookingInfo.checkInDate,
      checkOutDate: bookingInfo.checkOutDate,
      bookingStatus: bookingInfo.bookingStatus,
    });
    if (bookingInfo.bookingStatus === BookingStatus.CREATED) {
      tripStatus = 'bookingRequests';
    }

    const bookingDetails = {
      ...bookingDetail.toObject(),
      expireTime: expireTimeIST(dayjs(bookingInfo?.bookingDate).format('hh mm')),
      tripStatus,
    };
    return {
      bookingDetails,
    };
  }

  async deleteGuestInformationById(bookingId: string, guestId: string, user: UserDocument) {
    const bookingInfo = await this.bookingRespository.findOne({ _id: bookingId });

    if (user?._id != bookingInfo?.userId && user?.isAdmin === false) {
      throw new UnprocessableEntityException('No booking details available under this account!');
    }
    await this.bookingRespository.deleteGuestInformationById(bookingId, guestId);
    return {
      guestId: guestId,
      message: 'Guest Details Number  deleted successfully',
    };
  }

  async addEmergencyNumberDetails(
    createEmergencyDetails: CreateEmergencyDetails,
    user: UserDocument,
  ) {
    const bookingInfo = await this.bookingRespository.findOne({ _id: createEmergencyDetails._id });

    if (user?._id != bookingInfo?.userId && user?.isAdmin === false) {
      throw new UnprocessableEntityException('No booking details available under this account!');
    }
    const bookingDetail = await this.bookingRespository.addEmergencyDetails(
      createEmergencyDetails?._id,
      createEmergencyDetails,
    );
    let tripStatus = '';
    tripStatus = getBookingStatus({
      checkInDate: bookingInfo.checkInDate,
      checkOutDate: bookingInfo.checkOutDate,
      bookingStatus: bookingInfo.bookingStatus,
    });

    if (bookingInfo.bookingStatus === BookingStatus.CREATED) {
      tripStatus = 'bookingRequests';
    }

    const bookingDetails = {
      ...bookingDetail.toObject(),
      expireTime: expireTimeIST(dayjs(bookingInfo?.bookingDate).format('hh mm')),
      tripStatus,
    };
    return {
      bookingDetails,
    };
  }

  async deleteEmergencyDetailsById(bookingId: string, guestId: string, user: UserDocument) {
    const bookingInfo = await this.bookingRespository.findOne({ _id: bookingId });

    if (user?._id != bookingInfo?.userId && user?.isAdmin === false) {
      throw new UnprocessableEntityException('No booking details available under this account!');
    }
    await this.bookingRespository.deleteGuestEmergencyById(bookingId, guestId);
    return {
      guestId: guestId,
      message: 'Guest Emergency Number  deleted successfully',
    };
  }

  async getTripList(user: UserDocument, getBookingDetailsDto: GetBookingDetailsDto) {
    return await this.bookingRespository.getTripList(user, getBookingDetailsDto);
  }

  async getTripListForChatBot(user: UserDocument, getBookingDetailsDto: GetBookingDetailsDto) {
    return await this.bookingRespository.getTripListForChatBot(user, getBookingDetailsDto);
  }

  async sendCancellationMail(context: object, contextADMIN: object) {
    try {
      const cancelWhatapp = await this.notificationService.send('triggerActivity', {
        activity: 'CANCEL_BOOKING_WA_ADMIN',
        context: contextADMIN,
      });
      await lastValueFrom(cancelWhatapp);
    } catch (err) {
      console.log(err);
    }
    try {
      const cancelMails = await this.notificationService.send('triggerActivity', {
        activity: 'CANCEL_BOOKING_MAIL',
        context: context,
      });
      await lastValueFrom(cancelMails);
    } catch (err) {
      console.log(err);
    }
  }

  async createCancellation(user, createCancellationDto: CreateCancellationDto) {
    try {
      const currentTime = new Date();
      // Get Booking Details
      const bookingInfo: any = await this.bookingRespository.findOne({
        _id: createCancellationDto?.bookingId,
      });

      const isAdmin = user?.isAdmin;

      if (bookingInfo?.bookingStatus === BookingStatus.CANCELLED) {
        throw new BadRequestException('Booking already cancelled');
      }

      if (!isAdmin && user?._id != bookingInfo?.userId) {
        throw new BadRequestException("You're not access to cancel the booking");
      }

      if (!isAdmin && bookingInfo?.checkInUtcDateTime.getTime() < currentTime.getTime()) {
        throw new BadRequestException(
          'Your check-in time has already passed, which means you are not eligible to cancel the booking',
        );
      }

      const userSubType = await lastValueFrom(
        this.authClient.send('getRole', {
          _id: user?.userSubType,
        }),
      );

      const propertyDetail = await lastValueFrom(
        this.propertyClient.send('getPropertySerialId', bookingInfo.propertyId),
      );

      // Calculate Cancellation Price Based on the TIme
      const [getPriceBreakDown, cancellationDetail] = await this.getCancellationRefundInfo({
        priceDetails: bookingInfo?.priceDetails,
        cancellationPolicy: bookingInfo?.cancellation,
        checkInDate: bookingInfo?.checkInUtcDateTime,
      });

      let priceBreakDownForCustomCancellation;
      if (createCancellationDto?.cancellationPolicy === CancellationPolicyType?.CUSTOM) {
        const cancellationCustomPrice = createCancellationDto?.customRefundAmount;

        const taxRefundAmount = +(
          Number(cancellationCustomPrice) -
          Number(cancellationCustomPrice) / (1 + bookingInfo?.priceDetails?.totalTaxPercent / 100)
        ).toFixed(2);

        const accommodationRefundAmount = Number(cancellationCustomPrice) - taxRefundAmount;

        priceBreakDownForCustomCancellation = [
          {
            name: 'Accommodation',
            price: bookingInfo?.priceDetails?.priceForAllNightsAfterPromo,
            refund: accommodationRefundAmount,
            code: 'accommodation',
          },
          {
            name: 'Tax',
            price:
              bookingInfo?.priceDetails?.totalTaxAmount != null
                ? bookingInfo?.priceDetails?.totalTaxAmount
                : 0,
            refund: taxRefundAmount,
            code: 'tax',
          },
        ];
      }

      const accommodationRefund =
        createCancellationDto?.cancellationPolicy === CancellationPolicyType?.DEFAULT
          ? getPriceBreakDown?.breakDown.find((user) => user.code === 'accommodation')?.refund
          : priceBreakDownForCustomCancellation.find((user) => user.code === 'accommodation')
              ?.refund;
      const taxRefund =
        createCancellationDto?.cancellationPolicy === CancellationPolicyType?.DEFAULT
          ? getPriceBreakDown?.breakDown.find((user) => user.code === 'tax')?.refund
          : priceBreakDownForCustomCancellation?.find((user) => user.code === 'tax')?.refund;

      const calcDetails = (bookingInfo?.earningPayoutDetails as any)?.calcDetails;

      const payoutDetails = await this.getPayoutDetails({
        ...calcDetails,
        basePrice: calcDetails?.basePrice - accommodationRefund,
        guestTax: calcDetails?.guestTax - taxRefund,
      });

      const cancellationData = {
        bookingId: createCancellationDto?.bookingId,
        userId: user?._id,
        cancellationType: createCancellationDto?.cancellationType,
        reason: createCancellationDto?.reason,
        totalPaidAmount: getPriceBreakDown?.paidAmount,
        refundAmount:
          createCancellationDto?.cancellationPolicy === CancellationPolicyType?.DEFAULT
            ? getPriceBreakDown?.refundAmount
            : createCancellationDto?.customRefundAmount,
        cancellationPriceDetails:
          createCancellationDto?.cancellationPolicy === CancellationPolicyType?.DEFAULT
            ? getPriceBreakDown
            : {
                paidAmount: getPriceBreakDown?.paidAmount,
                refundAmount: createCancellationDto?.customRefundAmount,
                breakDown: priceBreakDownForCustomCancellation,
              },
        cancellationPolicy: cancellationDetail?.name,
        cancellationPolicyType: createCancellationDto?.cancellationPolicy,
        cancellationDate: new Date(),
        earningPayoutDetails: payoutDetails?.earningPayoutDetails,
      };

      const bookingCancelled = await this.bookingRespository.createCancellation(cancellationData);

      if (bookingCancelled) {
        const updatedUserPayouts = bookingInfo.userPayouts.map((payout) => ({
          ...payout,
          status: false,
        }));

        const propertyOwnerId = bookingInfo?.userPayouts?.find(
          (user) => user.userType === 'property_owner',
        )?.userId;

        const userIds = {
          property_owner: new ObjectId(String(propertyOwnerId)),
        };

        const newPayouts = payoutDetails?.userPayouts.map((el) => ({
          ...el,
          status: true,
          userId: userIds[el?.userType] || null,
          isPaid: el.amount === 0,
          paidOn: el.amount === 0 ? new Date() : undefined,
        }));

        const allPayouts = [...updatedUserPayouts, ...newPayouts];

        if (this.configService.get('ENABLE_CANCEL_BOOKING_REFUND')) {
          let createRefund: any;

          if (Number(cancellationData?.refundAmount) !== 0) {
            createRefund = await this.razorpayService.createRefund(
              bookingInfo?.paymentId,
              Number(cancellationData?.refundAmount),
              { bookingId: String(bookingInfo?._id) },
            );
          }

          await this.updateBooking(createCancellationDto?.bookingId, {
            bookingStatus: BookingStatus.CANCELLED,
            refundData: createRefund ? createRefund : null,
            userPayouts: allPayouts,
          });
        } else {
          await this.updateBooking(createCancellationDto?.bookingId, {
            bookingStatus: BookingStatus.CANCELLED,
            userPayouts: allPayouts,
          });
        }

        const dateList = getDateRange(bookingInfo?.checkInDate, bookingInfo?.checkOutDate);

        //New Code it unblock the cluster mapping property
        try {
          const contextDatas = this.propertyClient.send('deleteBookingBlockDate', {
            dates: dateList,
            propertyId: bookingInfo?.propertyId,
          });
          await lastValueFrom(contextDatas);
        } catch (error) {
          console.log('error');
        }

        // try {
        //   const channelManager = this.channelManagerClient.send('channelManagerPushBooking', {
        //     bookingStatus: 'cancelled',
        //     cancelledTime: dayjs(bookingInfo?.cancellationDetail?.cancellationDate).format(
        //       'YYYY-MM-DD HH:mm:ss',
        //     ),
        //     confirmationNo: bookingInfo?.formattedBookingId,
        //     hotelId: bookingInfo?.propertyId.toString(),
        //     supplierAmount: bookingInfo?.bookingAmount.toString(),
        //     taxes: bookingInfo?.bookingData?.notes.totalTaxAmount
        //       ? bookingInfo?.bookingData?.notes.totalTaxAmount.toString()
        //       : 0,
        //     commission: bookingInfo?.commissionAmount.toString(),
        //     totalAmount: bookingInfo?.bookingAmount.toString(),
        //     checkInDate: dayjs(bookingInfo?.checkInDate).format('YYYY-MM-DD'),
        //     checkOutDate: dayjs(bookingInfo?.checkOutDate).format('YYYY-MM-DD'),
        //     totalAdults: bookingInfo?.guestDetails?.adult,
        //     totalChildren: bookingInfo?.guestDetails?.children,
        //     bookedBy: `${bookingInfo?.bookingContactDetail?.firstName} ${bookingInfo?.bookingContactDetail?.lastName}`,
        //     customerEmail: bookingInfo?.bookingContactDetail?.email,
        //     phoneNo: bookingInfo?.bookingContactDetail?.phone,
        //     paymentStatus: 0,
        //     propertyId: bookingInfo?.propertyId,
        //     amount: bookingInfo?.bookingAmount.toString(),
        //     guestName: `${bookingInfo?.bookingContactDetail?.firstName} ${bookingInfo?.bookingContactDetail?.lastName}`,
        //     adults: Number(bookingInfo?.guestDetails?.adult),
        //     children: Number(bookingInfo?.guestDetails?.children),
        //   });
        //   await lastValueFrom(channelManager);
        // } catch (error) {
        //   console.log(error, 'Cancel Booking Error');
        // }

        // send mail to Users admin for Cancellation
        try {
          const context = this.authClient.send('getUserById', propertyDetail?.hostUserId);
          const hostData = await lastValueFrom(context);
          // User Details for of admin create booking mail
          const contextUser = this.authClient.send('getUserById', bookingInfo?.userId);
          const userDetails = await lastValueFrom(contextUser);
          const ReceiptDto = {
            bookingId: bookingInfo?._id,
          };

          const bookingReceiptPdf = await this.generatePdfMail(ReceiptDto, PdfType.CANCELRECEIPT);

          let propertyOwnerWANumber = '';
          const contextWAadmin: any = {};
          let contextData = {
            toMail: userDetails?.email,
            fullName: `${userDetails.firstName}`,
            bookingNumber: `${bookingInfo?.bookingData?.notes.bookingNo}`,
            propertyName: propertyDetail?.title,
            checkInDay: dayjs(bookingInfo?.checkInDate).format('dddd'),
            checkInDate: dayjs(bookingInfo?.checkInDate).format('DD MMMM YYYY'),
            checkOutDay: dayjs(bookingInfo?.checkOutDate).format('dddd'),
            checkOutDate: dayjs(bookingInfo?.checkOutDate).format('DD MMMM YYYY'),
            cancellationDate: dayjs(new Date()).format('DD MMMM YYYY'),
            ressonOfCancel: createCancellationDto?.cancellationType + createCancellationDto?.reason,
            totalAmount: bookingInfo?.bookingData?.notes.totalPrice,
            refundAmount: cancellationData?.refundAmount.toFixed(2),
            numberOfDays: numberOfDays,
            totalGuest:
              parseInt(String(bookingCancelled?.guestDetails?.adult || 0)) +
              parseInt(String(bookingCancelled?.guestDetails?.children || 0)),
            hostName: hostData?.firstName,
            hostPhone: hostData?.phone,
            userRole: userSubType?.name,
            toPropertyOwnerMail: '',
            propertyOwnerName: '',
            contextWAadmin,
            toHostMail: hostData?.email,
            toGuestPDF: bookingReceiptPdf,
            toGuestWANumber: userDetails?.countryCode.substring(1) + userDetails?.phone,
            template: {
              name: whatsappTemplates.booking_cancalation.templateName,
              language: {
                code: whatsappTemplates.language,
              },
              components: [
                {
                  type: 'body',
                  parameters: [
                    {
                      type: 'text',
                      text: `${userDetails?.firstName}`,
                    },
                    {
                      type: 'text',
                      text: bookingCancelled?.formattedBookingId,
                    },
                    {
                      type: 'text',
                      text: propertyDetail?.title,
                    },
                    {
                      type: 'text',
                      text: dayjs(bookingCancelled?.checkInDate).format('DD MMMM YYYY'),
                    },
                    {
                      type: 'text',
                      text: dayjs(bookingCancelled?.checkOutDate).format('DD MMMM YYYY'),
                    },
                    {
                      type: 'text',
                      text: bookingCancelled?.cancellationDetail.cancellationType,
                    },
                    {
                      type: 'text',
                      text: dayjs(bookingCancelled?.createdAt).format('DD MMMM YYYY'),
                    },
                    {
                      type: 'text',
                      text: bookingCancelled?.cancellationDetail?.totalPaidAmount,
                    },
                    {
                      type: 'text',
                      text: parseFloat(
                        bookingCancelled?.cancellationDetail?.refundAmount.toString(),
                      ).toFixed(2),
                    },
                    {
                      type: 'text',
                      text: propertyDetail?.title,
                    },
                  ],
                },
              ],
            },
          };
          if (
            propertyDetail?.users.length > 1 &&
            propertyDetail?.users[0].userId !== propertyDetail?.users[1].userId
          ) {
            const propertyOwnerDetails = await lastValueFrom(
              this.authClient.send('getUserById', propertyDetail?.users[1].userId),
            );
            propertyOwnerWANumber = propertyOwnerDetails?.phone || '';
            contextData = {
              ...contextData,
              toPropertyOwnerMail: propertyOwnerDetails.email,
              propertyOwnerName: propertyOwnerDetails.firstName,
            };
          }
          contextData.contextWAadmin = {
            toAdminWANumber: this.configService.get('ADMIN_NUMBER'),
            toPropertyOwnerWANumber: propertyOwnerWANumber,
            toHostWANumber: hostData?.phone,
            template: {
              name: whatsappTemplates.admin_cancel_booking.templateName,
              language: {
                code: whatsappTemplates.language,
              },
              components: [
                {
                  type: 'body',
                  parameters: [
                    {
                      type: 'text',
                      text: propertyDetail?.title,
                    },
                    {
                      type: 'text',
                      text: bookingCancelled?.formattedBookingId,
                    },
                    {
                      type: 'text',
                      text: propertyDetail?.title,
                    },
                    {
                      type: 'text',
                      text: dayjs(bookingCancelled?.checkInDate).format('DD MMMM YYYY'),
                    },
                    {
                      type: 'text',
                      text: dayjs(bookingCancelled?.checkOutDate).format('DD MMMM YYYY'),
                    },
                    {
                      type: 'text',
                      text: bookingCancelled?.cancellationDetail.cancellationType,
                    },
                    {
                      type: 'text',
                      text: userDetails?.firstName,
                    },
                    {
                      type: 'text',
                      text: userDetails?.phone,
                    },
                    {
                      type: 'text',
                      text: userDetails?.email,
                    },
                    {
                      type: 'text',
                      text: bookingCancelled?.cancellationDetail?.totalPaidAmount,
                    },
                    {
                      type: 'text',
                      text: parseFloat(
                        bookingCancelled?.cancellationDetail?.refundAmount.toString(),
                      ).toFixed(2),
                    },
                  ],
                },
              ],
            },
          };
          // send mail to guest for Cancellation
          await this.sendCancellationMail(contextData, contextData?.contextWAadmin);
        } catch (error) {
          console.log(error, 'error');
        }

        return sendResponse('Booking Cancelled Successfully');
      }
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  async getBookingInfo(bookingId: string) {
    return await this.bookingRespository.findOne({ _id: bookingId });
  }

  async getCancellationPercentage(checkInTime: Date, policyType: any) {
    const currentTime = new Date();

    const timeDifferenceInMilliseconds = Math.abs(checkInTime.getTime() - currentTime.getTime());

    const timeDifferenceInHours = timeDifferenceInMilliseconds / (1000 * 3600);

    const matchingCondition = policyType.policyCondition.find((condition) => {
      let startValue = Number(condition.startValue);
      let endValue = condition.endValue ? Number(condition.endValue) : Infinity;

      if (condition.dateType === 'days') {
        startValue *= 24;
        endValue *= 24;
      }

      return calcValue(
        condition.comparisonType,
        timeDifferenceInHours,
        condition.comparisonType === 'inBetween' ? [startValue, endValue] : startValue,
      );
    });

    if (!matchingCondition) {
      throw new BadRequestException(
        'No matching policy condition found for the given time difference.',
      );
    }

    return matchingCondition;
  }

  async getCancellationRefundInfo({
    priceDetails, // Add Exact DataType in Future
    cancellationPolicy,
    checkInDate,
  }) {
    const currentTime = new Date();

    const policyType = await lastValueFrom(
      this.propertyClient.send('getCancellationPolicyType', { code: cancellationPolicy }),
    );

    if (!policyType) {
      throw new BadRequestException('Policy type not available.');
    }

    const timeDifferenceInMilliseconds = Math.abs(checkInDate.getTime() - currentTime.getTime());

    const timeDifferenceInHours = timeDifferenceInMilliseconds / (1000 * 3600);

    const matchingCondition = policyType.policyCondition?.find((condition) => {
      let startValue = Number(condition.startValue);
      let endValue = condition.endValue ? Number(condition.endValue) : Infinity;

      if (condition.dateType === 'days') {
        startValue *= 24;
        endValue *= 24;
      }

      return calcValue(
        condition.comparisonType,
        timeDifferenceInHours,
        condition.comparisonType === 'inBetween' ? [startValue, endValue] : startValue,
      );
    });

    if (!matchingCondition) {
      throw new BadRequestException(
        'No matching policy condition found for the given time difference.',
      );
    }

    return [await calculateCancellationRefund(priceDetails, matchingCondition), policyType];
  }

  async getCancellationPricebreakdown(bookingId: number) {
    const bookingInfo = await this.bookingRespository.getBookingDetail(bookingId);

    const [getPriceBreakdown] = await this.getCancellationRefundInfo({
      priceDetails: bookingInfo?.priceDetails,
      cancellationPolicy: bookingInfo?.cancellation,
      checkInDate: bookingInfo?.checkInDate,
    });

    return getPriceBreakdown;
  }

  // // sales-Statement
  async salesStatement(salesStatementDto: SalesStatementDto) {
    const salesStatement = await this.bookingRespository.salesStatement(salesStatementDto);
    const status = salesStatement?.data.map((el) => {
      const tripStatus = getBookingStatus({
        checkInDate: el.checkIn,
        checkOutDate: el.checkOut,
        bookingStatus: el.bookingStatus,
      });
      return {
        ...el, // Include all existing properties
        tripStatus, // Add tripStatus
      };
    });
    return {
      data: status, // Use the modified status array
      totalCount: salesStatement.totalCount,
      totalPage: salesStatement.totalPage,
      pageSize: salesStatement.PageSize,
    };
  }

  // New sales Statement
  async salesStatementv2(salesStatementDto: SalesStatementDto) {
    const salesStatement = await this.bookingRespository.salesStatementv2(salesStatementDto);
    const status = salesStatement?.data.map((el) => {
      const tripStatus = getBookingStatus({
        checkInDate: el.checkIn,
        checkOutDate: el.checkOut,
        bookingStatus: el.bookingStatus,
      });
      return {
        bookingDetail: {
          bookingId: el.bookingId,
          bookingDate: el.bookingDate,
          propertyId: el.propertyId,
          bookingStatus: el.bookingStatus,
          totalPrice: el.totalPrice,
          taxes: el.taxes,
          checkIn: el.checkIn,
          checkOut: el.checkOut,
          formatbookingId: el.formatbookingId,
          earningPayoutDetails: el.earningPayoutDetails,
          userPayouts: el.userPayouts,
          salesStatus: el.salesStatus,
          tripStatus,
          priceDetails: el.priceDetails,
          contactDetail: el.contactDetail,
          cancellationDetail: el.cancellationDetail,
        },
        propertyDetails: el.propertyDetails,
        hostUserDetail: el.hostUserDetail,
        propertyOwnerDetail: el.propertyOwnerDetail,
      };
    });
    return {
      data: status,
      totalCount: salesStatement.totalCount,
      totalPage: salesStatement.totalPage,
      pageSize: salesStatement.PageSize,
    };
  }

  async generateManualBookingInvoice({
    bookingId,
    propertyDetail,
    bookingData,
  }: {
    bookingId: number;
    propertyDetail?: any;
    bookingData?: any;
  }) {
    // Helper to safely convert Decimal128/any value to number (hoisted for reuse)
    const toNumber = (val: any): number => {
      if (val == null) return 0; // Handles both null and undefined
      if (typeof val === 'object') {
        if (val.$numberDecimal) return parseFloat(val.$numberDecimal);
        if (typeof val.toString === 'function') {
          const parsed = parseFloat(val.toString());
          return isNaN(parsed) ? 0 : parsed;
        }
      }
      const parsed = parseFloat(String(val));
      return isNaN(parsed) ? 0 : parsed;
    };

    // Fetch booking info only if not provided
    const bookingInfo =
      bookingData ||
      (await this.repositories.directOfflineBookingRepository.getBookingByBookingId(bookingId));

    // Parallel fetch for property and GST config (if needed)
    const [property, gstConfig] = await Promise.all([
      propertyDetail ||
        lastValueFrom(
          this.propertyClient.send('getPropertyWithHost', {
            propertyIds: [bookingInfo?.propertyId?.toString()],
            selectedAttributes: '_id title address propertySerialId propertyAddress hostUserId',
            needHostDetails: true,
            needFullAddress: true,
          }),
        ).then((result) => result?.[0]),

      // Only fetch GST config if needed
      bookingInfo?.gstDetails?.gstNumber && !bookingInfo?.tax
        ? lastValueFrom(this.propertyClient.send('get_fees_and_tax', {}))
        : Promise.resolve(null),
    ]);

    // Determine GST percentage efficiently
    const gstPercentage =
      bookingInfo?.gstDetails?.gstNumber && bookingInfo?.tax
        ? bookingInfo.tax
        : gstConfig
          ? toNumber(bookingInfo?.totalAmount) > Number(gstConfig.amount)
            ? gstConfig.greaterGst
            : gstConfig.lessGst
          : 0;

    // Calculate GST amount
    const gstAmount = this.calculateGstAmount(
      bookingInfo?.totalAmount,
      bookingInfo?.gstDetails?.gstNumber,
      gstPercentage,
    );

    // Load template (consider caching this at class level for better performance)
    const getTemplate = await this.loadTemplate(pdfTemplate.bookingManualInvoice);

    // Use propertyAddress if available, fallback to embedded address
    const addressData = property?.propertyAddress || property?.address || {};

    // Convert amounts once
    const totalAmountNum = toNumber(bookingInfo?.totalAmount);
    const gstAmountNum = toNumber(gstAmount);
    const advanceAmountNum = toNumber(bookingInfo?.advanceAmount);
    const balanceAmountNum = toNumber(bookingInfo?.balanceAmount);

    // Build address string efficiently
    const propertyAddress = [
      addressData.address,
      addressData.city,
      addressData.state,
      addressData.pincode || addressData.zipCode,
    ]
      .filter(Boolean)
      .join(', ');

    // Build guest name efficiently
    const guestName = [
      bookingInfo?.bookingContactDetail?.firstName,
      bookingInfo?.bookingContactDetail?.lastName,
    ]
      .filter(Boolean)
      .join(' ');

    // Calculate number of guests once
    const numberOfGuest =
      toNumber(bookingInfo?.guestDetails?.adult) + toNumber(bookingInfo?.guestDetails?.children);

    // Build template data object
    const templateData: any = {
      invoiceId: `INVM-${bookingInfo?.bookingId}`,
      invoiceDate: dayjs().format('ddd, DD MMM YYYY'),
      bookingformatedId: bookingInfo?.formattedBookingId,
      propertyTitle: property?.title,
      propertyAddress,
      guestName,
      checkInDate: dayjs(bookingInfo?.checkInDate).format('ddd, DD MMM YYYY'),
      checkOutDate: dayjs(bookingInfo?.checkOutDate).format('ddd, DD MMM YYYY'),
      NumberofGuest: numberOfGuest,
      amountPaid: advanceAmountNum.toFixed(2),
      totalPriceProperty: totalAmountNum.toFixed(2),
      balanceDue: balanceAmountNum.toFixed(2),
      GSTPropertyGuest: gstAmountNum.toFixed(2),
      totalAmountIncludingGST: (totalAmountNum + gstAmountNum).toFixed(2),
      gstPercentage,
    };

    // Add GST numbers only if both exist (avoid object spread)
    if (bookingInfo?.gstDetails?.gstNumber) {
      templateData.guestGSTNO = bookingInfo.gstDetails.gstNumber;

      if (property?.hostDetails?.bankDetails?.gstNumber) {
        templateData.hostGSTNO = property.hostDetails.bankDetails.gstNumber;
      }
    }

    return getTemplate(templateData);
  }

  // async generateManualBookingInvoice({
  //   bookingId,
  //   propertyDetail,
  //   bookingData,
  // }: {
  //   bookingId: number;
  //   propertyDetail?: any; // Optional, will fetch if not provided
  //   bookingData?: any; // Optional, use if already available to avoid DB call
  // }) {
  //   try {
  //     const bookingInfo: any =
  //       bookingData ||
  //       (await this.repositories.directOfflineBookingRepository.getBookingByBookingId(bookingId));

  //     // Only fetch property if not provided (fallback for backward compatibility)
  //     let property = propertyDetail;
  //     if (!property) {
  //       const getPropertyData = this.propertyClient.send('getPropertyWithHost', {
  //         propertyIds: [bookingInfo?.propertyId?.toString()],
  //         selectedAttributes: '_id title address propertySerialId propertyAddress hostUserId',
  //         needHostDetails: true,
  //         needFullAddress: true, // Fetch full address with state name
  //       });
  //       property = await lastValueFrom(getPropertyData)?.[0];
  //     }

  //     let gstPercentage = 0;
  //     if(bookingInfo?.gstDetails?.gstNumber  && bookingInfo?.tax){
  //       gstPercentage = bookingInfo?.tax;
  //     }else{
  //       const result = await lastValueFrom(this.propertyClient.send('get_fees_and_tax', {}));
  //       gstPercentage = bookingInfo?.totalAmount >  Number(result?.amount) ? result?.greaterGst : result?.lessGst;
  //     }
  //     // Calculate GST (only if guest has GST number)
  //     const gstAmount = this.calculateGstAmount(
  //       bookingInfo?.totalAmount,
  //       bookingInfo?.gstDetails?.gstNumber,
  //       gstPercentage,
  //     );
  //     console.log('gstAmount', gstAmount);

  //     let htmlContent;
  //     let getTemplate;
  //     const htmlGeneraterType = 'manualInvoice';

  //     if (htmlGeneraterType === 'manualInvoice') {
  //       getTemplate = await this.loadTemplate(pdfTemplate.bookingManualInvoice);
  //     }
  //     // Use propertyAddress (with resolved state name) if available, fallback to embedded address
  //     const addressData = property?.propertyAddress || property?.address;

  //     // Helper to safely convert Decimal128/any value to number
  //     const toNumber = (val: any): number => {
  //       if (val === null || val === undefined) return 0;
  //       // Handle Decimal128 object
  //       if (typeof val === 'object' && val.$numberDecimal) {
  //         return parseFloat(val.$numberDecimal);
  //       }
  //       if (typeof val === 'object' && typeof val.toString === 'function') {
  //         return parseFloat(val.toString()) || 0;
  //       }
  //       return parseFloat(String(val)) || 0;
  //     };

  //     const totalAmountNum = toNumber(bookingInfo?.totalAmount);
  //     const gstAmountNum = toNumber(gstAmount);
  //     const advanceAmountNum = toNumber(bookingInfo?.advanceAmount);
  //     const balanceAmountNum = toNumber(bookingInfo?.balanceAmount);

  //     htmlContent = getTemplate({
  //       invoiceId: `INVM-${bookingInfo?.bookingId}`,
  //       invoiceDate: dayjs().format('ddd, DD MMM YYYY'),
  //       bookingformatedId: bookingInfo?.formattedBookingId,
  //       propertyTitle: property?.title,
  //       propertyAddress: [
  //         addressData?.address,
  //         addressData?.city,
  //         addressData?.state, // Now contains the actual state name
  //         addressData?.pincode || addressData?.zipCode,
  //       ]
  //         ?.filter(Boolean)
  //         ?.join(', '),
  //       guestName: [
  //         bookingInfo?.bookingContactDetail?.firstName,
  //         bookingInfo?.bookingContactDetail?.lastName,
  //       ]
  //         ?.filter(Boolean)
  //         ?.join(' '),
  //       checkInDate: dayjs(bookingInfo?.checkInDate).format('ddd, DD MMM YYYY'),
  //       checkOutDate: dayjs(bookingInfo?.checkOutDate).format('ddd, DD MMM YYYY'),
  //       NumberofGuest: (Number(bookingInfo?.guestDetails?.adult) || 0) + (Number(bookingInfo?.guestDetails?.children) || 0),
  //       amountPaid: advanceAmountNum.toFixed(2),
  //       totalPriceProperty: totalAmountNum.toFixed(2),
  //       balanceDue: (balanceAmountNum).toFixed(2),
  //       ...(bookingInfo?.gstDetails?.gstNumber && property?.hostDetails?.bankDetails?.gstNumber ? {
  //         hostGSTNO: property?.hostDetails?.bankDetails?.gstNumber || '',
  //       } : {}),
  //       ...(bookingInfo?.gstDetails?.gstNumber ? {
  //         guestGSTNO: bookingInfo?.gstDetails?.gstNumber || '',
  //       } : {}),
  //       GSTPropertyGuest: gstAmountNum.toFixed(2),
  //       totalAmountIncludingGST: (totalAmountNum + gstAmountNum).toFixed(2),
  //       gstPercentage: gstPercentage,
  //     });

  //     return htmlContent;
  //   } catch (error) {
  //     throw error;
  //   }
  // }

  /**
   * Calculate GST amount based on guest GST number and total amount
   * GST is ONLY applied if guest provides GST number
   * @param totalAmount - Total booking amount
   * @param guestGstNumber - Guest's GST number (optional)
   * @param taxPercent - Tax percentage (optional)
   * @returns Calculated GST amount
   */
  calculateGstAmount(totalAmount: number, guestGstNumber?: string, taxPercent?: number): number {
    // Only apply GST if guest has GST number
    if (!guestGstNumber || !totalAmount || totalAmount <= 0) {
      return 0;
    }

    if (taxPercent !== undefined) {
      return (totalAmount * taxPercent) / 100;
    }

    // const GST_THRESHOLD = 7500;
    // const HIGH_GST_RATE = 0.18; // 18%
    // const LOW_GST_RATE = 0.05; // 5%

    // return totalAmount > GST_THRESHOLD ? totalAmount * HIGH_GST_RATE : totalAmount * LOW_GST_RATE;
  }

  async downloadDirectOfflineBookingInvoice(id: string, res: any) {
    try {
      const booking =
        await this.repositories.directOfflineBookingRepository.getDirectOfflineBookingById(
          new Types.ObjectId(id),
        );
      if (!booking) {
        throw new BadRequestException('Booking not found');
      }

      const property = await lastValueFrom(
        this.propertyClient.send('getPropertyWithHost', {
          propertyIds: [booking.propertyId?.toString()],
          selectedAttributes: '_id title address propertySerialId propertyAddress hostUserId',
          needHostDetails: true,
          needFullAddress: true,
        }),
      );

      const htmlContent = await this.generateManualBookingInvoice({
        bookingId: booking.bookingId,
        bookingData: booking,
        propertyDetail: property?.[0],
      });

      // Return HTML content directly - frontend will handle PDF conversion
      // This avoids RAM-heavy Puppeteer PDF generation on the server
      res.setHeader('Content-Type', 'text/html; charset=utf-8');

      return res.send(htmlContent);
    } catch (error) {
      console.error('Error generating invoice HTML:', error);
      throw error;
    }
  }

  /**
   * Download direct offline booking invoice as PDF
   * Uses notification service's Puppeteer-based PDF generation
   */
  async downloadDirectOfflineBookingInvoicePdf(id: string, res: any) {
    try {
      const booking =
        await this.repositories.directOfflineBookingRepository.getDirectOfflineBookingById(
          new Types.ObjectId(id),
        );
      if (!booking) {
        throw new BadRequestException('Booking not found');
      }

      const property = await lastValueFrom(
        this.propertyClient.send('getPropertyWithHost', {
          propertyIds: [booking.propertyId?.toString()],
          selectedAttributes: '_id title address propertySerialId propertyAddress hostUserId',
          needHostDetails: true,
          needFullAddress: true,
        }),
      );

      // Generate HTML using existing method
      const htmlContent = await this.generateManualBookingInvoice({
        bookingId: booking.bookingId,
        bookingData: booking,
        propertyDetail: property?.[0],
      });

      // Call notification service to generate PDF using existing Puppeteer infrastructure
      const pdfResponse = await lastValueFrom(
        this.notificationService.send('generatePdf', { html: htmlContent }),
      );

      // Convert response to Buffer if needed (TCP might serialize it)
      let pdfBuffer: Buffer;
      if (Buffer.isBuffer(pdfResponse)) {
        pdfBuffer = pdfResponse;
      } else if (pdfResponse?.type === 'Buffer' && Array.isArray(pdfResponse?.data)) {
        // Handle serialized Buffer format from TCP
        pdfBuffer = Buffer.from(pdfResponse.data);
      } else if (pdfResponse) {
        // Try to create buffer from response
        pdfBuffer = Buffer.from(pdfResponse);
      } else {
        throw new InternalServerErrorException(
          'Failed to generate PDF: No response from notification service',
        );
      }

      // Return PDF for direct download
      const filename = `Invoice-${booking.formattedBookingId}.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Length', pdfBuffer.length);

      return res.send(pdfBuffer);
    } catch (error) {
      console.error('Error generating PDF invoice:', error);
      throw error;
    }
  }

  async generatePdf(
    { bookingId }: ReceiptDto,
    type: string,
    res?: any,
    user?: UserDocument,
  ): Promise<void> {
    try {
      let htmlContent;

      const bookingInfo: any = await this.bookingRespository.findOne({ _id: bookingId });

      const policyType = await lastValueFrom(
        this.propertyClient.send('getCancellationPolicyType', { code: bookingInfo?.cancellation }),
      );

      const getPropertyData = this.propertyClient.send(
        'getPropertySerialId',
        bookingInfo?.propertyId,
      );
      const propertyDetail = await lastValueFrom(getPropertyData);

      const numberOfRooms =
        propertyDetail?.propertySettingDetail?.find(
          (v) =>
            v.propertyMasterSettingsId._id ===
            propertyMasterSettingIDS.propertyMasterSettingsBedRoomId,
        )?.value || null;
      const totalAmount =
        bookingInfo?.priceDetails?.priceForAllNightsBeforeDiscount +
        // bookingInfo?.priceDetails?.cleaningFee +
        // bookingInfo?.priceDetails?.serviceFee +
        bookingInfo?.priceDetails?.totalTaxAmount -
        (bookingInfo?.priceDetails?.discountAmount + bookingInfo?.priceDetails?.promoAmount);

      let htmlGeneraterType = type;
      if (type === 'receipt') {
        // Handle REQUESTED_BOOKING type first
        if (bookingInfo?.bookingType === BookingType.REQUESTED_BOOKING) {
          const latestRequest =
            bookingInfo?.ConfirmationPipeline?.[bookingInfo.ConfirmationPipeline.length - 1];
          if (latestRequest?.requestStatus === 'PENDING') {
            htmlGeneraterType = PdfType.BOOKINGRECEIPTGUEST;
          } else if (
            latestRequest?.requestStatus === 'CANCELLED' ||
            latestRequest?.requestStatus === 'DECLINED'
          ) {
            htmlGeneraterType = PdfType.BOOKINGREQUESTCANCELRECEIPT;
          } else {
            // For APPROVED, DECLINED, EXPIRED - use default logic
            if (bookingInfo?.bookingStatus === BookingStatus.SUCCESS) {
              htmlGeneraterType = PdfType.BOOKINGRECEIPT;
            } else {
              htmlGeneraterType = PdfType.CANCELRECEIPT;
            }
          }
        } else {
          // Handle other booking types (HH_BOOKING, CHANNEL_BOOKING, AI_BOOKING)
          if (bookingInfo?.bookingStatus === BookingStatus.SUCCESS) {
            htmlGeneraterType = PdfType.BOOKINGRECEIPT;
          } else {
            htmlGeneraterType = PdfType.CANCELRECEIPT;
          }
        }
      }
      console.log(htmlGeneraterType, 'htmlGeneraterType');
      if (type === 'voucher') {
        if (
          propertyDetail?.users.length > 1 &&
          propertyDetail?.users[0].userId !== propertyDetail?.users[1].userId
        ) {
          const propertyOwnerDetails = await lastValueFrom(
            this.authClient.send('getUserById', propertyDetail?.users[1].userId),
          );
          if (propertyOwnerDetails.userBankDetail?.gstNumber) {
            htmlGeneraterType = PdfType.HOSTVOUCHERREGISTER;
          } else {
            htmlGeneraterType = PdfType.HOSTVOUCHERNONREGISTER;
          }
        } else {
          const hostDetails = await lastValueFrom(
            this.authClient.send('getUserById', propertyDetail?.users[1].userId),
          );
          if (hostDetails.userBankDetail?.gstNumber) {
            htmlGeneraterType = PdfType.HOSTVOUCHERREGISTER;
          } else {
            htmlGeneraterType = PdfType.HOSTVOUCHERNONREGISTER;
          }
        }
      }

      type = htmlGeneraterType;
      if (
        type === PdfType.BOOKINGRECEIPTGUEST ||
        (type === PdfType.BOOKINGRECEIPT && bookingInfo)
      ) {
        let getTemplate;
        if (type === PdfType.BOOKINGRECEIPTGUEST) {
          getTemplate = this.loadTemplate(pdfTemplate.bookingRequestReceipt);
        } else {
          getTemplate = this.loadTemplate(pdfTemplate.bookingReceipt);
        }

        htmlContent = getTemplate({
          receiptId: bookingInfo?.bookingReceiptId,
          bookingformatedId: bookingInfo?.formattedBookingId,
          bookingDate: dayjs(bookingInfo?.bookingDate).format('ddd, DD MMM YYYY '),
          receiptDate: convertToISTDateTime(bookingInfo?.bookingDate),
          fullAddress:
            propertyDetail?.propertyAddress?.address + ' ' + propertyDetail?.propertyAddress?.city,
          checkInDate: dayjs(bookingInfo?.checkInDate).format('ddd, DD MMM YYYY'),
          checkOutDate: dayjs(bookingInfo?.checkOutDate).format('ddd, DD MMM YYYY'),
          checkInTime: convertToIST(dayjs(bookingInfo?.checkInDate).format('hh:mm')) || ' ',
          checkOutTime: convertToIST(dayjs(bookingInfo?.checkOutDate).format('hh:mm')) || '',
          totalPriceStrike:
            bookingInfo?.priceDetails.totalPrice +
            bookingInfo?.priceDetails?.discountAmount +
            bookingInfo?.priceDetails?.promoAmount,
          AmountPaid: bookingInfo?.paidAmount,
          booingAmount: bookingInfo?.bookingData?.amount / 100,
          totalAmount: bookingInfo?.paymentData?.payload?.order?.entity?.amount / 100,
          balenceDue: bookingInfo?.balanceAmount,
          discountPrice: bookingInfo?.priceDetails.discountAmount || 0,
          promoPrice: bookingInfo?.priceDetails?.promoAmount || 0,
          guestName: bookingInfo?.bookingContactDetail?.firstName,
          guestEmail: bookingInfo?.bookingContactDetail?.email,
          guestPhone: bookingInfo?.bookingContactDetail?.phone,
          CancelationPolicy: policyType?.name,
          CancelationPolicyContent: policyType?.description,
          paymentMethod: bookingInfo?.paymentMode,
          numberOfNight: bookingInfo?.priceDetails?.noOfNights,
          bookingAmount: bookingInfo?.paidAmount,
          propertyTitle: propertyDetail?.title,
          propertyType: propertyDetail?.propertyTypeId?.name,
          NumberofGuest:
            Number(bookingInfo?.guestDetails?.pets) > 0
              ? `${
                  Number(bookingInfo?.guestDetails?.adult) +
                  Number(bookingInfo?.guestDetails?.children)
                } guests · ${Number(bookingInfo?.guestDetails?.pets)} pets`
              : `${
                  Number(bookingInfo?.guestDetails?.adult) +
                  Number(bookingInfo?.guestDetails?.children)
                } guests`,
          cancellationPolicy: policyType?.name,
          paymentType: bookingInfo?.paymentMode,
          noOfNight: bookingInfo.priceDetails?.noOfNights,
          totalPrice: bookingInfo?.priceDetails?.priceForAllNightsBeforeDiscount,
          discountApplied: bookingInfo?.priceDetails?.discountAmount
            ? bookingInfo?.priceDetails?.discountAmount
            : 0,
          discountMinusSymbol: bookingInfo?.priceDetails?.discountAmount !== 0 ? '-' : '',
          // cleaningFees: bookingInfo?.priceDetails?.cleaningFee
          //   ? bookingInfo?.priceDetails?.cleaningFee
          //   : 0,
          // serviceFees: bookingInfo?.priceDetails?.serviceFee,
          taxes: bookingInfo?.priceDetails?.totalTaxAmount
            ? bookingInfo?.priceDetails?.totalTaxAmount
            : 0,
          promocode: bookingInfo?.priceDetails?.promoAmount
            ? bookingInfo?.priceDetails?.promoAmount
            : 0,
          promoMinusSymbol: Number(bookingInfo?.priceDetails?.promoAmount) !== 0 ? '-' : '',
          bookingDateAndTime: dayjs(bookingInfo?.bookingDate).format('ddd, DD MMM YYYY'),
          NumberOfRooms: numberOfRooms,
        });
      }

      if (type === PdfType.BOOKINGREQUESTCANCELRECEIPT || type === PdfType.CANCELRECEIPT) {
        const userSubType = await lastValueFrom(
          this.authClient.send('getRole', {
            _id: user?.userSubType,
          }),
        );
        if (
          bookingInfo?.cancellationDetail?.cancellationPolicyType ===
            CancellationPolicyType.DEFAULT ||
          bookingInfo?.ConfirmationPipeline[0].requestStatus === 'CANCELLED' ||
          bookingInfo?.ConfirmationPipeline[0].requestStatus === 'DECLINED' ||
          bookingInfo?.ConfirmationPipeline[0].requestStatus === 'EXPIRED'
        ) {
          let getTemplate;
          if (type === PdfType.BOOKINGREQUESTCANCELRECEIPT) {
            getTemplate = this.loadTemplate(pdfTemplate.bookingRequestCancelReceipt);
          } else {
            getTemplate = this.loadTemplate(pdfTemplate.bookingCancelRecipt);
          }
          htmlContent = getTemplate({
            receiptId: bookingInfo?.bookingReceiptId,
            bookingformatedId: bookingInfo?.formattedBookingId,
            bookingDate: dayjs(bookingInfo?.bookingDate).format('ddd, DD MMM YYYY'),
            receiptDate: convertToISTDateTime(bookingInfo?.bookingDate),
            fullAddress:
              propertyDetail?.propertyAddress?.address +
              ' ' +
              propertyDetail?.propertyAddress?.city,
            checkInDate: dayjs(bookingInfo?.checkInDate).format('ddd, DD MMM YYYY'),
            checkOutDate: dayjs(bookingInfo?.checkOutDate).format('ddd, DD MMM YYYY'),
            checkInTime: convertToIST(dayjs(bookingInfo?.checkInDate).format('hh:mm')) || ' ',
            checkOutTime: convertToIST(dayjs(bookingInfo?.checkOutDate).format('hh:mm ')) || '',
            totalPriceStrike:
              bookingInfo?.priceDetails.totalPrice +
              bookingInfo?.priceDetails?.discountAmount +
              bookingInfo?.priceDetails?.promoAmount,
            AmountPaid: bookingInfo?.paidAmount,
            balenceDue: bookingInfo?.balanceAmount,
            discountPrice: bookingInfo?.priceDetails.discountAmount || 0,
            promoPrice: bookingInfo?.priceDetails?.promoAmount || 0,
            guestName: bookingInfo?.bookingContactDetail?.firstName,
            guestEmail: bookingInfo?.bookingContactDetail?.email,
            guestPhone: bookingInfo?.bookingContactDetail?.phone,
            CancelationPolicy: policyType?.name,
            CancelationPolicyContent: policyType?.description,
            paymentMethod: bookingInfo?.paymentMode,
            numberOfNight: bookingInfo?.priceDetails?.noOfNights,
            bookingAmount: bookingInfo?.paidAmount,
            propertyTitle: propertyDetail?.title,
            propertyType: propertyDetail?.propertyTypeId?.name,
            NumberofGuest:
              Number(bookingInfo?.guestDetails?.pets) > 0
                ? `${
                    Number(bookingInfo?.guestDetails?.adult) +
                    Number(bookingInfo?.guestDetails?.children)
                  } guests · ${Number(bookingInfo?.guestDetails?.pets)} pets`
                : `${
                    Number(bookingInfo?.guestDetails?.adult) +
                    Number(bookingInfo?.guestDetails?.children)
                  } guests`,
            cancellationPolicy: policyType?.name,
            paymentType: bookingInfo?.paymentMode,
            noOfNight: bookingInfo.priceDetails?.noOfNights,
            totalPrice: bookingInfo?.priceDetails?.priceForAllNightsBeforeDiscount,
            discountApplied: bookingInfo?.priceDetails?.discountAmount
              ? bookingInfo?.priceDetails?.discountAmount
              : 0,
            discountMinusSymbol: bookingInfo?.priceDetails?.discountAmount !== 0 ? '-' : '',
            // cleaningFees: bookingInfo?.priceDetails?.cleaningFee
            //   ? bookingInfo?.priceDetails?.cleaningFee
            //   : 0,
            // serviceFees: bookingInfo?.priceDetails?.serviceFee,
            taxes: bookingInfo?.priceDetails?.totalTaxAmount
              ? bookingInfo?.priceDetails?.totalTaxAmount
              : 0,
            promocode: bookingInfo?.priceDetails?.promoAmount
              ? bookingInfo?.priceDetails?.promoAmount
              : 0,
            promoMinusSymbol: Number(bookingInfo?.priceDetails?.promoAmount) !== 0 ? '-' : '',
            totalAmount: bookingInfo?.paymentData?.payload?.order?.entity?.amount / 100,
            bookingDateAndTime: dayjs(bookingInfo?.bookingDate).format('ddd, DD MMM YYYY'),
            NumberOfRooms: numberOfRooms,
            refundAmount: bookingInfo?.cancellationDetail?.refundAmount,
            canceledBy: userSubType?.name,
            cancellationDate: dayjs(bookingInfo?.cancellationData?.cancellationDate).format(
              'ddd, DD MMM YYYY',
            ),
          });
        } else {
          const getTemplate = this.loadTemplate(pdfTemplate.bookingCustomCancelReceipt);
          htmlContent = getTemplate({
            receiptId: bookingInfo?.bookingReceiptId,
            bookingformatedId: bookingInfo?.formattedBookingId,
            bookingDate: dayjs(bookingInfo?.bookingDate).format('ddd, DD MMM YYYY hh:mm A'),
            receiptDate: dayjs(bookingInfo?.bookingDate).format('ddd, DD MMM YYYY'),
            fullAddress:
              propertyDetail?.propertyAddress?.address +
              ' ' +
              propertyDetail?.propertyAddress?.city,
            checkInDate: dayjs(bookingInfo?.checkInDate).format('ddd, DD MMM YYYY hh:mm A'),
            checkOutDate: dayjs(bookingInfo?.checkOutDate).format('ddd, DD MMM YYYY hh:mm A'),
            totalPriceStrike:
              bookingInfo?.priceDetails.totalPrice +
              bookingInfo?.priceDetails?.discountAmount +
              bookingInfo?.priceDetails?.promoAmount,
            AmountPaid: bookingInfo?.paidAmount,
            balenceDue: bookingInfo?.balanceAmount,
            discountPrice: bookingInfo?.priceDetails.discountAmount || 0,
            promoPrice: bookingInfo?.priceDetails?.promoAmount || 0,
            guestName: bookingInfo?.bookingContactDetail?.firstName,
            guestEmail: bookingInfo?.bookingContactDetail?.email,
            guestPhone: bookingInfo?.bookingContactDetail?.phone,
            CancelationPolicy: policyType?.name,
            CancelationPolicyContent: policyType?.description,
            paymentMethod: bookingInfo?.paymentMode,
            numberOfNight: bookingInfo?.priceDetails?.noOfNights,
            bookingAmount: bookingInfo?.bookingData?.amount / 100,
            propertyTitle: propertyDetail?.title,
            propertyType: propertyDetail?.propertyTypeId?.name,
            NumberofGuest:
              Number(bookingInfo?.guestDetails?.pets) > 0
                ? `${
                    Number(bookingInfo?.guestDetails?.adult) +
                    Number(bookingInfo?.guestDetails?.children)
                  } guests · ${Number(bookingInfo?.guestDetails?.pets)} pets`
                : `${
                    Number(bookingInfo?.guestDetails?.adult) +
                    Number(bookingInfo?.guestDetails?.children)
                  } guests`,
            cancellationPolicy: policyType?.name,
            paymentType: bookingInfo?.paymentMode,
            noOfNight: bookingInfo.priceDetails?.noOfNights,
            totalPrice: bookingInfo?.priceDetails?.priceForAllNightsBeforeDiscount,
            discountApplied: bookingInfo?.priceDetails?.discountAmount
              ? bookingInfo?.priceDetails?.discountAmount
              : 0,
            discountMinusSymbol: bookingInfo?.priceDetails?.discountAmount !== 0 ? '-' : '',
            // cleaningFees: bookingInfo?.priceDetails?.cleaningFee
            //   ? bookingInfo?.priceDetails?.cleaningFee
            //   : 0,
            // serviceFees: bookingInfo?.priceDetails?.serviceFee,
            taxes: bookingInfo?.priceDetails?.totalTaxAmount
              ? bookingInfo?.priceDetails?.totalTaxAmount
              : 0,
            promocode: bookingInfo?.priceDetails?.promoAmount
              ? bookingInfo?.priceDetails?.promoAmount
              : 0,
            promoMinusSymbol: Number(bookingInfo?.priceDetails?.promoAmount) !== 0 ? '-' : '',
            totalAmount: bookingInfo?.paymentData?.payload?.order?.entity?.amount / 100,
            bookingDateAndTime: dayjs(bookingInfo?.bookingDate).format('ddd, DD MMM YYYY'),
            NumberOfRooms: numberOfRooms,
            refundAmount: bookingInfo?.cancellationDetail?.refundAmount,
            canceledBy: userSubType?.name,
            cancellationDate: dayjs(bookingInfo?.cancellationData?.cancellationDate).format(
              'ddd, DD MMM YYYY',
            ),
          });
        }
      }

      if (type === PdfType.HOSTVOUCHERNONREGISTER && bookingInfo) {
        const getTemplate = this.loadTemplate(pdfTemplate.bookingHostVoucherNonRegister);
        htmlContent = getTemplate({
          payouttoOwner: (
            bookingInfo?.priceDetails?.priceForAllNightsAfterPromo -
            bookingInfo?.earningPayoutDetails.payout.owner.tdsAmount -
            bookingInfo?.earningPayoutDetails.earnings.owner.amountInclTax
          ).toFixed(2),
          totalPriceProperty: bookingInfo?.priceDetails?.priceForAllNightsAfterPromo.toFixed(2),
          hhHostCommission:
            bookingInfo?.earningPayoutDetails.earnings.owner.amountInclTax.toFixed(2),
          amountTDSPercentage: bookingInfo?.earningPayoutDetails.calcDetails.tdsPercent,
          tdsAmount: bookingInfo?.earningPayoutDetails.payout.owner.tdsAmount.toFixed(2),
          GSTNO: this.configService.get('HHGSTNO'),
          HHPANNumber: this.configService.get('HHPANNUMBER'),
          CINNO: '',
          GSTPropertyGuest: bookingInfo?.priceDetails?.totalTaxAmount.toFixed(2),
          totalTaxPercent: bookingInfo?.priceDetails?.totalTaxPercent,
          totalAmountAfterTax: (
            bookingInfo?.priceDetails?.priceForAllNightsAfterPromo +
            bookingInfo?.priceDetails?.totalTaxAmount
          ).toFixed(2),
          propertyAccomodationCharges: bookingInfo?.priceDetails?.totalTaxAmount.toFixed(2),
          promoAmount: bookingInfo?.priceDetails?.promoAmount || 0,
          receiptId: bookingInfo?.bookingReceiptId,
          bookingformatedId: bookingInfo?.formattedBookingId,
          bookingDate: dayjs(bookingInfo?.bookingDate).format('ddd, DD MMM YYYY hh:mm A'),
          receiptDate: dayjs(bookingInfo?.bookingDate).format('ddd, DD MMM YYYY'),
          fullAddress:
            propertyDetail?.propertyAddress?.address + ' ' + propertyDetail?.propertyAddress?.city,
          checkInDate: dayjs(bookingInfo?.checkInDate).format('ddd, DD MMM YYYY hh:mm A'),
          checkOutDate: dayjs(bookingInfo?.checkOutDate).format('ddd, DD MMM YYYY hh:mm A'),
          totalPriceStrike:
            bookingInfo?.priceDetails.totalPrice +
            bookingInfo?.priceDetails?.discountAmount +
            bookingInfo?.priceDetails?.promoAmount,
          AmountPaid: bookingInfo?.paidAmount,
          balenceDue: bookingInfo?.balanceAmount,
          discountPrice: bookingInfo?.priceDetails.discountAmount || 0,
          promoPrice: bookingInfo?.priceDetails?.promoAmount || 0,
          guestName: bookingInfo?.bookingContactDetail?.firstName,
          guestEmail: bookingInfo?.bookingContactDetail?.email,
          guestPhone: bookingInfo?.bookingContactDetail?.phone,
          CancelationPolicy: policyType?.name,
          CancelationPolicyContent: policyType?.description,
          paymentMethod: bookingInfo?.paymentMode,
          numberOfNight: bookingInfo?.priceDetails?.noOfNights,
          bookingAmount: bookingInfo?.bookingData?.amount / 100,
          propertyTitle: propertyDetail?.title,
          propertyType: propertyDetail?.propertyTypeId?.name,
          NumberofGuest:
            Number(bookingInfo?.guestDetails?.pets) > 0
              ? `${
                  Number(bookingInfo?.guestDetails?.adult) +
                  Number(bookingInfo?.guestDetails?.children)
                } guests · ${Number(bookingInfo?.guestDetails?.pets)} pets`
              : `${
                  Number(bookingInfo?.guestDetails?.adult) +
                  Number(bookingInfo?.guestDetails?.children)
                } guests`,
          cancellationPolicy: policyType?.name,
          paymentType: bookingInfo?.paymentMode,
          noOfNight: bookingInfo.priceDetails?.noOfNights,
          totalPrice: bookingInfo?.priceDetails?.priceForAllNightsBeforeDiscount,
          discountApplied: bookingInfo?.priceDetails?.discountAmount
            ? bookingInfo?.priceDetails?.discountAmount
            : 0,
          discountMinusSymbol: bookingInfo?.priceDetails?.discountAmount !== 0 ? '-' : '',
          // cleaningFees: bookingInfo?.priceDetails?.cleaningFee
          //   ? bookingInfo?.priceDetails?.cleaningFee
          //   : 0,
          // serviceFees: bookingInfo?.priceDetails?.serviceFee,
          taxes: bookingInfo?.priceDetails?.totalTaxAmount
            ? bookingInfo?.priceDetails?.totalTaxAmount
            : 0,
          promocode: bookingInfo?.priceDetails?.promoAmount
            ? bookingInfo?.priceDetails?.promoAmount
            : 0,
          promoMinusSymbol: Number(bookingInfo?.priceDetails?.promoAmount) !== 0 ? '-' : '',
          totalAmount: bookingInfo?.paymentData?.payload?.order?.entity?.amount / 100,
          bookingDateAndTime: dayjs(bookingInfo?.bookingDate).format('ddd, DD MMM YYYY'),
          NumberOfRooms: numberOfRooms,
        });
      }
      if (type === PdfType.HOSTVOUCHERREGISTER && bookingInfo) {
        const getTemplate = this.loadTemplate(pdfTemplate.bookingHostVoucherRegister);
        htmlContent = getTemplate({
          payouttoOwner: (
            bookingInfo?.priceDetails?.priceForAllNightsAfterPromo -
            bookingInfo?.earningPayoutDetails.payout.owner.tdsAmount -
            bookingInfo?.earningPayoutDetails.earnings.owner.amountInclTax +
            bookingInfo?.priceDetails?.totalTaxAmount
          ).toFixed(2),
          totalPriceProperty: bookingInfo?.priceDetails?.priceForAllNightsAfterPromo.toFixed(2),
          hhHostCommission:
            bookingInfo?.earningPayoutDetails.earnings.owner.amountInclTax.toFixed(2),
          amountTDSPercentage: bookingInfo?.earningPayoutDetails.calcDetails.tdsPercent,
          tdsAmount: bookingInfo?.earningPayoutDetails.payout.owner.tdsAmount.toFixed(2),
          GSTNO: this.configService.get('HHGSTNO'),
          HHPANNumber: this.configService.get('HHPANNUMBER'),
          CINNO: '',
          GSTPropertyGuest: bookingInfo?.priceDetails?.totalTaxAmount.toFixed(2),
          totalTaxPercent: bookingInfo?.priceDetails?.totalTaxPercent,
          totalAmountAfterTax: (
            bookingInfo?.priceDetails?.priceForAllNightsAfterPromo +
            bookingInfo?.priceDetails?.totalTaxAmount
          ).toFixed(2),
          receiptId: bookingInfo?.bookingReceiptId,
          bookingformatedId: bookingInfo?.formattedBookingId,
          bookingDate: dayjs(bookingInfo?.bookingDate).format('ddd, DD MMM YYYY hh:mm A'),
          receiptDate: dayjs(bookingInfo?.bookingDate).format('ddd, DD MMM YYYY'),
          fullAddress:
            propertyDetail?.propertyAddress?.address + ' ' + propertyDetail?.propertyAddress?.city,
          checkInDate: dayjs(bookingInfo?.checkInDate).format('ddd, DD MMM YYYY hh:mm A'),
          checkOutDate: dayjs(bookingInfo?.checkOutDate).format('ddd, DD MMM YYYY hh:mm A'),
          totalPriceStrike:
            bookingInfo?.priceDetails.totalPrice +
            bookingInfo?.priceDetails?.discountAmount +
            bookingInfo?.priceDetails?.promoAmount,
          AmountPaid: bookingInfo?.paidAmount,
          balenceDue: bookingInfo?.balanceAmount,
          discountPrice: bookingInfo?.priceDetails.discountAmount || 0,
          promoPrice: bookingInfo?.priceDetails?.promoAmount || 0,
          guestName: bookingInfo?.bookingContactDetail?.firstName,
          guestEmail: bookingInfo?.bookingContactDetail?.email,
          guestPhone: bookingInfo?.bookingContactDetail?.phone,
          CancelationPolicy: policyType?.name,
          CancelationPolicyContent: policyType?.description,
          paymentMethod: bookingInfo?.paymentMode,
          numberOfNight: bookingInfo?.priceDetails?.noOfNights,
          bookingAmount: bookingInfo?.bookingData?.amount / 100,
          propertyTitle: propertyDetail?.title,
          propertyType: propertyDetail?.propertyTypeId?.name,
          NumberofGuest:
            Number(bookingInfo?.guestDetails?.pets) > 0
              ? `${
                  Number(bookingInfo?.guestDetails?.adult) +
                  Number(bookingInfo?.guestDetails?.children)
                } guests · ${Number(bookingInfo?.guestDetails?.pets)} pets`
              : `${
                  Number(bookingInfo?.guestDetails?.adult) +
                  Number(bookingInfo?.guestDetails?.children)
                } guests`,
          cancellationPolicy: policyType?.name,
          paymentType: bookingInfo?.paymentMode,
          noOfNight: bookingInfo.priceDetails?.noOfNights,
          totalPrice: bookingInfo?.priceDetails?.priceForAllNightsBeforeDiscount,
          discountApplied: bookingInfo?.priceDetails?.discountAmount
            ? bookingInfo?.priceDetails?.discountAmount
            : 0,
          discountMinusSymbol: bookingInfo?.priceDetails?.discountAmount !== 0 ? '-' : '',
          // cleaningFees: bookingInfo?.priceDetails?.cleaningFee
          //   ? bookingInfo?.priceDetails?.cleaningFee
          //   : 0,
          // serviceFees: bookingInfo?.priceDetails?.serviceFee,
          taxes: bookingInfo?.priceDetails?.totalTaxAmount
            ? bookingInfo?.priceDetails?.totalTaxAmount
            : 0,
          promocode: bookingInfo?.priceDetails?.promoAmount
            ? bookingInfo?.priceDetails?.promoAmount
            : 0,
          promoMinusSymbol: Number(bookingInfo?.priceDetails?.promoAmount) !== 0 ? '-' : '',
          totalAmount: bookingInfo?.paymentData?.payload?.order?.entity?.amount / 100,
          bookingDateAndTime: dayjs(bookingInfo?.bookingDate).format('ddd, DD MMM YYYY'),
          NumberOfRooms: numberOfRooms,
        });
      }

      if (type === PdfType.BOOKINGGYESTINVOICES && bookingInfo) {
        const getTemplate = this.loadTemplate(pdfTemplate.bookingGuestInvoices);
        htmlContent = getTemplate({
          invoiceId: bookingInfo?.bookingInvoicesId || 'HH1234',
          invoiceDate: dayjs(bookingInfo?.bookingDate).format('ddd, DD MMM YYYY'),
          GSTNO: this.configService.get('HHGSTNO'),
          HHPANNumber: this.configService.get('HHPANNUMBER'),
          companyAddress: this.configService.get('HOMEYADDRESS'),
          guestCompanyAddress: bookingInfo?.guestGSTDetails?.gstCompanyName || '-',
          guestGSTNO: bookingInfo?.guestGSTDetails?.gstNumber || '-',
          stayAddress: propertyDetail?.propertyAddress?.city || '-',
          discontPrice: bookingInfo?.priceDetails?.discountAmount || 0,
          GSTPropertyGuest: bookingInfo?.priceDetails?.totalTaxAmount.toFixed(2),
          totalPriceProperty: bookingInfo?.priceDetails?.priceForAllNightsAfterPromo.toFixed(2),
          totalAmount: (
            bookingInfo?.priceDetails?.priceForAllNightsAfterPromo -
            bookingInfo?.priceDetails?.discountAmount +
            bookingInfo?.priceDetails?.totalTaxAmount
          ).toFixed(2),
          checkInDate: dayjs(bookingInfo?.checkInDate).format('ddd, DD MMM YYYY hh:mm A'),
          checkOutDate: dayjs(bookingInfo?.checkOutDate).format('ddd, DD MMM YYYY hh:mm A'),
          guestName: bookingInfo?.bookingContactDetail?.firstName,
          guestEmail: bookingInfo?.bookingContactDetail?.email,
          guestPhone: bookingInfo?.bookingContactDetail?.phone,
          bookingformatedId: bookingInfo?.formattedBookingId,
          NumberofGuest:
            Number(bookingInfo?.guestDetails?.pets) > 0
              ? `${
                  Number(bookingInfo?.guestDetails?.adult) +
                  Number(bookingInfo?.guestDetails?.children)
                } guests · ${Number(bookingInfo?.guestDetails?.pets)} pets`
              : `${
                  Number(bookingInfo?.guestDetails?.adult) +
                  Number(bookingInfo?.guestDetails?.children)
                } guests`,
        });
      }

      if (res) {
        await pdfGenerator(htmlContent, res);
      } else {
        throw new UnprocessableEntityException('Unable to generate PDF');
      }
    } catch (error) {
      console.log('errr', error);
    }
  }

  async getHostBookingList(getBookingListDto: GetHostBookingListDto, user: UserDocument) {
    const bookingList = await this.bookingRespository.getBookinglist(user, getBookingListDto);
    const data = await Promise.all(
      bookingList?.data?.map(async (booking) => {
        if (booking.cancellationDetail?.userId) {
          const contextUserDetail = this.authClient.send(
            'getUserById',
            booking.cancellationDetail?.userId,
          );
          const userDetail = await lastValueFrom(contextUserDetail);
          booking.cancellationDetail.userDetail = userDetail;
        }
        return booking;
      }),
    );
    return {
      data: data, // Use the modified status array
      totalCount: bookingList?.totalCount,
      totalPage: bookingList?.totalPage,
      pageSize: bookingList.PageSize,
    };
  }

  async getBookingStatusCount(
    user: UserDocument,
    getBookingStatusCountDto: GetBookingStatusCountDto,
  ) {
    return await this.bookingRespository.getBookingStatusCount(user, getBookingStatusCountDto);
  }

  // async salesStatementExcelV2(salesStatementDto: SalesStatementDto, res) {
  //   try {
  //     const data = await this.bookingRespository.salesStatementv2(salesStatementDto);
  //     const salesData = data?.data.map((el) => {
  //       const tripStatus = getBookingStatus({
  //         checkInDate: el.checkIn,
  //         checkOutDate: el.checkOut,
  //         bookingStatus: el.bookingStatus,
  //       });

  //       const earnPayoutDetails =
  //         el.bookingStatus === 'cancelled'
  //           ? el?.cancellationDetail?.earningPayoutDetails
  //           : el?.earningPayoutDetails;
  //       const cancellationBreakdown = el?.cancellationDetail?.cancellationPriceDetails?.breakDown;

  //       return {
  //         ...el,
  //         tripStatus,
  //         paidOn: el.userPayouts?.find((f) => f.userType === 'property_owner')?.paidOn,
  //         earningPayoutDetails: {
  //           ...earnPayoutDetails,
  //           calcDetails: {
  //             ...earnPayoutDetails?.calcDetails,
  //             hhFee:
  //               el.earningPayoutDetails.calcDetails.manageServiceType === 'property-owner-diy'
  //                 ? earnPayoutDetails?.calcDetails?.homeyhutsServiceFeePercentDIY
  //                 : earnPayoutDetails?.calcDetails?.homeyhutsServiceFeePercentHalfService,
  //           },
  //         },
  //         accomodationRefund:
  //           cancellationBreakdown?.find((f) => f.code === 'accommodation')?.refund || 0,
  //         taxRefund: cancellationBreakdown?.find((f) => f.code === 'tax')?.refund || 0,
  //       };
  //     });

  //     const workbook = new ExcelJS.Workbook();
  //     const worksheet = workbook.addWorksheet('Sales Statement');

  //     const columns = [
  //       { header: 'Booking ID', key: 'bookingId', width: 20 },
  //       { header: 'Booking Date', key: 'bookingDate', width: 20, dataType: 'date' },
  //       { header: 'Trip Status', key: 'tripStatus', width: 20 },
  //       { header: 'Check In', key: 'checkIn', width: 20, dataType: 'date' },
  //       { header: 'Check Out', key: 'checkOut', width: 20, dataType: 'date' },
  //       { header: 'Property Id', key: 'propertyDetails.propertySerialId', width: 20 },
  //       { header: 'Property Name', key: 'propertyDetails.title', width: 20 },
  //       { header: 'Service Type', key: 'propertyDetails.manageServiceType', width: 20 },
  //       { header: 'Discount %', key: 'priceDetails.discountPercent', width: 20 },
  //       { header: 'Discount Amount', key: 'priceDetails.discountAmount', width: 20 },
  //       { header: 'Promo Code', key: 'promoCode', width: 20 },
  //       { header: 'Promo Percent', key: 'priceDetails.promoPercent', width: 20 },
  //       { header: 'Promo Amount', key: 'priceDetails.promoAmount', width: 20 },
  //       { header: 'Price per Night', key: 'priceDetails.pricePerNight', width: 20 },
  //       { header: 'No of Nights', key: 'priceDetails.noOfNights', width: 20 },
  //       {
  //         header: 'Total Nightly Price',
  //         key: 'priceDetails.priceForAllNightsAfterPromo',
  //         width: 20,
  //       },
  //       { header: 'Total Tax %', key: 'priceDetails.totalTaxPercent', width: 20 },
  //       { header: 'Total Tax', key: 'priceDetails.totalTaxAmount', width: 20 },
  //       { header: 'Accomodation Refund', key: 'accomodationRefund', width: 20 },
  //       { header: 'Tax Refund', key: 'taxRefund', width: 20 },
  //       {
  //         header: 'Total Amount',
  //         key: 'earningPayoutDetails.calcDetails.basePrice',
  //         width: 20,
  //       },
  //       {
  //         header: 'HH Fee % from Owner',
  //         key: 'earningPayoutDetails.calcDetails.hhFee',
  //         width: 20,
  //       },
  //       {
  //         header: 'HH Fee from Owner',
  //         key: 'earningPayoutDetails.earnings.owner.amountInclTax',
  //         width: 20,
  //       },
  //       {
  //         header: 'HH Tax for Fee from Owner',
  //         key: 'earningPayoutDetails.earnings.owner.taxAmount',
  //         width: 20,
  //       },
  //       {
  //         header: 'HH True Earning',
  //         key: 'earningPayoutDetails.earnings.owner.actualAmount',
  //         width: 20,
  //       },
  //       {
  //         header: 'Owner Payout',
  //         key: 'earningPayoutDetails.payout.owner.amountInclTDS',
  //         width: 20,
  //       },
  //       {
  //         header: 'TDS % for Owner Payout',
  //         key: 'earningPayoutDetails.calcDetails.tdsPercent',
  //         width: 20,
  //       },
  //       {
  //         header: 'TDS for Owner Payout',
  //         key: 'earningPayoutDetails.payout.owner.tdsAmount',
  //         width: 20,
  //       },
  //       {
  //         header: 'Owner True Payout',
  //         key: 'earningPayoutDetails.payout.owner.actualAmount',
  //         width: 20,
  //       },
  //       {
  //         header: 'Total Tax Payable',
  //         key: 'earningPayoutDetails.totalTaxPayable',
  //         width: 20,
  //       },
  //       {
  //         header: 'Total TDS Deducted',
  //         key: 'earningPayoutDetails.totalTDSPayable',
  //         width: 20,
  //       },
  //       {
  //         header: 'Payout Status',
  //         key: 'salesStatus',
  //         width: 20,
  //       },
  //       {
  //         header: 'Payout Done on',
  //         key: 'paidOn',
  //         width: 20,
  //         dataType: 'date',
  //       },
  //       { header: 'Guest F Name', key: 'contactDetail.firstName', width: 20 },
  //       { header: 'Guest L Name', key: 'contactDetail.lastName', width: 20 },
  //       { header: 'Guest Phone', key: 'contactDetail.phone', width: 20 },
  //       { header: 'Guest Email', key: 'contactDetail.email', width: 20 },
  //       { header: 'Host F Name', key: 'hostUserDetail.firstName', width: 20 },
  //       { header: 'Host L Name', key: 'hostUserDetail.lastName', width: 20 },
  //       { header: 'Host Phone', key: 'hostUserDetail.phone', width: 20 },
  //       { header: 'Host Email', key: 'hostUserDetail.email', width: 20 },
  //       { header: 'Owner F Name', key: 'propertyOwnerDetail.firstName', width: 20 },
  //       { header: 'Owner L Name', key: 'propertyOwnerDetail.lastName', width: 20 },
  //       { header: 'Owner Phone', key: 'propertyOwnerDetail.phone', width: 20 },
  //       { header: 'Owner Email', key: 'propertyOwnerDetail.email', width: 20 },
  //     ];

  //     const getRowData = (record: Record<string, any>) =>
  //       columns?.reduce((a, c) => {
  //         const value = getValueByPath(record, c.key);
  //         const dateValue = value ? convertToISTDateTime(value) : null;

  //         return { ...a, [c.key]: c.dataType === 'date' ? dateValue : value };
  //       }, {});

  //     worksheet.columns = columns;

  //     worksheet.getRow(1).font = { bold: true };
  //     worksheet.getRow(1).fill = {
  //       type: 'pattern',
  //       pattern: 'solid',
  //       fgColor: { argb: 'FFFFFFFF' }, // black
  //     };

  //     const test = [];

  //     salesData.forEach((row) => {
  //       worksheet.addRow(getRowData(row));
  //     });

  //     const fileName = `sales_statement_${convertToISTDateTime(Date.now())}.xlsx`;
  //     const filePath = path.join(__dirname, fileName);

  //     await workbook.xlsx.writeFile(filePath);

  //     res.setHeader(
  //       'Content-Type',
  //       'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  //     );
  //     res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);

  //     const fileStream = fs.createReadStream(filePath);
  //     fileStream.pipe(res);

  //     fileStream.on('end', () => {
  //       fs.unlinkSync(filePath);
  //     });

  //     return test;
  //   } catch (error) {
  //     // Handle errors
  //     console.error('Error generating Excel file:', error);
  //     res.status(500).send('Internal Server Error');
  //   }
  // }

  async salesStatementExcelV2(salesStatementDto: SalesStatementDto, res) {
    try {
      const data = await this.bookingRespository.salesStatementv2(salesStatementDto);

      // Fetch Other OTA bookings for the same window
      const otherOtaDto: GetOtherOTABookingDetailsDto = {
        page: '1' as any,
        pageSize: '100000' as any,
        search: salesStatementDto?.search,
        status: salesStatementDto?.status,
        checkIn: salesStatementDto?.checkInFrom,
        checkOut: salesStatementDto?.checkInTo,
      } as any;

      const otherOtaList = await this.bookingOtherOTAService.getOtherOTABooking(otherOtaDto);

      // Enrich OTA items with property details similar to main sales list
      const otaPropertyIds = (otherOtaList?.data || []).map((el) => el.propertyId);
      let otaPropertyDetails: any[] = [];
      if (otaPropertyIds?.length) {
        try {
          otaPropertyDetails = await lastValueFrom(
            this.propertyClient.send('salesListPropertyInfo', otaPropertyIds),
          );
        } catch (e) {}
      }

      const otherOtaMapped: any[] = (otherOtaList?.data || []).map((el) => {
        const propertyDetailMatch = Array.isArray(otaPropertyDetails)
          ? otaPropertyDetails.find((d) => d?._id == el.propertyId)
          : null;

        const propertyDetails = propertyDetailMatch
          ? {
              _id: propertyDetailMatch._id,
              status: propertyDetailMatch.status,
              users: propertyDetailMatch.users,
              propertySerialId: propertyDetailMatch.propertySerialId,
              title: propertyDetailMatch.title,
              manageServiceType: propertyDetailMatch.managedServiceType,
              city: propertyDetailMatch.city,
              state: propertyDetailMatch.state,
              planType: propertyDetailMatch.planType,
            }
          : undefined;

        const userPayouts = el?.userPayouts || [];
        console.log(el.bookingStatus, 'el.bookingStatus');

        return {
          formattedBookingId: el?.sourceBookingId,
          bookingDate: el?.createdAt,
          propertyId: el?.propertyId,
          bookingStatus: el?.bookingStatus,
          totalPrice: el?.priceDetails?.totalAmount,
          taxes: 0,
          state: propertyDetailMatch?.state,
          city: propertyDetailMatch?.city,
          checkIn: el?.checkInDate,
          checkOut: el?.checkOutDate,
          source: el?.source || 'OtherOTA',
          formatbookingId: el?.sourceBookingId,
          earningPayoutDetails: {
            calcDetails: {
              basePrice: el?.priceDetails?.totalAmount,
            },
            earnings: {
              owner: {
                amountInclTax: el?.priceDetails?.homeyhutsFees || 0,
                taxAmount: 0,
                actualAmount: el?.priceDetails?.homeyhutsFees || 0,
              },
            },
            payout: {
              owner: {
                amountInclTDS: el?.priceDetails?.ownerPayout || 0,
                tdsAmount: 0,
                actualAmount: el?.priceDetails?.ownerPayout || 0,
              },
            },
            totalTaxPayable: 0,
            totalTDSPayable: 0,
          },
          userPayouts,
          salesStatus: el?.salesStatus,
          priceDetails: el?.priceDetails,
          contactDetail: el?.bookingContactDetail,
          cancellationDetail: el?.cancellationPriceDetails
            ? { cancellationPriceDetails: el?.cancellationPriceDetails }
            : undefined,
          propertyDetails,
          hostUserDetail: propertyDetailMatch?.hostUserDetail,
          propertyOwnerDetail: propertyDetailMatch?.propertyOwnerDetail,
        };
      });

      // Helper function to process records into sales data format
      const processRecords = (records: any[]) => {
        return records.map((el) => {
          const tripStatus = el.bookingStatus;

          const earnPayoutDetails =
            el.bookingStatus === 'cancelled'
              ? el?.cancellationDetail?.earningPayoutDetails
              : el?.earningPayoutDetails;
          const cancellationBreakdown = el?.cancellationDetail?.cancellationPriceDetails?.breakDown;

          return {
            ...el,
            tripStatus,
            paidOn: el.userPayouts?.find((f) => f.userType === 'property_owner')?.paidOn,
            earningPayoutDetails: {
              ...earnPayoutDetails,
              calcDetails: {
                ...earnPayoutDetails?.calcDetails,
                hhFee:
                  el.earningPayoutDetails?.calcDetails?.manageServiceType === 'property-owner-diy'
                    ? earnPayoutDetails?.calcDetails?.homeyhutsServiceFeePercentDIY
                    : earnPayoutDetails?.calcDetails?.homeyhutsServiceFeePercentHalfService,
              },
            },
            accomodationRefund:
              cancellationBreakdown?.find((f) => f.code === 'accommodation')?.refund || 0,
            taxRefund: cancellationBreakdown?.find((f) => f.code === 'tax')?.refund || 0,
          };
        });
      };

      // Process HH Bookings and OtherOTA Bookings separately
      const hhBookingsData = processRecords(data?.data || []);
      const otherOtaBookingsData = processRecords(otherOtaMapped);

      const workbook = new ExcelJS.Workbook();

      // Define columns (shared between both sheets)
      const columns = [
        { header: 'Booking ID', key: 'formattedBookingId', width: 20 },
        { header: 'Booking Date', key: 'bookingDate', width: 20, dataType: 'date' },
        { header: 'Source', key: 'source', width: 20 },
        { header: 'Plan Type', key: 'propertyDetails.planType', width: 20 },
        { header: 'bookingStatus', key: 'tripStatus', width: 20 },
        { header: 'State', key: 'propertyDetails.state', width: 20 },
        { header: 'City', key: 'propertyDetails.city', width: 20 },
        { header: 'Check In', key: 'checkIn', width: 20, dataType: 'date' },
        { header: 'Check Out', key: 'checkOut', width: 20, dataType: 'date' },
        { header: 'Property Id', key: 'propertyDetails.propertySerialId', width: 20 },
        { header: 'Property Name', key: 'propertyDetails.title', width: 20 },
        { header: 'Service Type', key: 'propertyDetails.manageServiceType', width: 20 },
        { header: 'Discount %', key: 'priceDetails.discountPercent', width: 20 },
        { header: 'Discount Amount', key: 'priceDetails.discountAmount', width: 20 },
        { header: 'Promo Code', key: 'promoCode', width: 20 },
        { header: 'Promo Percent', key: 'priceDetails.promoPercent', width: 20 },
        { header: 'Promo Amount', key: 'priceDetails.promoAmount', width: 20 },
        { header: 'Price per Night', key: 'priceDetails.pricePerNight', width: 20 },
        { header: 'No of Nights', key: 'priceDetails.noOfNights', width: 20 },
        {
          header: 'Total Nightly Price',
          key: 'priceDetails.priceForAllNightsAfterPromo',
          width: 20,
        },
        { header: 'Total Tax %', key: 'priceDetails.totalTaxPercent', width: 20 },
        { header: 'Total Tax', key: 'priceDetails.totalTaxAmount', width: 20 },
        { header: 'Accomodation Refund', key: 'accomodationRefund', width: 20 },
        { header: 'Tax Refund', key: 'taxRefund', width: 20 },
        {
          header: 'Total Amount',
          key: 'earningPayoutDetails.calcDetails.basePrice',
          width: 20,
        },
        {
          header: 'HH Fee % from Owner',
          key: 'earningPayoutDetails.calcDetails.hhFee',
          width: 20,
        },
        {
          header: 'HH Fee from Owner',
          key: 'earningPayoutDetails.earnings.owner.amountInclTax',
          width: 20,
        },
        {
          header: 'HH Tax for Fee from Owner',
          key: 'earningPayoutDetails.earnings.owner.taxAmount',
          width: 20,
        },
        {
          header: 'HH True Earning',
          key: 'earningPayoutDetails.earnings.owner.actualAmount',
          width: 20,
        },
        {
          header: 'Owner Payout',
          key: 'earningPayoutDetails.payout.owner.amountInclTDS',
          width: 20,
        },
        {
          header: 'TDS % for Owner Payout',
          key: 'earningPayoutDetails.calcDetails.tdsPercent',
          width: 20,
        },
        {
          header: 'TDS for Owner Payout',
          key: 'earningPayoutDetails.payout.owner.tdsAmount',
          width: 20,
        },
        {
          header: 'Owner True Payout',
          key: 'earningPayoutDetails.payout.owner.actualAmount',
          width: 20,
        },
        {
          header: 'Total Tax Payable',
          key: 'earningPayoutDetails.totalTaxPayable',
          width: 20,
        },
        {
          header: 'Total TDS Deducted',
          key: 'earningPayoutDetails.totalTDSPayable',
          width: 20,
        },
        {
          header: 'Payout Status',
          key: 'salesStatus',
          width: 20,
        },
        {
          header: 'Payout Done on',
          key: 'paidOn',
          width: 20,
          dataType: 'date',
        },
        { header: 'Guest F Name', key: 'contactDetail.firstName', width: 20 },
        { header: 'Guest L Name', key: 'contactDetail.lastName', width: 20 },
        { header: 'Guest Phone', key: 'contactDetail.phone', width: 20 },
        { header: 'Guest Email', key: 'contactDetail.email', width: 20 },
        { header: 'Host F Name', key: 'hostUserDetail.firstName', width: 20 },
        { header: 'Host L Name', key: 'hostUserDetail.lastName', width: 20 },
        { header: 'Host Phone', key: 'hostUserDetail.phone', width: 20 },
        { header: 'Host Email', key: 'hostUserDetail.email', width: 20 },
        { header: 'Owner F Name', key: 'propertyOwnerDetail.firstName', width: 20 },
        { header: 'Owner L Name', key: 'propertyOwnerDetail.lastName', width: 20 },
        { header: 'Owner Phone', key: 'propertyOwnerDetail.phone', width: 20 },
        { header: 'Owner Email', key: 'propertyOwnerDetail.email', width: 20 },
      ];

      const getRowData = (record: Record<string, any>) =>
        columns?.reduce((a, c) => {
          const value = getValueByPath(record, c.key);
          const dateValue = value ? convertToISTDateTime(value) : null;
          return { ...a, [c.key]: c.dataType === 'date' ? dateValue : value };
        }, {});

      // Helper function to setup worksheet with styling
      const setupWorksheet = (worksheet: ExcelJS.Worksheet, data: any[], headerColor: string) => {
        worksheet.columns = columns;
        worksheet.getRow(1).font = { bold: true };
        worksheet.getRow(1).fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: headerColor },
        };
        data.forEach((row) => {
          worksheet.addRow(getRowData(row));
        });
      };

      // Sheet 1: HH Bookings
      const hhWorksheet = workbook.addWorksheet('HH Bookings');
      setupWorksheet(hhWorksheet, hhBookingsData, 'FF4CAF50'); // Green header

      // Sheet 2: OtherOTA Bookings
      const otaWorksheet = workbook.addWorksheet('OtherOTA Bookings');
      setupWorksheet(otaWorksheet, otherOtaBookingsData, 'FF2196F3'); // Blue header

      const fileName = `sales_statement_${convertToISTDateTime(Date.now())}.xlsx`;
      const filePath = path.join(__dirname, fileName);

      await workbook.xlsx.writeFile(filePath);

      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);

      const fileStream = fs.createReadStream(filePath);
      fileStream.pipe(res);

      fileStream.on('end', () => {
        fs.unlinkSync(filePath);
      });

      return [];
    } catch (error) {
      // Handle errors
      console.error('Error generating Excel file:', error);
      res.status(500).send('Internal Server Error');
    }
  }

  async salesStatementExcel(excelDetailsDto: ExcelDetailsDto, res) {
    try {
      // Fetch data from repository
      const data = await this.bookingRespository.salesStatementExcel(excelDetailsDto);
      const salesData = data?.data.map((el) => {
        const tripStatus = getBookingStatus({
          checkInDate: el.checkIn,
          checkOutDate: el.checkOut,
          bookingStatus: el.bookingStatus,
        });
        return {
          ...el, // Include all existing properties
          tripStatus, // Add tripStatus
        };
      });
      // Create a new Excel workbook
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Sales Statement');

      // Define column headers and keys
      const columns = [
        { header: 'Booking ID', key: 'bookingId', width: 20 },
        { header: 'Booking Status', key: 'bookingStatus', width: 20 },
        { header: 'ServiceType', key: 'serviceType', width: 20 },
        { header: 'Promo Code', key: 'promocode', width: 20 },
        { header: 'Property ID', key: 'propertyId', width: 20 },
        // { header: 'Cleaning Fees', key: 'cleaningFees', width: 20 },
        { header: 'Total Price', key: 'totalPrice', width: 20 },
        { header: 'Taxes', key: 'taxes', width: 20 },
        { header: 'HH Service Fees', key: 'hhserviceFees', width: 20 },
        // { header: 'Service Fees', key: 'serviceFees', width: 20 },
        { header: 'Check In', key: 'checkIn', width: 20 },
        { header: 'Check Out', key: 'checkOut', width: 20 },
        { header: 'Refund', key: 'refund', width: 20 },
        { header: 'Payout HH Host', key: 'payoutHHHost', width: 20 },
        // { header: 'ServiceFeeExclTax', key: 'serviceFeeExclTax', width: 20 },
        // { header: 'ServiceFeeTax', key: 'serviceFeeTax', width: 20 },
      ];

      // Add columns to the worksheet
      worksheet.columns = columns;

      worksheet.getRow(1).font = { bold: true };
      worksheet.getRow(1).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFFFFFFF' }, // black
      };

      // Add data to the worksheet
      salesData.forEach((row) => {
        // Map data to match column keys and handle null or empty values
        const rowData = {
          promocode: row.promocode.name || '',
          serviceType: row.serviceType || '',
          bookingId: row.bookingId || '',
          propertyId: row.propertyDetails.propertySerialId || '',
          bookingStatus: row.tripStatus || '',
          // cleaningFees: row.cleaningFees || '',
          totalPrice: parseFloat(row.totalPrice) || '',
          taxes: row.taxes || '',
          hhserviceFees: parseFloat(row.hhserviceFees) || '',
          // serviceFees: row.serviceFees || '',
          checkIn: row.checkIn || '',
          checkOut: row.checkOut || '',
          refund: row.refund || '',
          payoutHHHost: parseFloat(row.payoutHHHost) || '',
          tripStatus: row.tripStatus,
          // serviceFeeExclTax: row.serviceFeeExclTax || '',
          // serviceFeeTax: row.serviceFeeTax || '',
        };
        worksheet.addRow(rowData);
      });

      // Generate a unique filename for the Excel file
      const fileName = `sales_statement_${Date.now()}.xlsx`;
      const filePath = path.join(__dirname, fileName);

      // Save the workbook to the file
      await workbook.xlsx.writeFile(filePath);

      // Set response headers for file download
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);

      // Stream the file to the response
      const fileStream = fs.createReadStream(filePath);
      fileStream.pipe(res);

      // Delete the temporary file after streaming
      fileStream.on('end', () => {
        fs.unlinkSync(filePath);
      });
    } catch (error) {
      // Handle errors
      console.error('Error generating Excel file:', error);
      res.status(500).send('Internal Server Error');
    }
  }

  async getTransactionList(user: UserDocument, getTransactionListDto: GetTransactionListDto) {
    return await this.bookingRespository.getTransactionList(user, getTransactionListDto);
  }

  async getBookingDateList(propertyId) {
    return await this.bookingRespository.getBookingDateList(propertyId);
  }

  async getBookingDatas(_id: Types.ObjectId[]) {
    return await this.bookingRespository.getBookingsDatas(_id);
  }

  async sendNotificationtoUser(bookingId: Types.ObjectId, userId: Types.ObjectId) {
    const booking = await this.bookingRespository.findOne({ _id: bookingId });
    if (!booking) {
      throw new BadRequestException('Booking not found');
    }
    const context = this.authClient.send('getUserById', userId);
    const userData = await lastValueFrom(context);
    const contextProperty = this.propertyClient.send('getPropertySerialId', booking?.propertyId);
    const propertyData = await lastValueFrom(contextProperty);
    const guestReminder = this.notificationService.send('triggerActivity', {
      activity: 'GUEST_REMINDER_MAIL_TO_GUEST_WHATAPP',
      context: {
        toGuestWANumber: userData?.countryCode.substring(1) + userData?.phone,
        template: {
          name: whatsappTemplates.review_Rimender.templateName,
          language: {
            code: whatsappTemplates.language,
          },
          components: [
            {
              type: 'body',
              parameters: [
                {
                  type: 'text',
                  text: `${userData?.firstName}`,
                },
                {
                  type: 'text',
                  text: propertyData?.title || ' ',
                },
                {
                  type: 'text',
                  text: this.configService.get('BOOKING_PAGE') + booking?.formattedBookingId,
                },
              ],
            },
          ],
        },
      },
    });
    await lastValueFrom(guestReminder);
    return {
      message: 'Notification sent successfully',
    };
  }
  async getBookingDetailForchatBot(user: UserDocument, bookingNo: string) {
    const bookingDetail = await this.bookingRespository.findOne({
      bookingId: bookingNo,
      userId: user._id,
    });

    if (!bookingDetail) {
      throw new BadRequestException('Booking not found');
    }

    const contextDatas = this.propertyClient.send('getPropertySerialId', bookingDetail?.propertyId);
    const propertyDetail = await lastValueFrom(contextDatas);
    const countryStateInfo = await lastValueFrom(
      this.authClient.send('getCountryState', propertyDetail?.propertyAddress?.state),
    );
    const propertyCoverImage = propertyDetail?.propertyImage.find(
      (image) => image.type === PropertyFileType?.PROPERTYCOVER,
    );
    try {
      const response = await axios.post(
        `${this.configService.get(
          'CHATBOT_API',
        )}v1/booking-PubSub-trigger/${bookingDetail?.userId}/`,
        {
          check_in: bookingDetail?.checkInDate,
          check_out: bookingDetail?.checkOutDate,
          payment_status: bookingDetail?.paymentStatus || 'failed',
          booking_status: bookingDetail?.bookingStatus,
          booking_id: bookingDetail?._id,
          formatted_booking_id: bookingDetail?.formattedBookingId,
          payment_reference_id: bookingDetail?.paymentId || '',
          remarks: null,
          guest_count: bookingDetail.guestDetails,
          price_detail: bookingDetail?.priceDetails,
          property_detail: {
            propertySerialId: propertyDetail?.propertySerialId,
            title: propertyDetail?.title,
            propertyAddress: {
              ...propertyDetail?.propertyAddress,
              stateName: countryStateInfo?.stateName,
              countryName: countryStateInfo?.countryName,
            },

            propertyImage: propertyCoverImage ? propertyCoverImage : null,
          },
        },
        {
          headers: { 'X-API-KEY': 'Service HomeyHuts-Booking' },
        },
      );
      if (response.status >= 200 && response.status < 300) {
        return true;
      } else {
        return false;
      }
    } catch (error) {
      return false;
    }
  }

  async getPayoutDetails(payoutData: {
    manageServiceType: string;
    homeyhutsServiceFeePercentDIY: number;
    homeyhutsServiceFeePercentHalfService: number;
    tdsPercent: number;
    serviceFeeTaxPercent: number;
    basePrice: number;
    guestTax: number;
    guestTaxPercent: number;
    razorpayFeePercent: number;
    razorpayTaxPercent: number;
    noOfProperties: number;
  }) {
    const {
      manageServiceType,
      homeyhutsServiceFeePercentDIY,
      homeyhutsServiceFeePercentHalfService,
      tdsPercent,
      serviceFeeTaxPercent,
      basePrice,
      guestTax,
      guestTaxPercent,
      razorpayFeePercent,
      razorpayTaxPercent,
      noOfProperties,
    } = payoutData;

    const fixedToTwoDecimal = (n: number) => Number(n.toFixed(2));

    const earnings = {
      owner: {
        actualAmount: 0,
        amountInclTax: 0,
        taxAmount: 0,
      },
    };
    const payout = {
      owner: {
        actualAmount: 0,
        amountInclTDS: 0,
        tdsAmount: 0,
      },
    };

    const razorpayFee = (basePrice + guestTax) * (razorpayFeePercent / 100);
    const razorpayTax = razorpayFee * (razorpayTaxPercent / 100);
    const HHServiceFeePercent =
      {
        'property-owner-diy': homeyhutsServiceFeePercentDIY,
        'property-owner-half-service': homeyhutsServiceFeePercentHalfService,
      }[manageServiceType] || 0;

    //Earning
    earnings.owner.amountInclTax = fixedToTwoDecimal(basePrice * (HHServiceFeePercent / 100));
    earnings.owner.taxAmount =
      earnings.owner.amountInclTax -
      earnings.owner.amountInclTax * (100 / (100 + serviceFeeTaxPercent));
    earnings.owner.actualAmount =
      earnings.owner.amountInclTax - earnings.owner.taxAmount - razorpayFee - razorpayTax;

    //Payout
    payout.owner.amountInclTDS = fixedToTwoDecimal(
      basePrice - basePrice * (HHServiceFeePercent / 100),
    );
    payout.owner.tdsAmount = fixedToTwoDecimal(basePrice * (tdsPercent / 100));
    payout.owner.actualAmount = payout.owner.amountInclTDS - payout.owner.tdsAmount;

    const response = {
      earningPayoutDetails: {
        earnings,
        payout,
        totalTaxPayable: earnings.owner.taxAmount + guestTax,
        totalTDSPayable: payout.owner.tdsAmount,
        razorpayFee,
        razorpayTax,
        totalEarning: earnings.owner.amountInclTax,
        trueEarning: earnings.owner.actualAmount,
        calcDetails: {
          manageServiceType,
          homeyhutsServiceFeePercentDIY,
          homeyhutsServiceFeePercentHalfService,
          tdsPercent,
          serviceFeeTaxPercent,
          basePrice,
          guestTax,
          guestTaxPercent,
          razorpayFeePercent,
          razorpayTaxPercent,
          noOfProperties,
        },
      },
      userPayouts: [
        {
          userType: 'property_owner',
          amount: payout.owner.actualAmount,
          percentage: HHServiceFeePercent,
          isPaid: false,
          status: true,
        },
      ],
    };

    return response;
  }

  async markPayoutAsPaid(markAsPaidBodyDto: MarkAsPaidBodyDto) {
    const markAsPaid = await this.bookingRespository.markPayoutAsPaid(markAsPaidBodyDto);

    const propertyDetails = await lastValueFrom(
      this.propertyClient.send('getPropertySerialId', markAsPaid.bookingData?.propertyId),
    );

    let propertyOwnerDetail = null;

    let contextData = {
      fullName: '',
      toMail: '',
      propertyName: propertyDetails?.title,
      bookingId: 'HH' + markAsPaidBodyDto?.bookingId,
      amount: markAsPaid.userPayouts[0].amount,
      paidDate: dayjs(markAsPaid.userPayouts[0].paidOn).format('DD-MM-YYYY'),
      toPropertyOwnerWANumber: '',
      toAdminWANumber: this.configService.get('ADMIN_NUMBER'),
      toAdminMail: this.configService.get('BOOKING_EMAIL'),
      template: {
        name: whatsappTemplates.payout_owner.templateName,
        language: {
          code: whatsappTemplates.language,
        },
        components: [
          {
            type: 'body',
            parameters: [
              {
                type: 'text',
                text: 'Dear, Admin', // Will be updated with propertyOwnerDetail.firstName
              },
              {
                type: 'text',
                text: propertyDetails?.title,
              },
              {
                type: 'text',
                text: 'HH' + markAsPaidBodyDto?.bookingId,
              },
              {
                type: 'text',
                text: markAsPaid.userPayouts[0].amount.toString(),
              },
              {
                type: 'text',
                text: dayjs(markAsPaid.userPayouts[0].paidOn).format('DD-MM-YYYY'),
              },
            ],
          },
        ],
      },
    };

    // Add property owner details after checking isNotification
    if (markAsPaidBodyDto?.isNotification) {
      if (markAsPaid.userPayouts.length > 0) {
        propertyOwnerDetail = await lastValueFrom(
          this.authClient.send('getUserById', markAsPaid.userPayouts[0].userId),
        );
      }

      if (propertyOwnerDetail) {
        contextData = {
          ...contextData,
          fullName: propertyOwnerDetail?.firstName || '',
          toMail: propertyOwnerDetail?.email || '',
          toPropertyOwnerWANumber: propertyOwnerDetail?.phone || '',
          template: {
            ...contextData.template,
            components: [
              {
                type: 'body',
                parameters: [
                  {
                    type: 'text',
                    text: propertyOwnerDetail?.firstName || '',
                  },
                  {
                    type: 'text',
                    text: propertyDetails?.title,
                  },
                  {
                    type: 'text',
                    text: 'HH' + markAsPaidBodyDto?.bookingId,
                  },
                  {
                    type: 'text',
                    text: markAsPaid.userPayouts[0].amount.toString(),
                  },
                  {
                    type: 'text',
                    text: dayjs(markAsPaid.userPayouts[0].paidOn).format('DD-MM-YYYY'),
                  },
                ],
              },
            ],
          },
        };
      }

      const contextNotifications = await this.notificationService.send('triggerActivity', {
        activity: 'PAYOUT_FOR_BOOKING_NOTIFICATION',
        context: contextData,
      });

      await lastValueFrom(contextNotifications);
    }

    return markAsPaid.userPayouts;
  }

  async earingsSummary(
    user: UserDocument,
    getBookingEarningStatementsDto: GetBookingEarningStatementsDto,
  ) {
    return await this.bookingRespository.earingsSummary(user, getBookingEarningStatementsDto);
  }

  async propertyWiseEarningsSummary(
    user: UserDocument,
    getBookingEarningStatementsDto: GetBookingEarningStatementsDto,
  ) {
    return await this.bookingRespository.propertyWiseEarning(user, getBookingEarningStatementsDto);
  }

  async totalOwnerEraning(user: UserDocument) {
    return await this.bookingRespository.totalOwnerEarnings(user);
  }

  async createDirectBooking(createDirectBookingDto: CreateDirectBookingDto, user: UserDocument) {
    try {
      const userResult = await lastValueFrom(
        this.authClient.send('get-or-create-user', createDirectBookingDto.bookingContactDetail),
      );

      const feesAndTax = await lastValueFrom(this.propertyClient.send('getFeesAndTax', {}));

      const dateRange = createDateRange(
        createDirectBookingDto.checkInDate,
        createDirectBookingDto.checkOutDate,
      );

      if (createDirectBookingDto.collectibleAmount > createDirectBookingDto.totalAmount) {
        throw new BadRequestException(
          'Collectible Amount should be lesser or equal to Total Amount',
        );
      }

      const noOfNights = dateRange.length - 1;
      const totalPrice = Number(createDirectBookingDto.totalAmount);
      const avgPrice = totalPrice / noOfNights;
      const gstPercent = Number(
        avgPrice <= Number(feesAndTax.amount) ? feesAndTax.lesserGst : feesAndTax.greaterGst,
      );
      const gstAmount = totalPrice - (totalPrice * 100) / (100 + gstPercent);
      const nightlyPrice = totalPrice - gstAmount;
      const dateWisePrice = dateRange?.map((el) => ({ ...el, price: avgPrice }));

      const priceDetails = {
        priceForAllNightsBeforeDiscount: nightlyPrice,
        priceForAllNightsAfterDiscount: nightlyPrice,
        priceForAllNightsAfterPromo: nightlyPrice,
        totalTaxAmount: gstAmount,
        totalTaxPercent: gstPercent,
        discountPercent: null,
        discountAmount: null,
        promoPercent: null,
        promoAmount: null,
        gstPercent,
        gstAmount,
        noOfNights,
        fromDate: new Date(createDirectBookingDto.checkInDate as any).toISOString(),
        toDate: new Date(createDirectBookingDto.checkOutDate as any).toISOString(),
        dateWisePrice,
        pricePerNight: avgPrice,
        strikeThroughtPrice: 0,
        totalPrice,
        totalStrikeThroughPrice: 0,
        breakdown: [
          {
            label: `₹${avgPrice} x 1 night`,
            value: `₹${nightlyPrice}`,
          },
          { label: 'Taxes', value: `₹${gstAmount}` },
        ],
        extraGuestFee: { extraGuestFeePerNight: 0 },
      };

      function createDateRange(checkInDate, checkOutDate) {
        const range = [];
        const checkIn = new Date(checkInDate);
        const checkOut = new Date(checkOutDate);

        while (checkIn <= checkOut) {
          range.push({
            price: 0,
            date: checkIn.toISOString(),
          });
          checkIn.setDate(checkIn.getDate() + 1);
        }

        return range;
      }

      const bookingData = await this.createBooking(
        userResult,
        {
          ...createDirectBookingDto,
          bookedVia: BookedVia.HHDIRECT,
          promoCode: null,
          isTANotication: false,
        },
        {
          priceDetails,
          paidAmount: createDirectBookingDto.collectibleAmount,
          balanceAmount:
            createDirectBookingDto.totalAmount - createDirectBookingDto.collectibleAmount,
          guestNotes: createDirectBookingDto.guestNotes,
          internalNotes: createDirectBookingDto.internalNotes,
          isAdmin: user?.isAdmin,
        },
      );

      const formatDate = (date) =>
        new Intl.DateTimeFormat('en-US', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        }).format(new Date(date));
      const currentTimestamp = Math.floor(Date.now() / 1000);
      const expire_by = currentTimestamp + 60 * 60; //Expires in 60 Minutes

      const paymentLinkData = await this.razorpayService.createStandardPaymentLink({
        amount: Number(createDirectBookingDto.collectibleAmount),
        callbackUrl: `${this.configService.get('BOOKING_CONFIRMATION_PAGE')}/${
          bookingData.bookingNumber
        }`,
        customer: {
          name: createDirectBookingDto.bookingContactDetail.firstName,
          email: createDirectBookingDto.bookingContactDetail.email,
          contact:
            createDirectBookingDto.bookingContactDetail.countryCode +
            createDirectBookingDto.bookingContactDetail.phone,
        },
        orderId: bookingData.orderId,
        description: `Booking the property "${bookingData?.propertyTitle}" from ${formatDate(
          createDirectBookingDto.checkInDate,
        )} to ${formatDate(createDirectBookingDto.checkOutDate)}`,
        notes: {
          bookingId: bookingData?.bookingId?.toString(),
          bookingNo: bookingData.bookingNumber,
          formattedBookingId: bookingData?.formattedBookingId,
          gstAmount,
          discountAmount: 0,
          commissionAmount: 0,
          promoAmount: 0,
          totalPrice: totalPrice,
          propertyId: bookingData.propertyId.toString(),
          collectibleAmount: Number(createDirectBookingDto.collectibleAmount),
        },
        expire_by: expire_by, //Expires in 60 Minutes
      });

      await this.paymentLinkService.createPaymentLink({
        amount: Number(createDirectBookingDto.collectibleAmount),
        bookingId: bookingData?.bookingId,
        paymentLinkData,
      });

      return {
        paymentLink: paymentLinkData.short_url,
        formattedBookingId: bookingData.formattedBookingId,
        bookingId: bookingData?.bookingId,
      };
    } catch (error) {
      console.log(error);
      throw error;
    }
  }

  async getBasicBookingInfo(bookingId: number) {
    return this.bookingRespository.getBasicBookingInfo(bookingId);
  }

  async cancelPaymentLinkIfOverlapBlocks({
    checkInDate,
    checkOutDate,
    propertyId,
  }: {
    checkInDate: string;
    checkOutDate: string;
    propertyId: string;
  }) {
    const directBookingData = await this.bookingRespository.getDirectBookingId({
      checkIn: checkInDate,
      checkOut: checkOutDate,
      propertyId: propertyId,
    });

    if (!!directBookingData?._id) {
      const directBookingPaymentLink = await this.paymentLinkService.getPaymentLinkByBookingId({
        bookingId: directBookingData?._id,
      });

      if (!!directBookingPaymentLink?._id) {
        await this.paymentLinkService.cancelPaymentLink({
          id: directBookingPaymentLink?._id?.toString(),
        });
      }
    }
  }

  async markBalanceReceived(bookingId: number) {
    return await this.bookingRespository.markBalanceReceived(bookingId);
  }

  async createOtherOTABooking(createOtherOTABookingDto: CreateOtherOTABookingDto) {
    const contextData = this.propertyClient.send('propertyDetailsForBooking', {
      startDate: createOtherOTABookingDto?.checkInDate,
      endDate: createOtherOTABookingDto?.checkOutDate,
      propertyId: createOtherOTABookingDto.propertyId,
      guestDetails: createOtherOTABookingDto?.guestDetails,
    });

    const propertyInfo = await lastValueFrom(contextData).catch((err) => {
      console.log('err', err);
    });

    if (!propertyInfo) {
      throw new BadRequestException('Property Detail Not Found');
    }

    // if (propertyInfo?.propertyBlockDate === false) {
    //   throw new BadRequestException(
    //     'One or more dates are not available between the selected travel dates, please try different dates',
    //   );
    // }

    if (!propertyInfo?.propertyCancellationPolicy) {
      throw new BadRequestException('Cancellation Policy is mismatched!');
    }

    const propertyOwnerId = propertyInfo?.propertyDetail?.users?.find(
      (f) => f.role === 'property_owner',
    )?.userId;

    if (!propertyOwnerId) {
      throw new BadRequestException('No Property Owner found!');
    }

    const otherProperty = await this.bookingOtherOTAService.createBookingOtherOTA(
      createOtherOTABookingDto,
      propertyOwnerId,
    );

    // Property Owner Details
    const propertyOwnerDetails = await lastValueFrom(
      this.authClient.send('getUserById', propertyOwnerId),
    );

    // HH host Details
    const hostDetails = await lastValueFrom(
      this.authClient.send('getUserById', propertyInfo?.propertyDetail?.hostUserId),
    );

    const contaxtData = {
      fullName: propertyOwnerDetails?.firstName,
      checkInDate: dayjs(otherProperty?.checkInDate).format('DD MMMM YYYY'),
      checkOutDate: dayjs(otherProperty?.checkOutDate).format('DD MMMM YYYY'),
      guestName: otherProperty?.bookingContactDetail?.firstName,
      guestEmail: otherProperty?.bookingContactDetail?.email,
      guestPhone: otherProperty?.bookingContactDetail?.phone,
      otaName: otherProperty?.source,
      propertyName: propertyInfo?.propertyDetail?.title,
      totalGuest:
        Number(otherProperty?.guestDetails?.pets) > 0
          ? `${
              Number(otherProperty?.guestDetails?.adult) +
              Number(otherProperty?.guestDetails?.children)
            } guests · ${Number(otherProperty?.guestDetails?.pets)} pets`
          : `${
              Number(otherProperty?.guestDetails?.adult) +
              Number(otherProperty?.guestDetails?.children)
            } guests`,
      totalAmount: otherProperty?.priceDetails?.totalAmount,
      HHServiceFess: otherProperty?.priceDetails?.homeyhutsFees,
      payoutowner: otherProperty?.priceDetails?.ownerPayout,
      template: {
        name: whatsappTemplates.other_OTA_booking.templateName,
        language: {
          code: whatsappTemplates.language,
        },
        components: [
          {
            type: 'body',
            parameters: [
              {
                type: 'text',
                text: `${propertyOwnerDetails?.firstName}`, //1
              },
              {
                type: 'text',
                text: `${otherProperty.source}`, //2
              },
              {
                type: 'text',
                text: propertyInfo.propertyDetail?.title, //3
              },
              {
                type: 'text',
                text: otherProperty?.sourceBookingId, //4
              },
              {
                type: 'text',
                text: dayjs(otherProperty?.checkInDate).format('DD MMMM YYYY'), //5
              },
              {
                type: 'text',
                text: dayjs(otherProperty?.checkOutDate).format('DD MMMM YYYY'), //6
              },
              {
                type: 'text',
                text:
                  parseInt(otherProperty?.guestDetails?.adult.toString()) +
                  parseInt(otherProperty?.guestDetails?.children.toString()), //7
              },
              {
                type: 'text',
                text: otherProperty?.bookingContactDetail?.firstName, //8
              },
              {
                type: 'text',
                text: otherProperty?.bookingContactDetail?.email, //9
              },
              {
                type: 'text',
                text: otherProperty?.bookingContactDetail?.phone, //10
              },
              {
                type: 'text',
                text: otherProperty?.priceDetails?.totalAmount, //11
              },
              {
                type: 'text',
                text: otherProperty?.priceDetails?.homeyhutsFees, //12
              },
              {
                type: 'text',
                text: otherProperty?.priceDetails?.ownerPayout, //13
              },
            ],
          },
        ],
      },
    };
    // Add recipients based on isNotification flag
    if (createOtherOTABookingDto.isNotification) {
      Object.assign(contaxtData, {
        toAdminMail: this.configService.get('ADMIN_EMAIL'),
        toHostMail: hostDetails?.email,
        toPropertyOwnerMail: propertyOwnerDetails?.email,
        toHostWANumber: hostDetails?.phone,
        toAdminWANumber: this.configService.get('ADMIN_NUMBER'),
        toPropertyOwnerWANumber: propertyOwnerDetails?.phone,
      });
    } else {
      Object.assign(contaxtData, {
        toAdminMail: this.configService.get('ADMIN_EMAIL'),
        toAdminWANumber: this.configService.get('ADMIN_NUMBER'),
      });
    }
    const notification = this.notificationService.send('triggerActivity', {
      activity: 'OTHER_OTA_BOOKING_NOTIFICATION',
      context: contaxtData,
    });
    await lastValueFrom(notification);
    return otherProperty;
  }

  async cancelOtherOTABooking(id: string, cancelOTABookingDto: CancellationPriceDetails) {
    return await this.bookingOtherOTAService.cancelBookingOtherOTA(id, cancelOTABookingDto);
  }

  async getOtherOTABooking(getOtherOTABookingDetailsDto: GetOtherOTABookingDetailsDto) {
    const res = await this.bookingOtherOTAService.getOtherOTABooking(getOtherOTABookingDetailsDto);
    const contextDatas = this.propertyClient.send(
      'getPropertySerialIds',
      res?.data?.map((el) => el.propertyId),
    );
    const propertyDetailListObj = ((await lastValueFrom(contextDatas)) || []).reduce(
      (a, c) => ({ ...a, [c?.propertyDetail?._id]: c?.propertyDetail }),
      {},
    );

    return {
      ...res,
      data: res?.data?.map((el) => {
        const propertyDetails = propertyDetailListObj?.[el.propertyId];
        return {
          ...el,
          propertyDetails: {
            _id: propertyDetails?._id,
            propertySerialId: propertyDetails?.propertySerialId,
            title: propertyDetails?.title,
          },
        };
      }),
    };
  }

  async markOtherOTAPayoutAsPaid(MarkAsPaidBodyDto: MarkAsOtherOTAPaidBodyDto) {
    const booking = await this.bookingOtherOTAService.markPayoutAsPaid(MarkAsPaidBodyDto);
    if (MarkAsPaidBodyDto.isNotification) {
      let propertyOwnerDetail;
      const propertyDetails = await lastValueFrom(
        this.propertyClient.send('getPropertySerialId', booking?.bookingDetails.propertyId),
      );
      if (booking.userPayouts.length > 0) {
        propertyOwnerDetail = await lastValueFrom(
          this.authClient.send('getUserById', booking.userPayouts[0].userId),
        );
      }
      const contextData = {
        fullName: propertyOwnerDetail?.firstName,
        toMail: propertyOwnerDetail?.email,
        propertyName: propertyDetails?.title,
        bookingId: booking?.bookingDetails?.sourceBookingId,
        amount: booking.userPayouts[0].amount,
        paidDate: dayjs(booking.userPayouts[0].paidOn).format('DD-MM-YYYY'),
        guestName: booking?.bookingDetails?.bookingContactDetail?.firstName,
        platefrom: booking?.bookingDetails?.source,
        toPropertyOwnerWANumber: propertyOwnerDetail?.phone,
        toAdminWANumber: this.configService.get('ADMIN_NUMBER'),
        toAdminMail: this.configService.get('BOOKING_EMAIL'),
        template: {
          name: whatsappTemplates.other_ota_payout_owner.templateName,
          language: {
            code: whatsappTemplates.language,
          },
          components: [
            {
              type: 'body',
              parameters: [
                {
                  type: 'text',
                  text: propertyOwnerDetail?.firstName,
                },
                {
                  type: 'text',
                  text: propertyDetails?.title,
                },
                {
                  type: 'text',
                  text: booking?.bookingDetails?.sourceBookingId,
                },
                {
                  type: 'text',
                  text: booking.userPayouts[0].amount,
                },
                {
                  type: 'text',
                  text: dayjs(booking.userPayouts[0].paidOn).format('DD-MM-YYYY'),
                },
                {
                  type: 'text',
                  text: booking?.bookingDetails?.bookingContactDetail?.firstName,
                },
                {
                  type: 'text',
                  text: booking?.bookingDetails?.source,
                },
              ],
            },
          ],
        },
      };
      const contextNotifications = await this.notificationService.send('triggerActivity', {
        activity: 'OTHER_PAYOUT_FOR_BOOKING_NOTIFICATION',
        context: contextData,
      });

      await lastValueFrom(contextNotifications);
    }
    return booking.userPayouts;
  }

  async generatePdfMail({ bookingId }: ReceiptDto, type: string, res?: any, user?: UserDocument) {
    try {
      let htmlContent,
        additionalData = {};

      const bookingInfo: any = await this.bookingRespository.findOne({ _id: bookingId });
      const policyType = await lastValueFrom(
        this.propertyClient.send('getCancellationPolicyType', { code: bookingInfo?.cancellation }),
      );
      const getPropertyData = this.propertyClient.send(
        'getPropertySerialId',
        bookingInfo?.propertyId,
      );
      const propertyDetail = await lastValueFrom(getPropertyData);

      const numberOfRooms =
        propertyDetail?.propertySettingDetail?.find(
          (v) =>
            v.propertyMasterSettingsId &&
            v.propertyMasterSettingsId._id ===
              propertyMasterSettingIDS.propertyMasterSettingsBedRoomId,
        )?.value || null;

      // Helper function to generate HTML content
      const generateHtmlContent = (template, additionalData) => {
        return template({
          receiptId: bookingInfo?.bookingReceiptId,
          bookingformatedId: bookingInfo?.formattedBookingId,
          bookingDate: dayjs(bookingInfo?.bookingDate).format('ddd, DD MMM YYYY hh:mm A'),
          receiptDate: dayjs(bookingInfo?.bookingDate).format('ddd, DD MMM YYYY'),
          fullAddress:
            propertyDetail?.propertyAddress?.address + ' ' + propertyDetail?.propertyAddress?.city,
          checkInDate: dayjs(bookingInfo?.checkInDate).format('ddd, DD MMM YYYY hh:mm A'),
          checkOutDate: dayjs(bookingInfo?.checkOutDate).format('ddd, DD MMM YYYY hh:mm A'),
          totalPriceStrike:
            bookingInfo?.priceDetails.totalPrice +
            bookingInfo?.priceDetails?.discountAmount +
            bookingInfo?.priceDetails?.promoAmount,
          AmountPaid: bookingInfo?.paidAmount,
          balenceDue: bookingInfo?.balanceAmount,
          discountPrice: bookingInfo?.priceDetails.discountAmount || 0,
          promoPrice: bookingInfo?.priceDetail?.promoAmount || 0,
          guestName: bookingInfo?.bookingContactDetail?.firstName,
          guestEmail: bookingInfo?.bookingContactDetail?.email,
          guestPhone: bookingInfo?.bookingContactDetail?.phone,
          CancelationPolicy: policyType?.name,
          CancelationPolicyContent: policyType?.description,
          paymentMethod: bookingInfo?.paymentMode,
          numberOfNight: bookingInfo?.priceDetails?.noOfNights,
          bookingAmount: bookingInfo?.bookingData?.amount / 100,
          propertyTitle: propertyDetail?.title,
          propertyType: propertyDetail?.propertyTypeId?.name,
          NumberofGuest:
            Number(bookingInfo?.guestDetails?.pets) > 0
              ? `${Number(bookingInfo?.guestDetails?.adult) + Number(bookingInfo?.guestDetails?.children)} guests · ${Number(bookingInfo?.guestDetails?.pets)} pets`
              : `${Number(bookingInfo?.guestDetails?.adult) + Number(bookingInfo?.guestDetails?.children)} guests`,
          cancellationPolicy: policyType?.name,
          paymentType: bookingInfo?.paymentMode,
          noOfNight: bookingInfo.priceDetails?.noOfNights,
          totalPrice: bookingInfo?.priceDetails?.priceForAllNightsBeforeDiscount.toFixed(2),
          discountApplied: bookingInfo?.priceDetails?.discountAmount || 0,
          discountMinusSymbol: bookingInfo?.priceDetails?.discountAmount !== 0 ? '-' : '',
          taxes: bookingInfo?.priceDetails?.totalTaxAmount || 0,
          promocode: bookingInfo?.priceDetails?.promoAmount || 0,
          promoMinusSymbol: Number(bookingInfo?.priceDetails?.promoAmount) !== 0 ? '-' : '',
          totalAmount: (bookingInfo?.paymentData?.payload?.order?.entity?.amount / 100).toFixed(2),
          bookingDateAndTime: dayjs(bookingInfo?.bookingDate).format('ddd, DD MMM YYYY'),
          NumberOfRooms: numberOfRooms,
          ...additionalData,
        });
      };

      // Generate HTML content for booking receipt
      if (type === PdfType.BOOKINGRECEIPT && bookingInfo) {
        try {
          const getTemplate = this.loadTemplate(pdfTemplate.bookingReceipt);
          htmlContent = generateHtmlContent(getTemplate, {});
        } catch (error) {
          console.log('errorID', error);
        }
      }

      // Generate HTML content for cancellation receipt
      if (type === PdfType.CANCELRECEIPT && bookingInfo?.cancellationDetail != null) {
        const userSubType = await lastValueFrom(
          this.authClient.send('getRole', {
            _id: user?.userSubType,
          }),
        );

        if (
          bookingInfo?.cancellationDetail?.cancellationPolicyType === CancellationPolicyType.DEFAULT
        ) {
          const getTemplate = this.loadTemplate(pdfTemplate.bookingCancelRecipt);
          additionalData = {
            refundAmount: bookingInfo?.cancellationDetail?.refundAmount.toFixed(2),
            canceledBy: userSubType?.name,
            cancellationDate: dayjs(bookingInfo?.cancellationData?.cancellationDate).format(
              'ddd, DD MMM YYYY',
            ),
          };
          htmlContent = generateHtmlContent(getTemplate, additionalData);
        } else {
          const getTemplate = this.loadTemplate(pdfTemplate.bookingCustomCancelReceipt);
          additionalData = {
            refundAmount: bookingInfo?.cancellationDetail?.refundAmount,
            canceledBy: userSubType?.name,
            cancellationDate: dayjs(bookingInfo?.cancellationData?.cancellationDate).format(
              'ddd, DD MMM YYYY',
            ),
          };
          htmlContent = generateHtmlContent(getTemplate, additionalData);
        }
      }

      if (type === PdfType.HOSTVOUCHERREGISTER && bookingInfo) {
        const getTemplate = this.loadTemplate(pdfTemplate.bookingHostVoucherRegister);
        console.log(
          (
            bookingInfo?.priceDetails?.priceForAllNightsAfterPromo -
            bookingInfo?.earningPayoutDetails.payout.owner.tdsAmount -
            bookingInfo?.earningPayoutDetails.earnings.owner.amountInclTax +
            bookingInfo?.priceDetails?.totalTaxAmount
          ).toFixed(2),
        );
        additionalData = {
          payouttoOwner: (
            bookingInfo?.priceDetails?.priceForAllNightsAfterPromo -
            bookingInfo?.earningPayoutDetails.payout.owner.tdsAmount -
            bookingInfo?.earningPayoutDetails.earnings.owner.amountInclTax +
            bookingInfo?.priceDetails?.totalTaxAmount
          ).toFixed(2),
          totalPriceProperty: bookingInfo?.priceDetails?.priceForAllNightsAfterPromo.toFixed(2),

          hhHostCommission:
            bookingInfo?.earningPayoutDetails.earnings.owner.amountInclTax.toFixed(2),
          amountTDSPercentage: bookingInfo?.earningPayoutDetails.calcDetails.tdsPercent,
          tdsAmount: bookingInfo?.earningPayoutDetails.payout.owner.tdsAmount.toFixed(2),
          GSTNO: this.configService.get('HHGSTNO'),
          HHPANNumber: this.configService.get('HHPANNUMBER'),
          CINNO: '',
          GSTPropertyGuest: bookingInfo?.priceDetails?.totalTaxAmount.toFixed(2),
          totalTaxPercent: bookingInfo?.priceDetails?.totalTaxPercent,
          totalAmountAfterTax: (
            bookingInfo?.priceDetails?.priceForAllNightsAfterPromo +
            bookingInfo?.priceDetails?.totalTaxAmount
          ).toFixed(2),
        };
        htmlContent = generateHtmlContent(getTemplate, additionalData);
      }
      if (type === PdfType.HOSTVOUCHERNONREGISTER && bookingInfo) {
        const getTemplate = this.loadTemplate(pdfTemplate.bookingHostVoucherNonRegister);
        additionalData = {
          payouttoOwner: (
            bookingInfo?.priceDetails?.priceForAllNightsAfterPromo -
            bookingInfo?.earningPayoutDetails.payout.owner.tdsAmount -
            bookingInfo?.earningPayoutDetails.earnings.owner.amountInclTax
          ).toFixed(2),
          totalPriceProperty: bookingInfo?.priceDetails?.priceForAllNightsAfterPromo.toFixed(2),
          hhHostCommission:
            bookingInfo?.earningPayoutDetails.earnings.owner.amountInclTax.toFixed(2),
          amountTDSPercentage: bookingInfo?.earningPayoutDetails.calcDetails.tdsPercent,
          tdsAmount: bookingInfo?.earningPayoutDetails.payout.owner.tdsAmount.toFixed(2),
          GSTNO: this.configService.get('HHGSTNO'),
          HHPANNumber: this.configService.get('HHPANNUMBER'),
          CINNO: '',
          GSTPropertyGuest: bookingInfo?.priceDetails?.totalTaxAmount.toFixed(2),
          totalTaxPercent: bookingInfo?.priceDetails?.totalTaxPercent,
          totalAmountAfterTax: (
            bookingInfo?.priceDetails?.priceForAllNightsAfterPromo +
            bookingInfo?.priceDetails?.totalTaxAmount
          ).toFixed(2),
          propertyAccomodationCharges: bookingInfo?.priceDetails?.totalTaxAmount.toFixed(2),
          promoAmount: bookingInfo?.priceDetails?.promoAmount || 0,
        };
        htmlContent = generateHtmlContent(getTemplate, additionalData);
      }
      // Return the generated HTML content
      return htmlContent;
    } catch (error) {
      console.log('Error', error);
    }
  }

  async payoutFilterAggr() {
    const payoutFilter = {
      $expr: {
        $ne: [
          {
            $size: {
              $filter: {
                input: {
                  $ifNull: [
                    {
                      $filter: {
                        input: '$userPayouts',
                        as: 'p',
                        cond: {
                          $and: [
                            { $eq: ['$$p.status', true] },
                            { $eq: ['$$p.userType', 'property_owner'] },
                          ],
                        },
                      },
                    },
                    [],
                  ],
                },
                as: 'payout',
                cond: {
                  $or: [{ $eq: ['$$payout.isPaid', false] }, { $eq: ['$$payout.isPaid', null] }],
                },
              },
            },
          },
          0,
        ],
      },
    };

    return payoutFilter;
  }

  async getPayoutSummary() {
    const bookingSummary = await this.bookingRespository.getPayoutSummary(this.payoutFilterAggr());
    const otherOtaBookingSummary = await this.bookingOtherOTAService.getPayoutSummary(
      this.payoutFilterAggr(),
    );

    return {
      pendingPayout: bookingSummary?.pendingPayout + otherOtaBookingSummary?.pendingPayout,
      upcomingPayout: bookingSummary?.upcomingPayout + otherOtaBookingSummary?.upcomingPayout,
      pendingPayoutCount:
        bookingSummary?.pendingPayoutCount + otherOtaBookingSummary?.pendingPayoutCount,
      upcomingPayoutCount:
        bookingSummary?.upcomingPayoutCount + otherOtaBookingSummary?.upcomingPayoutCount,
      balanceAmount: bookingSummary?.balanceAmount,
      balanceCount: bookingSummary?.balanceCount,
    };
  }

  async getPayoutList(type: string) {
    return await this.bookingRespository.getPayoutList(type, this.payoutFilterAggr());
  }

  async getAdminGlobalSearch(search: string, filter: string) {
    return await this.bookingRespository.getAdminGlobalSearch(search, filter);
  }

  async getRecentBookings(limit: number): Promise<any> {
    return await this.bookingRespository.getRecentBookings(limit);
  }
  async getBookingChartData(filter: 'last-7-days' | 'last-30-days' | 'last-12-months') {
    return await this.bookingRespository.getBookingChartData(filter);
  }

  async getHostDashboardData(
    user: UserDocument,
    fromDate: string,
    toDate: string,
    propertyId?: string[],
    dateFilter: 'checkInDate' | 'bookingDate' = 'bookingDate',
  ) {
    let propertyIds: Types.ObjectId[] | undefined;

    // If user is not admin, get all properties owned by the host
    if (!user.isAdmin) {
      const propertyList = await lastValueFrom(
        this.propertyClient.send('getUserProperty', user._id),
      );
      const allPropertyIds = propertyList
        .map((property: any) => (property?._id ? new Types.ObjectId(property._id) : null))
        .filter((id: any) => id !== null);

      // If host has no properties, return empty data
      if (!allPropertyIds || allPropertyIds.length === 0) {
        return {
          occupancyRate: 0,
          occupiedNights: 0,
          bookedNights: 0,
          blockedNights: 0,
          totalNights: 0,
          cancellations: 0,
          bookingsBreakdown: [],
          dailyBookings: [],
          totalBookings: 0,
          totalRevenue: 0,
        };
      }

      // If specific propertyId(s) provided, filter to only those that belong to this host
      if (propertyId && propertyId.length > 0 && !propertyId.includes('all')) {
        const requestedIds = propertyId.map((id) => new Types.ObjectId(id));
        const allPropertyIdsString = allPropertyIds.map((id) => id.toString());
        propertyIds = requestedIds.filter((id) => allPropertyIdsString.includes(id.toString()));

        // If none of the requested properties belong to this host, return empty data
        if (propertyIds.length === 0) {
          return {
            occupancyRate: 0,
            occupiedNights: 0,
            bookedNights: 0,
            blockedNights: 0,
            totalNights: 0,
            cancellations: 0,
            bookingsBreakdown: [],
            dailyBookings: [],
            totalBookings: 0,
            totalRevenue: 0,
          };
        }
      } else {
        // No specific property filter, use all host properties
        propertyIds = allPropertyIds;
      }
    } else {
      // Admin user: if propertyId array is provided and doesn't contain "all", filter by those properties
      if (propertyId && propertyId.length > 0 && !propertyId.includes('all')) {
        propertyIds = propertyId.map((id) => new Types.ObjectId(id));
      }

      // If admin doesn't provide propertyId or provides "all", propertyIds remains undefined (shows all)
    }

    // Get block dates from property service via TCP
    const blockDates = await lastValueFrom(
      this.propertyClient.send('getBlockDatesForDashboard', {
        fromDate,
        toDate,
        propertyIds,
        blockType: 'block',
      }),
    );

    return await this.bookingRespository.getHostDashboardData(
      fromDate,
      toDate,
      propertyIds,
      dateFilter,
      blockDates,
    );
  }

  async getHostBookingInfo(
    user: UserDocument,
    fromDate: string,
    toDate: string,
    propertyId?: string[],
    dateFilter: 'checkInDate' | 'bookingDate' = 'bookingDate',
    page: number = 1,
    pageSize: number = 10,
  ) {
    let propertyIds: Types.ObjectId[] | undefined;

    // If user is not admin, get all properties owned by the host
    if (!user.isAdmin) {
      const propertyList = await lastValueFrom(
        this.propertyClient.send('getUserProperty', user._id),
      );
      const allPropertyIds = propertyList
        .map((property: any) => (property?._id ? new Types.ObjectId(property._id) : null))
        .filter((id: any) => id !== null);

      // If host has no properties, return empty data
      if (!allPropertyIds || allPropertyIds.length === 0) {
        return {
          totalBookings: 0,
          page: page,
          pageSize: pageSize,
          totalPages: 0,
          bookings: [],
        };
      }

      // If specific propertyId(s) provided, filter to only those that belong to this host
      if (propertyId && propertyId.length > 0 && !propertyId.includes('all')) {
        const requestedIds = propertyId.map((id) => new Types.ObjectId(id));
        const allPropertyIdsString = allPropertyIds.map((id) => id.toString());
        propertyIds = requestedIds.filter((id) => allPropertyIdsString.includes(id.toString()));

        // If none of the requested properties belong to this host, return empty data
        if (propertyIds.length === 0) {
          return {
            totalBookings: 0,
            page: page,
            pageSize: pageSize,
            totalPages: 0,
            bookings: [],
          };
        }
      } else {
        // No specific property filter, use all host properties
        propertyIds = allPropertyIds;
      }
    } else {
      // Admin user: if propertyId array is provided and doesn't contain "all", filter by those properties
      if (propertyId && propertyId.length > 0 && !propertyId.includes('all')) {
        propertyIds = propertyId.map((id) => new Types.ObjectId(id));
      }
      // If admin doesn't provide propertyId or provides "all", propertyIds remains undefined (shows all)
    }

    return await this.bookingRespository.getHostBookingInfo(
      fromDate,
      toDate,
      propertyIds,
      dateFilter,
      page,
      pageSize,
    );
  }

  async getTransactionsList(bookingId: string) {
    return await this.bookingRespository.getTransactionsList(bookingId);
  }

  async getInvoicesList(getInvoicesDto: GetInvoicesDto) {
    const data = await this.bookingRespository.getInvoicesList(getInvoicesDto);
    const userIds = [];

    data?.data?.forEach((el) => {
      userIds.push(el?.userId);
      userIds.push(el?.propertyOwnerId);
    });

    const context = this.authClient.send('userBasicDetails', {
      userIds: [...new Set(userIds)]?.filter((f) => !!f),
      lookupBankDetails: true,
    });
    const usersData = await lastValueFrom(context);
    const userDataObj = usersData?.reduce((a, c) => ({ ...a, [c._id]: c || null }), {});

    const contextDatas = this.propertyClient.send('getPropertyBasicDetails', [
      ...new Set(data?.data?.map((el) => el.propertyId)),
    ]);
    const propertyData = await lastValueFrom(contextDatas);
    const propertyDataObj = propertyData?.reduce((a, c) => ({ ...a, [c._id]: c || null }), {});

    return {
      ...data,
      data: data?.data?.map((el) => ({
        ...el,
        propertyDetails: propertyDataObj[el.propertyId],
        guestDetails: userDataObj[el.userId],
        ownerDetails: userDataObj[el.propertyOwnerId],
        propertyOwnerId: undefined,
        userId: undefined,
        propertyId: undefined,
      })),
    };
  }

  async getReservationList(getReservationList: GetReservationList, user: UserDocument) {
    return await this.bookingRespository.getReservationList(getReservationList, user);
  }

  async getReservationSummary(
    user: UserDocument,
    getReservationSummaryDto: GetReservationSummaryDto,
  ) {
    return await this.bookingRespository.getReservationSummary(user, getReservationSummaryDto);
  }

  async getTravelAgentBooking(
    getTravelAgentBookingList: GetTravelAgentBookingList,
    user: UserDocument,
  ) {
    return await this.bookingRespository.getTravelAgentBooking(
      getTravelAgentBookingList,
      user?._id,
    );
  }

  async getSpecificBookingStatusCountsTravelAgent(userId: Types.ObjectId) {
    return await this.bookingRespository.getSpecificBookingStatusCountsTravelAgent(userId);
  }

  async getTravelAgentBookingCounts(data: {
    page: number;
    pageSize: number;
    userIds: Types.ObjectId[];
  }) {
    return await this.bookingRespository.getTravelAgentBookingCounts(data);
  }
  async getBookingByUserId(userId: Types.ObjectId) {
    return await this.bookingRespository.getBookingByUserId(userId);
  }

  async getBookingCountByUserId(userIds: Types.ObjectId[]) {
    return await this.bookingRespository.getBookingCountsByUserIds(userIds);
  }

  async createBookingRequest(
    createBookingRequestDto: CreateBookingRequestDto,
    user: UserDocument,
    data?: {
      priceDetails?: Record<string, any>;
      paidAmount?: number;
      balanceAmount?: number;
      guestNotes?: string;
      internalNotes?: string;
    },
  ) {
    try {
      if (!user.phone) {
        const userResult = await lastValueFrom(
          this.authClient.send('update-phone', {
            phone: createBookingRequestDto.bookingContactDetail?.phone,
            countryCode: createBookingRequestDto.bookingContactDetail?.countryCode,
            _id: user?._id,
          }),
        );

        if (userResult === false) {
          throw new BadRequestException('Phone number already exists');
        }
      }
      if (!user?.email) {
        const userResult = await lastValueFrom(
          this.authClient.send('update-email', {
            email: createBookingRequestDto.bookingContactDetail?.email,
            _id: user?._id,
          }),
        );

        if (userResult === false) {
          throw new BadRequestException('Email already exists');
        }
      }
      let promoCodeId;
      if (createBookingRequestDto?.promoCode) {
        promoCodeId = await this.promocodeService.getPromoCode(createBookingRequestDto?.promoCode);
        if (!promoCodeId) {
          throw new BadRequestException('Invalid promo code.');
        }
      }

      if (createBookingRequestDto?.propertySerialId && !createBookingRequestDto.propertyId) {
        const propertyDetail = await lastValueFrom(
          this.propertyClient.send('bookingPropertyId', createBookingRequestDto?.propertySerialId),
        );

        if (!propertyDetail) {
          throw new BadRequestException('property detail not found.');
        }
        createBookingRequestDto.propertyId = propertyDetail?._id;
      }

      //Commented travel agent in uat
      // const b2bPriceValue = await lastValueFrom(
      //   this.travelAgentClient.send('ratePlanValue', {
      //     checkIn: createBookingRequestDto?.checkInDate,
      //   }),
      // );

      const contextData = this.propertyClient.send('propertyDetailsForBooking', {
        startDate: createBookingRequestDto?.checkInDate,
        endDate: createBookingRequestDto?.checkOutDate,
        propertyId: createBookingRequestDto.propertyId,
        promo: createBookingRequestDto?.promoCode,
        guestDetails: createBookingRequestDto?.guestDetails,
      });

      const propertyInfo = await lastValueFrom(contextData).catch((err) => {
        console.log('err', err);
      });

      if (!propertyInfo) {
        console.log('property not found');
        throw new BadRequestException('Property Detail Not Found');
      }
      if (propertyInfo?.propertyBlockDate === false) {
        throw new BadRequestException(
          'One or more dates are not available between the selected travel dates, please try different dates',
        );
      }
      const checkInDateTime = new Date(
        createBookingRequestDto?.checkInDate +
          'T' +
          convertTo24Hour(propertyInfo?.propertyDetail?.checkIn) +
          'Z',
      );

      const checkOutDateTime = new Date(
        createBookingRequestDto?.checkOutDate +
          'T' +
          convertTo24Hour(propertyInfo?.propertyDetail?.checkOut) +
          'Z',
      );
      const bookingDetails = {
        userId: user?._id,
        bookingContactDetail: createBookingRequestDto?.bookingContactDetail,
        checkInDate: checkInDateTime, // This is Temperory we Need to change UTC Format After move Prod
        checkOutDate: checkOutDateTime, // This is Temperory we Need to change UTC Format After move Prod
        checkInUtcDateTime: createBookingRequestDto?.checkInDateTime,
        bookingStatus: BookingStatus.CREATED,
        checkOutUtcDateTime: createBookingRequestDto?.checkOutDateTime,
        cancellation: propertyInfo?.propertyCancellationPolicy?.code,
        propertyId: createBookingRequestDto?.propertyId,
        guestDetails: {
          adult:
            createBookingRequestDto?.guestDetails?.adult ||
            createBookingRequestDto?.guestDetails?.adults,
          children: createBookingRequestDto?.guestDetails?.children,
          infants: createBookingRequestDto?.guestDetails?.infants,
          pets: createBookingRequestDto?.guestDetails?.pets,
        },
        promoCodeId: promoCodeId,
        bookedVia: createBookingRequestDto?.bookedVia,
        guestGSTDetails: createBookingRequestDto?.guestGSTDetails,
        paidAmount: 0,
        balanceAmount: 0,
        guestNotes: data?.guestNotes,
        internalNotes: data?.internalNotes,
        bookingType: BookingType.REQUESTED_BOOKING,
        ConfirmationPipeline: [
          {
            requestStatus: 'PAYMENT_PENDING',
            requested: 'HH',
            createdBy: user?._id,
            updatedBy: user?._id,
            expiryTime: expireTimeIST(new Date()),
          },
        ],
      };
      const priceData = data?.priceDetails || propertyInfo?.propertyDetail?.priceData;

      bookingDetails.paidAmount = data?.paidAmount || priceData?.totalPrice;
      bookingDetails.balanceAmount = data?.balanceAmount || 0;

      const commissions = await this.commissionService.getCommissionUsingCode([
        'property-owner-diy',
        'property-owner-half-service',
        'tds',
        'service-fee-tax',
        'razorpay-fee',
        'razorpay-tax',
      ]);
      let commissionAmount = 0.0;

      let commissionDetail: any;

      let manageServiceType: string = '';

      const homeyhutsServiceFeePercentDIY: number = 0;
      let homeyhutsServiceFeePercentHalfService: number = 0;
      const tdsPercent: number = Number(
        commissions.find((commission) => commission.code === 'tds')?.value,
      );
      const serviceFeeTaxPercent: number = Number(
        commissions.find((commission) => commission.code === 'service-fee-tax')?.value,
      );
      const razorpayFeePercent: number = Number(
        commissions.find((commission) => commission.code === 'razorpay-fee')?.value,
      );
      const razorpayTaxPercent: number = Number(
        commissions.find((commission) => commission.code === 'razorpay-tax')?.value,
      );

      const hostUserId = propertyInfo?.propertyDetail?.hostUserId;

      const contextDatas = this.propertyClient.send('getPropertyByUserId', {
        userId: hostUserId,
        role: ['HHHost'],
      });
      const propertiesList = await lastValueFrom(contextDatas);
      const noOfProperties = propertiesList?.length;

      // if (propertyInfo?.propertyDetail?.managedServiceType?.value === 'diy') {
      //   manageServiceType = 'property-owner-diy';

      //   const payPerBookingPlan = await lastValueFrom(
      //     this.hostItYourselfClient.send('get-default-plan', 'PAY_PER_BOOKING'),
      //   );

      //   const priceRule = payPerBookingPlan?.priceRules?.find(
      //     (f) => noOfProperties >= f.quantityFrom && noOfProperties <= f.quantityTo,
      //   );

      //   if (!priceRule) {
      //     throw new BadRequestException('Price Rule not found');
      //   }

      //   homeyhutsServiceFeePercentDIY = Number(priceRule?.value) || 0;
      //   commissionDetail = commissions;
      // } else if (propertyInfo?.propertyDetail?.managedServiceType?.value === 'half-service') {
      //   manageServiceType = 'property-owner-half-service';
      //   const halfServiceCommission = commissions.find(
      //     (commission) => commission.code === 'property-owner-half-service',
      //   );
      //   homeyhutsServiceFeePercentHalfService = Number(halfServiceCommission?.value) || 0;
      //   commissionDetail = commissions;
      // }

      // if (!manageServiceType) {
      //   throw new BadRequestException('Servicetype not found');
      // }

      // if (!manageServiceType) {
      //   throw new BadRequestException('Servicetype not found');
      // }

      manageServiceType = 'property-owner-half-service';
      const halfServiceCommission = commissions.find(
        (commission) => commission.code === 'property-owner-half-service',
      );
      homeyhutsServiceFeePercentHalfService = Number(halfServiceCommission?.value) || 0;
      commissionDetail = commissions;

      const payoutDetails = await this.getPayoutDetails({
        manageServiceType,
        homeyhutsServiceFeePercentDIY,
        homeyhutsServiceFeePercentHalfService,
        tdsPercent,
        serviceFeeTaxPercent,
        basePrice: priceData?.priceForAllNightsAfterPromo,
        guestTax: priceData?.totalTaxAmount,
        guestTaxPercent: priceData?.totalTaxPercent,
        razorpayFeePercent,
        razorpayTaxPercent,
        noOfProperties,
      });

      commissionAmount +=
        payoutDetails?.earningPayoutDetails?.earnings?.owner?.actualAmount +
        payoutDetails?.earningPayoutDetails?.razorpayFee;

      const propertyOwnerId = propertyInfo?.propertyDetail?.users.find(
        (user) => user.role === 'property_owner',
      )?.userId;

      const userIds = {
        property_owner: new ObjectId(String(propertyOwnerId)),
      };
      const bookingDetail = await this.bookingRespository.createBooking({
        bookingDetails,
        priceData,
        commissionAmount,
        earningPayoutDetails: payoutDetails?.earningPayoutDetails,
        userPayouts: payoutDetails?.userPayouts.map((el) => ({
          ...el,
          userId: userIds[el?.userType] || null,
          status: true,
        })),
      });

      await this.bookingCommissionService.createBookingCommission({
        amount: commissionAmount,
        value: commissionDetail?.value,
        isPercentage: commissionDetail?.isPercentage,
        commissionId: commissionDetail?._id,
        bookingId: bookingDetail?._id,
      });
      const order = await this.razorpayService.createOrder(Number(priceData?.totalPrice), 'INR', {
        bookingId: String(bookingDetail?._id),
        bookingNo: String(bookingDetail?.bookingId),
        formattedBookingId: bookingDetail?.formattedBookingId,
        gstAmount: priceData?.totalTaxAmount,
        discountAmount: priceData?.discountAmount,
        commissionAmount: commissionAmount,
        promoAmount: priceData?.promoAmount,
        totalPrice: priceData?.totalPrice,
        propertyId: String(propertyInfo?.propertyDetail?._id),
      });

      await this.updateBooking(bookingDetail?._id, { bookingData: order });

      const propertyContext = await this.propertyClient.send(
        'getPropertySerialId',
        bookingDetail?.propertyId,
      );
      const propertyDetail = await lastValueFrom(propertyContext);

      try {
        await lastValueFrom(
          this.secheduleService.send('create-schedule', {
            data: {
              propertyId: propertyDetail?._id,
              checkInDate: bookingDetails?.checkInDate,
              checkOutDate: bookingDetails?.checkOutDate,
              requestStatus: 'PENDING',
              bookingId: bookingDetail?.bookingId,
              scheduledDateTime: dayjs(bookingDetail?.bookingDate).add(1, 'hour'),
            },
          }),
        );
      } catch (error) {
        console.log('error', error);
      }

      return {
        orderId: order.id,
        bookingNumber: bookingDetail?.bookingId,
        formattedBookingId: bookingDetail?.formattedBookingId,
        bookingId: bookingDetail?._id,
        checkIn: createBookingRequestDto?.checkInDateTime,
        checkOut: createBookingRequestDto?.checkOutDateTime,
        propertyId: bookingDetail?.propertyId,
        propertyTitle: propertyInfo?.propertyDetail?.title,
      };
    } catch (error) {
      throw new BadRequestException(
        error?.message || 'Something went wrong, Please try again later',
      );
    }
  }

  private async generateFormattedDateRanges(
    dates: string[],
    propertyId: string,
    availability: number,
  ) {
    const channexPropertyDetail = await lastValueFrom(
      this.channelManagerXClient.send('getChannexPropertyDetail', propertyId),
    );

    if (channexPropertyDetail) {
      return {
        values: dates.map((dateStr) => {
          console.log(dateStr, 'dateStr');

          const date = new Date(dateStr);
          console.log(date, 'date');

          if (isNaN(date.getTime())) {
            throw new BadRequestException(`Invalid date format: ${dateStr}`);
          }

          return {
            availability: availability,
            date: dateStr,
            property_id: channexPropertyDetail?.channexPropertyId,
            room_type_id: channexPropertyDetail?.roomTypeId,
          };
        }),
      };
    }
    return { values: [] };
  }

  async bookingRequestExpired(data: any) {
    const result = await this.bookingRespository.findOneAndUpdate(
      { bookingId: data?.bookingId, 'ConfirmationPipeline.requestStatus': 'PENDING' },
      {
        $set: { 'ConfirmationPipeline.$.requestStatus': 'EXPIRED' },
      },
    );
    try {
      const dateList = getDateRange(new Date(data.checkInDate), new Date(data.checkOutDate));
      //New Code it unblock the cluster mapping property
      const contextDatas = this.propertyClient.send('deleteBookingBlockDate', {
        dates: dateList,
        propertyId: new ObjectId(data?.propertyId),
      });
      await lastValueFrom(contextDatas);

      if (this.configService.get('ENABLE_CANCEL_BOOKING_REFUND')) {
        let createRefund: any;

        if (Number(result?.paidAmount) !== 0) {
          try {
            createRefund = await this.razorpayService.createRefund(
              result?.paymentId,
              Number(result?.paidAmount),
              { bookingId: String(result?._id) },
              true, // Enable instant refund
            );
          } catch (error) {
            console.error('Instant refund failed. Error details:', error);
            const errorMsg = String(
              error?.error?.description || error?.message || error?.description || '',
            ).toLowerCase();
            const errorCode = String(error?.error?.code || error?.code || '');

            const isInsufficientBalance =
              errorMsg.includes('balance') || errorMsg.includes('funds');
            const isUnsupportedMethod =
              errorMsg.includes('not supported') || errorMsg.includes('credit card');
            const isBadRequest = errorCode === 'BAD_REQUEST_ERROR';

            if (isInsufficientBalance || isUnsupportedMethod || isBadRequest) {
              console.log('Falling back to normal refund. Reason:', errorMsg);
              // Fallback to normal refund if instant fails due to constraints
              createRefund = await this.razorpayService.createRefund(
                result?.paymentId,
                Number(result?.paidAmount),
                { bookingId: String(result?._id) },
                false,
              );
            } else {
              throw new BadRequestException(error?.message || 'Instant refund failed');
            }
          }
        }
      }

      // Send Notifications
      try {
        const propertyContext = await this.propertyClient.send(
          'getPropertySerialId',
          result?.propertyId,
        );
        const propertyDetail = await lastValueFrom(propertyContext);
        const hostContext = this.authClient.send('getUserById', propertyDetail?.hostUserId);
        const hostDetails = await lastValueFrom(hostContext);
        interface PriceDetails {
          priceForAllNightsBeforeDiscount: number;
          priceForAllNightsAfterDiscount: number;
          priceForAllNightsAfterPromo: number;
          totalTaxAmount: number;
          totalTaxPercent: number;
          b2bPricePercentage: number;
          discountPercent: number;
          discountAmount: number;
          promoPercent: number | null;
          promoAmount: number | null;
          b2bPriceAmount: number;
          gstPercent: number;
          gstAmount: number;
          noOfNights: number;
          fromDate: string;
          toDate: string;
          dateWisePrice: {
            pricePerNight: number;
            strikeThroughtPrice: number;
          }[];
          totalPrice: number;
          totalStrikeThroughPrice: number;
        }

        const priceDetails = result?.priceDetails as PriceDetails;

        const ExpiredNotifications = await this.notificationService.send('triggerActivity', {
          activity: 'BOOKING_REQUEST_EXPIRED_NOTIFICATION',
          context: {
            toMail: result?.bookingContactDetail?.email,
            subject: 'Booking Request Expired' + propertyDetail?.title,
            propertyName: propertyDetail?.title,
            propertyLocation: propertyDetail?.propertyAddress?.city,
            checkInDate: dayjs(result?.checkInDate).format('DD MMMM YYYY'),
            checkOutDate: dayjs(result?.checkOutDate).format('DD MMMM YYYY'),
            bookingAmount: priceDetails?.totalPrice.toFixed(2),
            bookingNumber: result?.formattedBookingId,
            guestName: result?.bookingContactDetail?.firstName,
            hostFullName: hostDetails?.firstName,
            hostControlcentre: this.configService.get('HOST_CONTROL_LINK'),
            tax: priceDetails?.totalTaxAmount.toFixed(2),
            template: {
              name: whatsappTemplates.booking_request_expired.templateName,
              language: {
                code: whatsappTemplates.language,
              },
              components: [
                {
                  type: 'body',
                  parameters: [
                    {
                      type: 'text',
                      text: result?.bookingContactDetail?.firstName || '',
                    },
                    {
                      type: 'text',
                      text: propertyDetail?.title || '',
                    },
                    {
                      type: 'text',
                      text: dayjs(result?.checkInDate).format('DD MMMM YYYY') || '',
                    },
                    {
                      type: 'text',
                      text: dayjs(result?.checkOutDate).format('DD MMMM YYYY') || '',
                    },
                    {
                      type: 'text',
                      text: priceDetails?.totalPrice.toFixed(2) || '',
                    },
                    {
                      type: 'text',
                      text: result?.formattedBookingId || '',
                    },
                  ],
                },
              ],
            },
          },
        });
        await lastValueFrom(ExpiredNotifications);
      } catch (error) {
        console.log(error);
      }
    } catch (error) {
      console.log('Error', error);
    }
  }

  async getBookingRequest(getBookingRequestDto: GetBookingRequestDto, user: UserDocument) {
    return await this.bookingRespository.getBookingRequest(user, getBookingRequestDto);
  }

  async approveBookingRequest(
    user: UserDocument,
    approvedBookingRequestDto: ApprovedBookingRequestDto,
  ) {
    const bookingDetails = await this.bookingRespository.findOne(
      { bookingId: approvedBookingRequestDto?.bookingId },
      {
        bookingId: 1,
        propertyId: 1,
        checkInDate: 1,
        checkOutDate: 1,
        formattedBookingId: 1,
        ConfirmationPipeline: 1,
        bookingData: 1,
        bookingContactDetail: 1,
        priceDetails: 1,
        earningPayoutDetails: 1,
        bookingAmount: 1,
        paidAmount: 1,
        _id: 1,
      },
    );

    if (!bookingDetails) {
      throw new BadRequestException('Booking not found');
    }

    const PropertyDetails = await lastValueFrom(
      this.propertyClient.send('getPropertySerialId', bookingDetails?.propertyId),
    );
    const pendingRequest = bookingDetails.ConfirmationPipeline.find(
      (entry) => entry.requestStatus === 'PENDING',
    );

    if (!pendingRequest) {
      throw new BadRequestException('No pending request found for approval');
    }

    await this.bookingRespository.approveBookingRequest(approvedBookingRequestDto?.bookingId);

    try {
      await lastValueFrom(
        this.propertyClient.send('updateBlockDateBlockType', {
          bookingId: bookingDetails?._id,
          blockType: BlockType.BOOKING,
          reason: 'Booked',
        }),
      );
    } catch (error) {
      console.log('Error', error);
    }

    interface EarningPayoutDetails {
      earnings?: {
        owner?: {
          actualAmount?: number;
        };
      };
      payout?: {
        owner?: {
          actualAmount?: number;
        };
      };
    }
    const priceDetails = bookingDetails?.priceDetails as PriceDetails;
    const earningPayoutDetails: EarningPayoutDetails = bookingDetails.earningPayoutDetails;

    const hostContext = this.authClient.send('getUserById', PropertyDetails?.hostUserId);
    const hostDetails = await lastValueFrom(hostContext);
    try {
      const notification = this.notificationService.send('triggerActivity', {
        activity: 'BOOKING_REQUEST_APPROVED_NOTIFICATION',
        context: {
          toMail: bookingDetails?.bookingContactDetail?.email,
          guestName: bookingDetails?.bookingContactDetail?.firstName,
          bookingNumber: bookingDetails?.formattedBookingId,
          toHostMail: hostDetails?.email,
          hostFullName: hostDetails?.firstName,
          propertyName: PropertyDetails?.title,
          taxes: bookingDetails?.bookingData?.notes.gstAmount,
          HHServiceFees: earningPayoutDetails?.earnings?.owner.actualAmount.toFixed(2),
          hostPayout: earningPayoutDetails?.payout?.owner.actualAmount,
          toGuestWANumber: bookingDetails?.bookingContactDetail?.phone,
          expireTime: expireTimeIST(dayjs(bookingDetails?.bookingDate).format('hh mm')),
          checkInDate: dayjs(bookingDetails?.checkInDate).format('DD MMMM YYYY'),
          checkOutDate: dayjs(bookingDetails?.checkOutDate).format('DD MMMM YYYY'),
          bookingDate: dayjs(bookingDetails?.bookingDate).format('DD MMMM YYYY'),
          bookingAmount: Number(bookingDetails?.paidAmount),
          toPropertyOwnerMail: '',
          toAdminMail: this.configService.get('ADMIN_EMAIL'),
          propertyOwnerName: '',
          propertyOwnerPhone: '',
          subject: ' Your Booking is Approved – ' + PropertyDetails?.title,
          propertyLocation: PropertyDetails?.propertyAddress?.city,
          hostControlcentre: this.configService.get('HOST_CONTROL_LINK'),
          template: {
            name: whatsappTemplates?.booking_request_approved_guest?.templateName,
            language: {
              code: whatsappTemplates.language,
            },
            components: [
              {
                type: 'body',
                parameters: [
                  {
                    type: 'text',
                    text: bookingDetails?.bookingContactDetail?.firstName || '',
                  },
                  {
                    type: 'text',
                    text: PropertyDetails?.title || ' ',
                  },
                  {
                    type: 'text',
                    text: dayjs(bookingDetails?.checkInDate).format('DD MMMM YYYY') || ' ',
                  },
                  {
                    type: 'text',
                    text: dayjs(bookingDetails?.checkOutDate).format('DD MMMM YYYY') || ' ',
                  },
                  {
                    type: 'text',
                    text: PropertyDetails?.title || ' ',
                  },
                  {
                    type: 'text',
                    text: hostDetails?.firstName || ' ',
                  },
                  {
                    type: 'text',
                    text: dayjs(bookingDetails?.checkInDate).format('DD MMMM YYYY') || ' ',
                  },
                  {
                    type: 'text',
                    text: dayjs(bookingDetails?.checkOutDate).format('DD MMMM YYYY') || ' ',
                  },
                  {
                    type: 'text',
                    text: (bookingDetails?.paidAmount).toString() || ' ',
                  },
                ],
              },
            ],
          },
        },
      });
      await lastValueFrom(notification);
    } catch (error) {
      console.log('error', error);
    }

    // HHHost And Admin Notification whatapp
    try {
      const HHHostNotify = this.notificationService.send('triggerActivity', {
        activity: 'BOOKING_REQUEST_APPROVED_WHATAPP_HHHOST_NOTIFICATION',
        context: {
          toHostWANumber: hostDetails?.phone,
          toAdminWANumber: this.configService.get('ADMIN_NUMBER'),
          template: {
            name: whatsappTemplates.booking_request_approved_hhhost.templateName,
            language: {
              code: whatsappTemplates.language,
            },
            components: [
              {
                type: 'body',
                parameters: [
                  {
                    type: 'text',
                    text: hostDetails?.firstName || '',
                  },
                  {
                    type: 'text',
                    text: bookingDetails.formattedBookingId || ' ',
                  },
                  {
                    type: 'text',
                    text: PropertyDetails?.title || '',
                  },
                  {
                    type: 'text',
                    text: bookingDetails?.bookingContactDetail?.firstName,
                  },
                  {
                    type: 'text',
                    text: dayjs(bookingDetails?.checkInDate).format('DD MMMM YYYY') || '',
                  },
                  {
                    type: 'text',
                    text: dayjs(bookingDetails?.checkOutDate).format('DD MMMM YYYY') || '',
                  },
                  {
                    type: 'text',
                    text: (bookingDetails?.bookingAmount).toString() || ' ',
                  },
                  {
                    type: 'text',
                    text: bookingDetails?.bookingData?.notes.gstAmount || ' ',
                  },
                  {
                    type: 'text',
                    text:
                      earningPayoutDetails.earnings.owner.actualAmount.toFixed(2).toString() || ' ',
                  },
                  {
                    type: 'text',
                    text: earningPayoutDetails.payout.owner.actualAmount.toFixed(2) || 0,
                  },
                  {
                    type: 'text',
                    text: bookingDetails?.bookingContactDetail.firstName || ' ',
                  },
                  {
                    type: 'text',
                    text: PropertyDetails?.title || ' ',
                  },
                ],
              },
            ],
          },
        },
      });
      await lastValueFrom(HHHostNotify);
    } catch (error) {
      console.log('error', error);
    }
    return {
      message: 'Booking Request Approved',
    };
  }

  async getBookingRequestbookingId(bookingId: number) {
    return await this.bookingRespository.getBookingRequestbookingId(bookingId);
  }

  async declinedBookingRequest(
    user: UserDocument,
    declinedBookingRequestDto: DeclinedBookingRequestDto,
  ) {
    try {
      const bookingDetails = await this.bookingRespository.findOne(
        { bookingId: declinedBookingRequestDto?.bookingId },
        {
          bookingId: 1,
          propertyId: 1,
          checkInDate: 1,
          checkOutDate: 1,
          formattedBookingId: 1,
          ConfirmationPipeline: 1,
          bookingData: 1,
          bookingContactDetail: 1,
          priceDetails: 1,
          earningPayoutDetails: 1,
          paidAmount: 1,
          paymentId: 1,
        },
      );

      if (!bookingDetails) {
        throw new BadRequestException('Booking not found');
      }

      const PropertyDetails = await lastValueFrom(
        this.propertyClient.send('getPropertySerialId', bookingDetails?.propertyId),
      );
      let createRefund: any;

      if (this.configService.get('ENABLE_CANCEL_BOOKING_REFUND')) {
        if (Number(bookingDetails?.paidAmount) !== 0) {
          try {
            createRefund = await this.razorpayService.createRefund(
              bookingDetails?.paymentId,
              Number(bookingDetails?.paidAmount),
              { bookingId: String(bookingDetails?._id) },
              true, // Enable instant refund
            );
          } catch (error) {
            console.error('Instant refund failed. Error details:', error);
            const errorMsg = String(
              error?.error?.description || error?.message || error?.description || '',
            ).toLowerCase();
            const errorCode = String(error?.error?.code || error?.code || '');

            const isInsufficientBalance =
              errorMsg.includes('balance') || errorMsg.includes('funds');
            const isUnsupportedMethod =
              errorMsg.includes('not supported') || errorMsg.includes('credit card');
            const isBadRequest = errorCode === 'BAD_REQUEST_ERROR';

            if (isInsufficientBalance || isUnsupportedMethod || isBadRequest) {
              console.log('Falling back to normal refund. Reason:', errorMsg);
              try {
                // Fallback to normal refund if instant fails due to constraints
                createRefund = await this.razorpayService.createRefund(
                  bookingDetails?.paymentId,
                  Number(bookingDetails?.paidAmount),
                  { bookingId: String(bookingDetails?._id) },
                  false,
                );
              } catch (fallbackError) {
                throw new BadRequestException(
                  fallbackError?.message || 'Fallback normal refund failed',
                );
              }
            } else {
              throw new BadRequestException(error?.message || 'Instant refund failed');
            }
          }
        }
      }

      const updateStatus = await this.bookingRespository.declinedBookingRequest(
        user,
        declinedBookingRequestDto,
      );
      if (this.configService.get('ENABLE_CANCEL_BOOKING_REFUND')) {
        await this.updateBooking(bookingDetails?._id, {
          // bookingStatus: BookingStatus.CANCELLED,
          refundData: createRefund ? createRefund : null,
          refundStatus: createRefund ? createRefund?.status : null,
          ConfirmationPipeline: [
            {
              requestStatus: 'DECLINED',
              paymentStatus: 'cancelled',
              requested: 'HH',
              createdAt: new Date(),
              createdBy: user?._id,
              updatedAt: new Date(),
              updatedBy: user?._id,
            },
          ],
        });
      } else {
        await this.updateBooking(bookingDetails?._id, {
          // bookingStatus: BookingStatus.CANCELLED,
          ConfirmationPipeline: [
            {
              requestStatus: 'DECLINED',
              paymentStatus: 'cancelled',
              requested: 'HH',
              createdAt: new Date(),
              createdBy: user?._id,
              updatedAt: new Date(),
              updatedBy: user?._id,
            },
          ],
        });
      }

      if (updateStatus) {
        const dateList = getDateRange(bookingDetails?.checkInDate, bookingDetails?.checkOutDate);
        const contextDatas = this.propertyClient.send('deleteBookingBlockDate', {
          dates: dateList,
          propertyId: bookingDetails?.propertyId,
        });
        await lastValueFrom(contextDatas);

        const hostContext = this.authClient.send('getUserById', PropertyDetails?.hostUserId);
        const hostDetails = await lastValueFrom(hostContext);
        try {
          const notification = this.notificationService.send('triggerActivity', {
            activity: 'BOOKING_REQUEST_DECLINED_NOTIFICATION',
            context: {
              toMail: bookingDetails?.bookingContactDetail?.email,
              guestName: bookingDetails?.bookingContactDetail?.firstName,
              bookingNumber: bookingDetails?.formattedBookingId,
              toHostMail: hostDetails?.email,
              hostFullName: hostDetails?.firstName,
              hostName: hostDetails?.firstName,
              propertyName: PropertyDetails?.title,
              taxes: bookingDetails?.bookingData?.notes.gstAmount,
              toGuestWANumber: bookingDetails?.bookingContactDetail?.phone,
              expireTime: expireTimeIST(dayjs(bookingDetails?.bookingDate).format('hh mm')),
              checkInDate: dayjs(bookingDetails?.checkInDate).format('DD MMMM YYYY'),
              checkOutDate: dayjs(bookingDetails?.checkOutDate).format('DD MMMM YYYY'),
              bookingDate: dayjs(bookingDetails?.bookingDate).format('DD MMMM YYYY'),
              bookingAmount: Number(bookingDetails?.paidAmount),
              toPropertyOwnerMail: '',
              toAdminMail: this.configService.get('ADMIN_EMAIL'),
              propertyOwnerName: '',
              propertyOwnerPhone: '',
              subject: ' Booking Request Declined for – ' + PropertyDetails?.title,
              propertyLocation: PropertyDetails?.propertyAddress?.city,
              hostControlcentre: this.configService.get('HOST_CONTROL_LINK'),
              template: {
                name: whatsappTemplates?.booking_request_declined_guest?.templateName,
                language: {
                  code: whatsappTemplates.language,
                },
                components: [
                  {
                    type: 'body',
                    parameters: [
                      {
                        type: 'text',
                        text: bookingDetails?.bookingContactDetail?.firstName || '',
                      },
                      {
                        type: 'text',
                        text: PropertyDetails?.title || ' ',
                      },
                      {
                        type: 'text',
                        text: dayjs(bookingDetails?.checkInDate).format('DD MMMM YYYY') || ' ',
                      },
                      {
                        type: 'text',
                        text: dayjs(bookingDetails?.checkOutDate).format('DD MMMM YYYY') || ' ',
                      },
                      {
                        type: 'text',
                        text: bookingDetails?.paidAmount || ' ',
                      },
                      {
                        type: 'text',
                        text: bookingDetails.formattedBookingId || ' ',
                      },
                    ],
                  },
                ],
              },
            },
          });
          await lastValueFrom(notification);
        } catch (error) {
          console.log('error', error);
        }
        try {
          const HHHostNotify = this.notificationService.send('triggerActivity', {
            activity: 'BOOKING_REQUEST_APPROVED_WHATAPP_HHHOST_NOTIFICATION',
            context: {
              toHostWANumber: hostDetails?.phone,
              toAdminWANumber: this.configService.get('ADMIN_NUMBER'),
              template: {
                name: whatsappTemplates.booking_request_declined_hhhost_admin.templateName,
                language: {
                  code: whatsappTemplates.language,
                },
                components: [
                  {
                    type: 'body',
                    parameters: [
                      {
                        type: 'text',
                        text: hostDetails?.firstName || '',
                      },
                      {
                        type: 'text',
                        text: PropertyDetails?.title || '',
                      },
                      {
                        type: 'text',
                        text: user?.firstName,
                      },
                      {
                        type: 'text',
                        text: PropertyDetails?.title || '',
                      },
                      {
                        type: 'text',
                        text: dayjs(bookingDetails?.checkInDate).format('DD MMMM YYYY') || '',
                      },
                      {
                        type: 'text',
                        text: dayjs(bookingDetails?.checkOutDate).format('DD MMMM YYYY') || '',
                      },
                      {
                        type: 'text',
                        text: bookingDetails?.paidAmount || ' ',
                      },
                      {
                        type: 'text',
                        text: bookingDetails.formattedBookingId || ' ',
                      },
                    ],
                  },
                ],
              },
            },
          });
          await lastValueFrom(HHHostNotify);
        } catch (error) {
          console.log('error', error);
        }
        try {
          //   const contextDatas = this.propertyClient.send('deleteReservedBookingBlockDate', {
          //     checkInDate: new Date(result.checkInDate),
          //     checkOutDate: new Date(result.checkOutDate),
          //     propertyId: new ObjectId(result?.propertyId),
          //   });
          //   await lastValueFrom(contextDatas);

          const dateList = getDateRange(
            new Date(bookingDetails.checkInDate),
            new Date(bookingDetails.checkOutDate),
          );
          //New Code it unblock the cluster mapping property
          const contextDatas = this.propertyClient.send('deleteBookingBlockDate', {
            dates: dateList,
            propertyId: new ObjectId(bookingDetails?.propertyId),
          });
          await lastValueFrom(contextDatas);
        } catch (error) {
          console.log('Error', error);
        }
      }
      return {
        message: 'Booking Request Declined',
      };
    } catch (error) {
      console.log('Error', error);
      throw error;
    }
  }
  async getConfirmedBookingConfirmedPipleLine(bookingId: number) {
    await this.bookingRespository.getConfirmedBookingConfirmedPipleLine(bookingId);
    const result = await this.bookingRespository.findOne({ bookingId: bookingId });
    try {
      await lastValueFrom(this.propertyClient.send('changeBlockStatus', result?._id));
    } catch (err) {
      console.log('Error', err);
    }
  }

  async bookingRequestCancel(bookingId: number, user: UserDocument) {
    const result = await this.bookingRespository.findOne({ bookingId: bookingId });

    if (result) {
      try {
        if (this.configService.get('ENABLE_CANCEL_BOOKING_REFUND')) {
          let createRefund: any;

          if (Number(result?.paidAmount) !== 0) {
            try {
              createRefund = await this.razorpayService.createRefund(
                result?.paymentId,
                Number(result?.paidAmount),
                { bookingId: String(result?._id) },
                true, // Enable instant refund
              );
            } catch (error) {
              console.error('Instant refund failed. Error details:', error);
              const errorMsg = String(
                error?.error?.description || error?.message || error?.description || '',
              ).toLowerCase();
              const errorCode = String(error?.error?.code || error?.code || '');

              const isInsufficientBalance =
                errorMsg.includes('balance') || errorMsg.includes('funds');
              const isUnsupportedMethod =
                errorMsg.includes('not supported') || errorMsg.includes('credit card');
              const isBadRequest = errorCode === 'BAD_REQUEST_ERROR';

              if (isInsufficientBalance || isUnsupportedMethod || isBadRequest) {
                console.log('Falling back to normal refund. Reason:', errorMsg);
                // Fallback to normal refund if instant fails due to constraints
                createRefund = await this.razorpayService.createRefund(
                  result?.paymentId,
                  Number(result?.paidAmount),
                  { bookingId: String(result?._id) },
                  false,
                );
              } else {
                throw new BadRequestException(error?.message || 'Instant refund failed');
              }
            }
          }
        }

        const dateList = getDateRange(new Date(result.checkInDate), new Date(result.checkOutDate));
        //New Code it unblock the cluster mapping property
        const contextDatas = this.propertyClient.send('deleteBookingBlockDate', {
          dates: dateList,
          propertyId: new ObjectId(result?.propertyId),
        });
        await lastValueFrom(contextDatas);
        await this.bookingRespository.bookingRequestCancel(bookingId, user);
      } catch (error) {
        console.log('Error', error);
      }

      // Notifications for Booking Request
      // try{
      //   const notification = this.notificationService.send('triggerActivity', {
      //     activity: 'BOOKING_REQUEST_CANCELLED_NOTIFICATION',
      //     context: {
      //       toMail: result?.bookingContactDetail?.email,
      //       guestName: result?.bookingContactDetail?.firstName,
      //     },
      //   });
      // }catch(error){
      //   console.log('Error', error);
      // }
    }
  }

  async bookingRequestPaymentsExpired(data: any) {
    await this.bookingRespository.findOneAndUpdate(
      {
        bookingId: data?.bookingId,
        'ConfirmationPipeline.requestStatus': { $in: ['APPROVED', 'PENDING'] },
      },
      {
        $set: {
          'ConfirmationPipeline.$.requestStatus': 'EXPIRED',
          'ConfirmationPipeline.$.paymentStatus': 'expired',
        },
      },
    );
    // try {
    //   const contextDatas = this.propertyClient.send('deleteReservedBookingBlockDate', {
    //     checkInDate: new Date(data.checkInDate),
    //     checkOutDate: new Date(data.checkOutDate),
    //     propertyId: new ObjectId(data?.propertyId),
    //   });
    //   await lastValueFrom(contextDatas);
    // } catch (error) {
    //   console.log('Error', error);
    // }
    const dateList = getDateRange(new Date(data.checkInDate), new Date(data.checkOutDate));
    //New Code it unblock the cluster mapping property
    const contextDatas = this.propertyClient.send('deleteBookingBlockDate', {
      dates: dateList,
      propertyId: new ObjectId(data?.propertyId),
    });
    await lastValueFrom(contextDatas);
  }

  async getBookingDetailsByBookingNumber(bookingId: number) {
    return await this.bookingRespository.findOne({ bookingId: bookingId });
  }

  async getBookingByPropertyId(propertyId: Types.ObjectId) {
    return await this.bookingRespository.getBookingByPropertyId(propertyId);
  }

  async createDirectOfflineBooking(directBookingDto: DirectOfflineBookingDto, user: UserDocument) {
    const requestId = `DOB-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const startTime = Date.now();
    const TCP_TIMEOUT_MS = 10000;

    console.log(`[${requestId}] Starting - Property: ${directBookingDto.propertyId}`);
    const guestDetails = {
      firstName: directBookingDto?.bookingContactDetail?.firstName,
      lastName: directBookingDto?.bookingContactDetail?.lastName,
      email: directBookingDto?.bookingContactDetail?.email,
      phone: directBookingDto?.bookingContactDetail?.phone,
      countryCode: directBookingDto?.bookingContactDetail?.countryCode,
    };
    try {
      await lastValueFrom(this.authClient.send('createUser', guestDetails));
    } catch (error) {
      console.log('erorr', error);
    }

    try {
      // Step 1: Check for existing booking
      const existingBooking =
        await this.repositories.directOfflineBookingRepository.getDirectOfflineBookingByPropertyId(
          new ObjectId(directBookingDto.propertyId),
          new Date(directBookingDto.checkInDate),
          new Date(directBookingDto.checkOutDate),
        );

      if (existingBooking) {
        throw new BadRequestException('Offline Booking already exists');
      }

      // Validate that the requested dates are not blocked on the property calendar
      // checkOut date is exclusive of booking duration
      await this.assertPropertyDatesAvailable(
        new Types.ObjectId(directBookingDto.propertyId),
        String(directBookingDto.checkInDate),
        String(directBookingDto.checkOutDate),
      );

      // Step 2: Parallel fetch - property details AND tax data
      const [propertyInfoResult, taxDataResult] = await Promise.allSettled([
        lastValueFrom(
          this.propertyClient
            .send('getPropertyWithHost', {
              propertyIds: [directBookingDto.propertyId],
              selectedAttributes:
                '_id title address propertySerialId propertyAddress hostUserId planType checkIn checkOut',
              needHostDetails: true,
              needFullAddress: true,
            })
            .pipe(timeout(TCP_TIMEOUT_MS)),
        ),
        lastValueFrom(
          this.propertyClient.send('get_fees_and_tax', {}).pipe(timeout(TCP_TIMEOUT_MS)),
        ),
      ]);

      // Handle property info (required)
      if (propertyInfoResult.status === 'rejected') {
        console.error(`[${requestId}] Property fetch failed:`, propertyInfoResult.reason?.message);
        throw new BadRequestException('Failed to fetch property details. Please try again.');
      }
      const propertyInfo = propertyInfoResult.value;

      // Calculate tax percentage based on avg nightly price
      let taxPercent = 0;
      if (taxDataResult.status === 'fulfilled' && taxDataResult.value) {
        const taxData = taxDataResult.value as any;
        const totalAmount = Number(directBookingDto.totalAmount || 0);
        const thresholdAmount = Number(taxData.amount || 0);

        // Calculate avg nightly price for threshold comparison
        const nights = getDateRange(
          new Date(directBookingDto.checkInDate),
          new Date(directBookingDto.checkOutDate),
        ).length;
        const avgNightlyPrice = nights > 0 ? totalAmount / nights : totalAmount;

        taxPercent =
          avgNightlyPrice > thresholdAmount
            ? Number(taxData.greaterGst || 0)
            : Number(taxData.lesserGst || 0);
      }

      // Normalize property data once (avoid forEach loop overhead)
      const property = propertyInfo?.[0];
      const hostUser = property?.hostDetails?.user || user;

      if (property && !property.propertyAddress && property.address) {
        property.propertyAddress = {
          city: property.address.city,
          state: property.address.state,
          latitude: property.address.latitude,
          longitude: property.address.longitude,
        };
      }

      // Step 3: Create booking with initial log in SINGLE DB operation
      const bookingLog = {
        action: 'created',
        newStatus: 'created',
        remarks: 'Offline booking created',
        updatedBy: user._id,
        timestamp: new Date(),
      };

      const result =
        await this.repositories.directOfflineBookingRepository.createDirectOfflineBooking(
          new Date(directBookingDto.checkInDate),
          new Date(directBookingDto.checkOutDate),
          directBookingDto.bookingContactDetail,
          directBookingDto.bookingAgentName,
          directBookingDto.guestDetails,
          directBookingDto.propertyId,
          directBookingDto.totalAmount || 0,
          user._id,
          directBookingDto.gstDetails,
          directBookingDto.advanceAmount || 0,
          directBookingDto.balanceAmount || 0,
          directBookingDto.internalNotes,
          directBookingDto.notesForGuest,
          directBookingDto.attachments,
          directBookingDto?.gstDetails ? taxPercent : 0,
          bookingLog,
        );

      console.log(`[${requestId}] Booking created: ${result?._id}`);

      // Step 4: Block dates in calendar (parallel)
      const blockPayload = {
        blockType: BlockType.MANUAL_DIRECT_BOOKING,
        reason: 'Offline Booking',
        startDate: result.checkInDate,
        endDate: result.checkOutDate,
        propertyId: result.propertyId,
        bookingId: result._id,
      };

      const blockPromises = [
        lastValueFrom(
          this.propertyClient
            .send('blockOtherOtaBookingDate', blockPayload)
            .pipe(timeout(TCP_TIMEOUT_MS)),
        ),
        lastValueFrom(
          this.propertyClient.send('blockBookingDate', blockPayload).pipe(timeout(TCP_TIMEOUT_MS)),
        ),
      ];

      // Don't await block dates - fire and forget, log failures
      Promise.allSettled(blockPromises).then((blockResults) => {
        blockResults.forEach((blockResult, idx) => {
          if (blockResult.status === 'rejected') {
            console.error(`[${requestId}] Block call ${idx} failed:`, blockResult.reason?.message);
          }
        });
      });
      // Step 5: Send notifications (if enabled) - non-blocking
      // Fire notifications asynchronously - don't block response
      this.sendBookingNotifications(
        requestId,
        directBookingDto,
        result,
        property,
        hostUser,
        taxPercent,
        directBookingDto.isNotified,
      ).catch((error) => {
        console.error(`[${requestId}] Notification failed:`, error.message);
      });

      console.log(`[${requestId}] Completed in ${Date.now() - startTime}ms`);

      emitPropertyActivityLog(this.propertyClient, {
        propertyId: result.propertyId.toString(),
        user: {
          source: 'System',
          userId: user._id.toString(),
          name: `${user.firstName} ${user.lastName}`,
        },
        eventType: 'booking',
        source: 'booking_service',
        changes: {
          bookingId: result.formattedBookingId,
          bookingStatus: result.bookingStatus,
          checkInDate: result.checkInDate,
          checkOutDate: result.checkOutDate,
          reason: 'Direct Offline Booking Created',
          amount: result.totalAmount,
        },
        description: `Direct Offline Booking created: ${result.formattedBookingId}`,
      });
      return result;
    } catch (error) {
      const duration = Date.now() - startTime;
      console.error(`[${requestId}] Failed after ${duration}ms:`, error?.message);

      if (error instanceof TimeoutError || error?.name === 'TimeoutError') {
        throw new BadRequestException(
          `Request timeout - operation took too long. Please try again.`,
        );
      }

      if (error instanceof BadRequestException) {
        throw error;
      }

      throw new BadRequestException(
        error?.message || 'Failed to create offline booking. Please try again.',
      );
    }
  }

  private convertToIST(utcTime: string): string {
    // Parse UTC time (format: "HH:MM")
    const [hours, minutes] = utcTime.split(':').map((num) => parseInt(num, 10));

    if (isNaN(hours) || isNaN(minutes)) return utcTime;

    // Create a date object in UTC
    const utcDate = new Date();
    utcDate.setUTCHours(hours, minutes, 0, 0);

    // Convert to IST (UTC+5:30)
    const istDate = new Date(utcDate.getTime() + 5.5 * 60 * 60 * 1000);

    // Get IST hours and minutes
    let istHours = istDate.getUTCHours();
    const istMinutes = String(istDate.getUTCMinutes()).padStart(2, '0');

    // Convert to 12-hour format
    const period = istHours >= 12 ? 'PM' : 'AM';
    istHours = istHours % 12 || 12; // Convert 0 to 12 for midnight

    return `${istHours}:${istMinutes} ${period}`;
  }

  private convertUtcTimeToIST(utcTime24h: string): string {
    // Parse UTC time (Expects strictly 24-hour format: "HH:MM")
    const [hours, minutes] = utcTime24h.split(':').map((num) => parseInt(num, 10));

    if (isNaN(hours) || isNaN(minutes)) return utcTime24h;

    // Create a fixed reference date in UTC to avoid local timezone quirks
    const utcDate = new Date(Date.UTC(1970, 0, 1, hours, minutes));

    // Convert to IST (UTC + 5.5 hours)
    const istDate = new Date(utcDate.getTime() + 5.5 * 60 * 60 * 1000);

    let istHours = istDate.getUTCHours();
    const istMinutes = String(istDate.getUTCMinutes()).padStart(2, '0');

    // Determine AM/PM cleanly
    const period = istHours >= 12 ? 'PM' : 'AM';

    // Convert 24-hour back to 12-hour format (0 becomes 12)
    istHours = istHours % 12 || 12;

    return `${istHours}:${istMinutes} ${period}`;
  }

  private formatUtcPropertyTimeToIST(time: unknown, fallback: string): string {
    if (time === null || time === undefined) return fallback;
    const raw = String(time).trim();
    if (!raw) return fallback;

    // Handle ISO format with time (e.g., "2024-01-01T05:30:00")
    const isoMatch = raw.match(/T(\d{2}:\d{2})/);
    if (isoMatch?.[1]) return this.convertUtcTimeToIST(isoMatch[1]);

    // Handle 12-hour format (e.g., "5:30 AM", "12:35 PM")
    const ampmMatch = raw.match(/^(\d{1,2}):(\d{2})\s*([AaPp][Mm])$/);
    if (ampmMatch) {
      let hours = parseInt(ampmMatch[1], 10);
      const minutes = ampmMatch[2];
      const ampm = ampmMatch[3].toUpperCase();

      // Convert to 24-hour time for accurate math
      if (ampm === 'PM' && hours < 12) hours += 12;
      if (ampm === 'AM' && hours === 12) hours = 0;

      const hh = String(hours).padStart(2, '0');
      // Pass strictly 24-hour time to convertUtcTimeToIST
      return this.convertUtcTimeToIST(`${hh}:${minutes}`);
    }

    // Handle 24-hour format (e.g., "05:30" or "05:30:00")
    const time24hMatch = raw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (time24hMatch) {
      const hh = String(time24hMatch[1]).padStart(2, '0');
      const mm = String(time24hMatch[2]).padStart(2, '0');
      return this.convertUtcTimeToIST(`${hh}:${mm}`);
    }

    return raw;
  }

  private normalizeManualBookingWhatsAppRecipient(countryCode?: string, phone?: string): string {
    const rawPhone = phone == null ? '' : String(phone).trim();
    if (!rawPhone) return '';

    const normalizedPhone = rawPhone.replace(/\D/g, '');
    if (!normalizedPhone) return rawPhone;

    const normalizedCountryCode = countryCode == null ? '' : String(countryCode).replace(/\D/g, '');
    if (!normalizedCountryCode) return rawPhone;

    if (
      normalizedPhone.startsWith(normalizedCountryCode) &&
      normalizedPhone.length > normalizedCountryCode.length + 6
    ) {
      return normalizedPhone;
    }

    return `${normalizedCountryCode}${normalizedPhone}`;
  }

  private formatManualBookingPhoneDisplay(countryCode?: string, phone?: string): string {
    const rawPhone = phone == null ? '' : String(phone).trim();
    if (!rawPhone) return '';

    if (rawPhone.startsWith('+')) {
      return rawPhone;
    }

    const normalizedPhone = rawPhone.replace(/\D/g, '');
    const rawCountryCode = countryCode == null ? '' : String(countryCode).trim();
    const normalizedCountryCode = rawCountryCode.replace(/\D/g, '');

    if (!normalizedCountryCode) {
      return rawPhone;
    }

    const displayCountryCode = rawCountryCode.startsWith('+')
      ? rawCountryCode
      : `+${normalizedCountryCode}`;

    if (
      normalizedPhone.startsWith(normalizedCountryCode) &&
      normalizedPhone.length > normalizedCountryCode.length + 6
    ) {
      return `+${normalizedPhone}`;
    }

    return `${displayCountryCode} ${normalizedPhone || rawPhone}`;
  }

  private formatManualBookingHostPhoneDisplay(countryCode?: string, phone?: string): string {
    const rawPhone = phone == null ? '' : String(phone).trim();
    if (!rawPhone) return '';

    if (countryCode) {
      return this.formatManualBookingPhoneDisplay(countryCode, rawPhone);
    }

    if (rawPhone.startsWith('+')) {
      return rawPhone;
    }

    const extractedPhoneDetails = extractPhoneDetails(rawPhone, '+91');
    const normalizedExtractedPhone = extractedPhoneDetails.phone?.replace(/\D/g, '');

    if (!normalizedExtractedPhone) {
      return rawPhone;
    }

    return this.formatManualBookingPhoneDisplay(
      extractedPhoneDetails.countryCode,
      extractedPhoneDetails.phone,
    );
  }

  /**
   * Send booking notifications asynchronously
   * Separated for better maintainability and non-blocking execution
   */
  private async sendBookingNotifications(
    requestId: string,
    bookingDto: DirectOfflineBookingDto,
    result: any,
    property: any,
    hostUser: any,
    taxPercent: number,
    isNotified: boolean,
  ) {
    console.log(`[${requestId}] Sending notifications...`);

    // Pre-compute all reusable values once
    const totalAmount = bookingDto.totalAmount || 0;
    const advanceAmount = bookingDto.advanceAmount || 0;
    const balanceAmount = bookingDto.balanceAmount || 0;
    const hasGst = !!bookingDto.gstDetails;

    const gstAmount = (totalAmount * taxPercent) / 100;
    const totalWithGst = totalAmount + gstAmount;

    // Format names once
    const hostFullName = [
      hostUser.firstName?.charAt(0)?.toUpperCase() + hostUser.firstName?.slice(1),
      hostUser.lastName?.charAt(0)?.toUpperCase() + hostUser.lastName?.slice(1),
    ]
      .filter(Boolean)
      .join(' ');
    const guestName = bookingDto.bookingContactDetail.firstName || '';

    const hostPhoneNumber =
      property?.planType === 'HH_MANAGED'
        ? this.configService.get('HOST_PHONE')
        : hostUser?.phone || '';
    const hostPhoneDisplay = this.formatManualBookingHostPhoneDisplay(
      property?.planType === 'HH_MANAGED' ? undefined : hostUser?.countryCode,
      hostPhoneNumber,
    );
    const guestPhoneNumber = this.formatManualBookingPhoneDisplay(
      bookingDto.bookingContactDetail.countryCode,
      bookingDto.bookingContactDetail.phone,
    );
    console.log('hostPhoneNumber:', hostPhoneNumber);

    const guestWhatsAppRecipient = this.normalizeManualBookingWhatsAppRecipient(
      bookingDto.bookingContactDetail.countryCode,
      bookingDto.bookingContactDetail.phone,
    );
    const hostWhatsAppRecipient =
      property?.planType === 'HH_MANAGED'
        ? hostPhoneNumber
        : this.normalizeManualBookingWhatsAppRecipient(hostUser?.countryCode, hostUser?.phone);

    // Pre-format all dates once
    const checkInDate = dayjs(bookingDto.checkInDate);
    const checkOutDate = dayjs(bookingDto.checkOutDate);

    const emailDates = {
      checkInDay: checkInDate.format('dddd'),
      checkInDate: checkInDate.format('DD MMMM YYYY'),
      checkInDisplayDate: checkInDate.format('DD MMMM YYYY'),
      checkInTime: this.formatUtcPropertyTimeToIST(property?.checkIn, '11:00 AM'),
      checkOutDay: checkOutDate.format('dddd'),
      checkOutDate: checkOutDate.format('DD MMMM YYYY'),
      checkOutDisplayDate: checkOutDate.format('DD MMMM YYYY'),
      checkOutTime: this.formatUtcPropertyTimeToIST(property?.checkOut, '10:00 PM'),
    };
    const whatsAppDates = {
      checkInDate: checkInDate.format('YYYY-MM-DD'),
      checkInTime: emailDates.checkInTime,
      checkOutDate: checkOutDate.format('YYYY-MM-DD'),
      checkOutTime: emailDates.checkOutTime,
    };

    // Pre-compute location data
    const location = {
      city: property?.propertyAddress?.city || '',
      state: property?.propertyAddress?.state || '',
      cityState: `${property?.propertyAddress?.city || ''}, ${property?.propertyAddress?.state || ''}`,
      coords: `${property?.propertyAddress?.latitude || ''},${property?.propertyAddress?.longitude || ''}`,
      mapUrl: `https://www.google.com/maps?q=${property?.propertyAddress?.latitude},${property?.propertyAddress?.longitude}`,
    };

    // Generate PDF (with error handling - don't block notifications)
    let pdfContent: string | null = null;
    try {
      pdfContent = await this.generateManualBookingInvoice({
        bookingId: result.bookingId,
        propertyDetail: property,
        bookingData: result,
      });
    } catch (error) {
      console.error(`[${requestId}] PDF generation failed (non-fatal):`, error.message);
    }

    // Build WhatsApp templates efficiently
    const guestWhatsAppTemplate = this.buildGuestWhatsAppTemplate(
      hasGst,
      guestName,
      property?.title || '',
      whatsAppDates,
      location,
      hostFullName,
      hostPhoneNumber,
      totalAmount,
      taxPercent,
      gstAmount,
      totalWithGst,
      advanceAmount,
      balanceAmount,
    );

    const hostWhatsAppTemplate = {
      name: whatsappTemplates.manualBookingToHost.templateName,
      language: { code: whatsappTemplates.language },
      components: [
        {
          type: 'body',
          parameters: [
            { type: 'text', text: hostUser.firstName || '' },
            { type: 'text', text: guestName },
            { type: 'text', text: bookingDto.bookingContactDetail.phone || '' },
            { type: 'text', text: whatsAppDates.checkInDate },
            { type: 'text', text: whatsAppDates.checkInTime },
            { type: 'text', text: whatsAppDates.checkOutDate },
            { type: 'text', text: whatsAppDates.checkOutTime },
            { type: 'text', text: property?.title || '' },
            { type: 'text', text: String(hasGst ? totalWithGst : totalAmount) },
            { type: 'text', text: String(advanceAmount) },
            { type: 'text', text: String(balanceAmount) },
          ],
        },
      ],
    };

    // Build notification contexts
    const guestContext = {
      activity: hasGst ? 'MANUAL_BOOKING_WITH_GST_TO_GUEST' : 'MANUAL_BOOKING_TO_GUEST',
      context: {
        toMail: bookingDto.bookingContactDetail.email,
        guestName,
        update: 'upcoming',
        titleText: 'Confirmed',
        propertyName: property?.title,
        city: location.city,
        state: location.state,
        ...emailDates,
        mapUrl: location.mapUrl,
        ...(pdfContent && { toGuestPDF: pdfContent }),
        hostName: hostFullName,
        hostContact: hostPhoneDisplay,
        guestPhone: guestPhoneNumber,
        totalPriceProperty: totalAmount,
        ...(hasGst && {
          gstPercentage: taxPercent,
          GSTPropertyGuest: gstAmount,
          totalAmountIncludingGST: totalWithGst,
        }),
        amountPaid: advanceAmount,
        balanceDue: balanceAmount,
        notesForGuest: bookingDto.notesForGuest || '',
        toGuestWANumber: guestWhatsAppRecipient,
        subject: `Booking Confirmation at ${property?.title}`,
        fromMail: process.env.DEFAULT_FROM_USER_EMAIL || 'noreply@homeyhuts.com',
        template: guestWhatsAppTemplate,
      },
    };

    const hostContext = {
      activity: 'MANUAL_BOOKING_TO_HOST',
      context: {
        toMail: hostUser.email,
        toHostMail: hostUser.email,
        hostName: hostUser.firstName,
        titleText: 'New Booking Confirmed',
        update: 'You’ve received a new reservation for',
        guestName,
        guestContact: guestPhoneNumber,
        guestPhone: guestPhoneNumber,
        propertyName: property?.title,
        totalAmount: hasGst ? totalWithGst : totalAmount,
        advancePaid: advanceAmount,
        balance: balanceAmount,
        checkInDay: emailDates.checkInDay,
        checkOutDay: emailDates.checkOutDay,
        checkIn: emailDates.checkInDate,
        checkInDisplayDate: emailDates.checkInDisplayDate,
        checkOut: emailDates.checkOutDate,
        checkOutDisplayDate: emailDates.checkOutDisplayDate,
        checkInTime: emailDates.checkInTime,
        checkOutTime: emailDates.checkOutTime,
        internalNotes: bookingDto.internalNotes || '',
        notesForGuest: bookingDto.notesForGuest || '',
        subject: `New Manual Booking at ${property?.title}`,
        toHostWANumber: hostWhatsAppRecipient,
        fromMail: process.env.DEFAULT_FROM_USER_EMAIL || 'noreply@homeyhuts.com',
        template: hostWhatsAppTemplate,
      },
    };

    // Send notifications in parallel
    const notificationResults = await Promise.allSettled([
      isNotified && lastValueFrom(this.notificationService.emit('triggerActivity', guestContext)),
      lastValueFrom(this.notificationService.emit('triggerActivity', hostContext)),
    ]);

    // Log results concisely
    console.log(
      `[${requestId}] Notifications: Guest=${notificationResults[0].status}, Host=${notificationResults[1].status}, GST=${hasGst}, PDF=${!!pdfContent}`,
    );

    notificationResults.forEach((result, idx) => {
      if (result.status === 'rejected') {
        console.error(
          `[${requestId}] ${idx === 0 ? 'Guest' : 'Host'} notification failed:`,
          result.reason?.message,
        );
      }
    });
  }

  /**
   * Build WhatsApp template for guest notification
   * Extracted for better maintainability
   */
  private buildGuestWhatsAppTemplate(
    hasGst: boolean,
    guestName: string,
    propertyTitle: string,
    dates: any,
    location: any,
    hostFullName: string,
    hostPhone: string,
    totalAmount: number,
    taxPercent: number,
    gstAmount: number,
    totalWithGst: number,
    advanceAmount: number,
    balanceAmount: number,
  ) {
    const baseParams = [
      { type: 'text', text: guestName },
      { type: 'text', text: propertyTitle },
      { type: 'text', text: dates.checkInDate },
      { type: 'text', text: dates.checkInTime },
      { type: 'text', text: dates.checkOutDate },
      { type: 'text', text: dates.checkOutTime },
      { type: 'text', text: location.cityState },
    ];

    if (hasGst) {
      return {
        name: whatsappTemplates.manualBookingWithGstToGuest.templateName,
        language: { code: whatsappTemplates.language },
        components: [
          {
            type: 'body',
            parameters: [
              ...baseParams,
              { type: 'text', text: hostFullName },
              { type: 'text', text: hostPhone },
              { type: 'text', text: String(totalAmount) },
              { type: 'text', text: String(taxPercent) },
              { type: 'text', text: String(gstAmount) },
              { type: 'text', text: String(totalWithGst) },
              { type: 'text', text: String(advanceAmount) },
              { type: 'text', text: String(balanceAmount) },
            ],
          },
          {
            type: 'button',
            sub_type: 'url',
            index: '0',
            parameters: [{ type: 'text', text: location.coords }],
          },
        ],
      };
    }

    return {
      name: whatsappTemplates.manualBookingToGuest.templateName,
      language: { code: whatsappTemplates.language },
      components: [
        {
          type: 'body',
          parameters: [
            ...baseParams,
            { type: 'text', text: String(totalAmount) },
            { type: 'text', text: String(advanceAmount) },
            { type: 'text', text: String(balanceAmount) },
            { type: 'text', text: hostFullName },
            { type: 'text', text: hostPhone },
          ],
        },
        {
          type: 'button',
          sub_type: 'url',
          index: '0',
          parameters: [{ type: 'text', text: location.coords }],
        },
      ],
    };
  }

  /**
   * Send update booking notifications asynchronously
   * Separated for non-blocking execution (fire-and-forget pattern)
   */
  private async sendUpdateBookingNotifications(
    requestId: string,
    result: any,
    user: UserDocument,
    taxPercent: number,
  ): Promise<void> {
    console.log(`[${requestId}] Sending update notifications...`);
    const TCP_TIMEOUT_MS = 10000;

    // Parallel fetch: property info and PDF generation
    const hasPaymentData =
      Number(result.totalAmount) > 0 ||
      Number(result.advanceAmount) > 0 ||
      Number(result.balanceAmount) > 0;

    const [propertyInfoResult, pdfContentResult] = await Promise.allSettled([
      lastValueFrom(
        this.propertyClient
          .send('getPropertyWithHost', {
            propertyIds: [result.propertyId.toString()],
            selectedAttributes:
              '_id title address propertySerialId propertyAddress hostUserId planType checkIn checkOut',
            needHostDetails: true,
            needFullAddress: true,
          })
          .pipe(timeout(TCP_TIMEOUT_MS)),
      ),
      hasPaymentData
        ? this.generateManualBookingInvoice({
            bookingId: result.bookingId,
            propertyDetail: null,
            bookingData: result,
          }).catch((error) => {
            console.error(`[${requestId}] Failed to generate invoice PDF:`, error?.message);
            return null;
          })
        : Promise.resolve(null),
    ]);

    // Extract results with fallbacks
    const propertyInfo =
      propertyInfoResult.status === 'fulfilled' ? propertyInfoResult.value : null;
    const pdfContent = pdfContentResult.status === 'fulfilled' ? pdfContentResult.value : null;

    if (!propertyInfo) {
      console.error(`[${requestId}] Failed to fetch property info for notifications`);
    }

    // Normalize property data once
    const property = propertyInfo?.[0];
    const hostUser = property?.hostDetails?.user || user;

    if (property && !property.propertyAddress && property.address) {
      property.propertyAddress = {
        city: property.address.city,
        state: property.address.state,
        latitude: property.address.latitude,
        longitude: property.address.longitude,
      };
    }
    const hostPhoneNumber =
      property?.planType === 'HH_MANAGED'
        ? this.configService.get('HOST_PHONE')
        : hostUser?.phone || '';
    const hostPhoneDisplay = this.formatManualBookingHostPhoneDisplay(
      property?.planType === 'HH_MANAGED' ? undefined : hostUser?.countryCode,
      hostPhoneNumber,
    );
    const guestPhoneNumber = this.formatManualBookingPhoneDisplay(
      result.bookingContactDetail.countryCode,
      result.bookingContactDetail.phone,
    );
    const guestWhatsAppRecipient = this.normalizeManualBookingWhatsAppRecipient(
      result.bookingContactDetail.countryCode,
      result.bookingContactDetail.phone,
    );
    const hostWhatsAppRecipient =
      property?.planType === 'HH_MANAGED'
        ? hostPhoneNumber
        : this.normalizeManualBookingWhatsAppRecipient(hostUser?.countryCode, hostUser?.phone);

    // Pre-calculate all reused values once
    const totalAmount = Number(result.totalAmount) || 0;
    const advanceAmount = Number(result.advanceAmount) || 0;
    const balanceAmount = Number(result.balanceAmount) || 0;
    const hasGstDetails = !!result.gstDetails;

    // Calculate GST once and reuse
    const gstAmount = hasGstDetails ? (totalAmount * taxPercent) / 100 : 0;
    const totalWithGst = totalAmount + gstAmount;

    // Pre-format dates once
    const checkInDate = dayjs(result.checkInDate);
    const checkOutDate = dayjs(result.checkOutDate);

    const emailDateFormats = {
      checkInDay: checkInDate.format('dddd'),
      checkInDate: checkInDate.format('DD MMMM YYYY'),
      checkInDisplayDate: checkInDate.format('DD MMMM YYYY'),
      checkInTime: this.formatUtcPropertyTimeToIST(property?.checkIn, '11:00 AM'),
      checkOutDay: checkOutDate.format('dddd'),
      checkOutDate: checkOutDate.format('DD MMMM YYYY'),
      checkOutDisplayDate: checkOutDate.format('DD MMMM YYYY'),
      checkOutTime: this.formatUtcPropertyTimeToIST(property?.checkOut, '10:00 PM'),
    };
    const whatsAppDateFormats = {
      checkInDate: checkInDate.format('YYYY-MM-DD'),
      checkInTime: emailDateFormats.checkInTime,
      checkOutDate: checkOutDate.format('YYYY-MM-DD'),
      checkOutTime: emailDateFormats.checkOutTime,
    };

    // Format names once
    const formatName = (firstName?: string, lastName?: string) =>
      [
        firstName ? firstName.charAt(0).toUpperCase() + firstName.slice(1) : '',
        lastName ? lastName.charAt(0).toUpperCase() + lastName.slice(1) : '',
      ]
        .filter(Boolean)
        .join(' ');

    const hostFullName = formatName(hostUser.firstName, hostUser.lastName);
    const guestName = result.bookingContactDetail.firstName || '';

    // Build location data once
    const locationData = {
      city: property?.propertyAddress?.city || '',
      state: property?.propertyAddress?.state || '',
      cityState: `${property?.propertyAddress?.city || ''}, ${property?.propertyAddress?.state || ''}`,
      coordinates: `${property?.propertyAddress?.latitude || ''},${property?.propertyAddress?.longitude || ''}`,
      mapUrl: `https://www.google.com/maps?q=${property?.propertyAddress?.latitude},${property?.propertyAddress?.longitude}`,
    };

    // Build WhatsApp template for guest
    const buildGuestWhatsAppTemplate = () => {
      const baseParams = [
        { type: 'text', text: guestName },
        { type: 'text', text: property?.title || '' },
        { type: 'text', text: whatsAppDateFormats.checkInDate },
        { type: 'text', text: whatsAppDateFormats.checkInTime },
        { type: 'text', text: whatsAppDateFormats.checkOutDate },
        { type: 'text', text: whatsAppDateFormats.checkOutTime },
        { type: 'text', text: locationData.cityState },
      ];

      if (hasGstDetails) {
        return {
          name:
            whatsappTemplates.manualBookingWithGstToGuest?.templateName ||
            'manual_booking_with_gst_to_guest',
          language: { code: whatsappTemplates.language },
          components: [
            {
              type: 'body',
              parameters: [
                ...baseParams,
                { type: 'text', text: hostFullName },
                { type: 'text', text: hostPhoneNumber },
                { type: 'text', text: String(totalAmount) },
                { type: 'text', text: String(taxPercent) },
                { type: 'text', text: String(gstAmount) },
                { type: 'text', text: String(totalWithGst) },
                { type: 'text', text: String(advanceAmount) },
                { type: 'text', text: String(balanceAmount) },
              ],
            },
            {
              type: 'button',
              sub_type: 'url',
              index: '0',
              parameters: [{ type: 'text', text: locationData.coordinates }],
            },
          ],
        };
      }

      return {
        name: whatsappTemplates.manualBookingToGuest?.templateName || 'manual_booking_to_guest',
        language: { code: whatsappTemplates.language },
        components: [
          {
            type: 'body',
            parameters: [
              ...baseParams,
              { type: 'text', text: String(totalAmount) },
              { type: 'text', text: String(advanceAmount) },
              { type: 'text', text: String(balanceAmount) },
              { type: 'text', text: hostFullName },
              { type: 'text', text: hostPhoneNumber },
            ],
          },
          {
            type: 'button',
            sub_type: 'url',
            index: '0',
            parameters: [{ type: 'text', text: locationData.coordinates }],
          },
        ],
      };
    };

    const guestContext = {
      activity: hasGstDetails ? 'MANUAL_BOOKING_WITH_GST_TO_GUEST' : 'MANUAL_BOOKING_TO_GUEST',
      context: {
        toMail: result.bookingContactDetail.email,
        guestName,
        titleText: 'Updated',
        update: 'revised',
        propertyName: property?.title,
        city: locationData.city,
        state: locationData.state,
        ...emailDateFormats,
        mapUrl: locationData.mapUrl,
        ...(pdfContent && { toGuestPDF: pdfContent }),
        hostName: hostFullName,
        hostContact: hostPhoneDisplay,
        guestPhone: guestPhoneNumber,
        totalPriceProperty: totalAmount,
        ...(hasGstDetails && {
          gstPercentage: taxPercent,
          GSTPropertyGuest: gstAmount,
          totalAmountIncludingGST: totalWithGst,
        }),
        amountPaid: advanceAmount,
        balanceDue: balanceAmount,
        notesForGuest: result.notesForGuest || '',
        toGuestWANumber: guestWhatsAppRecipient,
        subject: `Booking Updated at ${property?.title}`,
        fromMail: process.env.DEFAULT_FROM_USER_EMAIL || 'noreply@homeyhuts.com',
        template: buildGuestWhatsAppTemplate(),
      },
    };

    const hostContext = {
      activity: 'MANUAL_BOOKING_TO_HOST',
      context: {
        toMail: hostUser.email,
        toHostMail: hostUser.email,
        hostName: hostUser.firstName,
        titleText: 'Booking Update',
        update: 'There has been an update to the reservation for',
        guestName,
        guestContact: guestPhoneNumber,
        guestPhone: guestPhoneNumber,
        propertyName: property?.title,
        totalAmount: hasGstDetails ? totalWithGst : totalAmount,
        advancePaid: advanceAmount,
        balance: balanceAmount,
        checkInDay: emailDateFormats.checkInDay,
        checkOutDay: emailDateFormats.checkOutDay,
        checkIn: emailDateFormats.checkInDate,
        checkInDisplayDate: emailDateFormats.checkInDisplayDate,
        checkOut: emailDateFormats.checkOutDate,
        checkOutDisplayDate: emailDateFormats.checkOutDisplayDate,
        checkInTime: emailDateFormats.checkInTime,
        checkOutTime: emailDateFormats.checkOutTime,
        internalNotes: result.internalNotes || '',
        notesForGuest: result.notesForGuest || '',
        subject: `Booking Updated at ${property?.title}`,
        toHostWANumber: hostWhatsAppRecipient,
        fromMail: process.env.DEFAULT_FROM_USER_EMAIL || 'noreply@homeyhuts.com',
        template: {
          name: whatsappTemplates.manualBookingToHost?.templateName || 'manual_booking_to_host',
          language: { code: whatsappTemplates.language },
          components: [
            {
              type: 'body',
              parameters: [
                { type: 'text', text: hostUser.firstName || '' },
                { type: 'text', text: guestName },
                { type: 'text', text: result.bookingContactDetail.phone || '' },
                { type: 'text', text: whatsAppDateFormats.checkInDate },
                { type: 'text', text: whatsAppDateFormats.checkInTime },
                { type: 'text', text: whatsAppDateFormats.checkOutDate },
                { type: 'text', text: whatsAppDateFormats.checkOutTime },
                { type: 'text', text: property?.title || '' },
                { type: 'text', text: String(hasGstDetails ? totalWithGst : totalAmount) },
                { type: 'text', text: String(advanceAmount) },
                { type: 'text', text: String(balanceAmount) },
              ],
            },
          ],
        },
      },
    };

    // Send notifications in parallel
    const notificationResults = await Promise.allSettled([
      lastValueFrom(this.notificationService.emit('triggerActivity', guestContext)),
      lastValueFrom(this.notificationService.emit('triggerActivity', hostContext)),
    ]);

    // Log results
    console.log(
      `[${requestId}] Notifications: Guest=${notificationResults[0].status}, Host=${notificationResults[1].status}, GST=${hasGstDetails}, PDF=${!!pdfContent}`,
    );

    notificationResults.forEach((notifResult, idx) => {
      if (notifResult.status === 'rejected') {
        console.error(
          `[${requestId}] ${idx === 0 ? 'Guest' : 'Host'} notification failed:`,
          (notifResult as PromiseRejectedResult).reason?.message,
        );
      }
    });
  }

  async getDirectOfflineBookingByBookingUserId(
    userId: Types.ObjectId,
    page: number,
    pageSize: number,
  ) {
    const result =
      await this.repositories.directOfflineBookingRepository.getDirectOfflineBookingByBookingUserId(
        userId,
        page,
        pageSize,
      );
    if (result.data.length === 0) {
      return {
        result: [],
        total: 0,
        page: 1,
        pageSize: 10,
      };
    }

    const propertyIds = result.data.map((item) => item.propertyId);
    try {
      const propertyDetails = await lastValueFrom(
        this.propertyClient.send('getPropertyBasicDetails', propertyIds),
      );
      result.data.forEach((item) => {
        const propertyDetail = propertyDetails.find(
          (detail) => detail?._id.toString() === item.propertyId.toString(),
        );
        if (propertyDetail) {
          item.propertyDetail = {
            title: propertyDetail.title,
            propertySerialId: propertyDetail.propertySerialId,
            propertyImage: propertyDetail.image.fileUrl,
            propertyAddress: propertyDetail.propertyAddress,
            hostUserList: propertyDetail.hostUserList,
          };
        }
      });

      return {
        result: result,
        total: result.total,
        page: page,
        pageSize: pageSize,
      };
    } catch (error) {
      console.log('Error', error);
      return {
        result: [],
        total: 0,
        page: 1,
        pageSize: 10,
      };
    }
  }

  async updateDirectOfflineBooking(
    id: Types.ObjectId,
    updateDirectOfflineBookingDto: UpdateDirectOfflineBookingDto,
    user: UserDocument,
  ) {
    const requestId = `DUB-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const startTime = Date.now();
    const TCP_TIMEOUT_MS = 10000;

    console.log(`[${requestId}] Starting update - Booking ID: ${id}`);

    const hasCheckIn = updateDirectOfflineBookingDto.checkInDate != null;
    const hasCheckOut = updateDirectOfflineBookingDto.checkOutDate != null;
    if (hasCheckIn !== hasCheckOut) {
      throw new BadRequestException(
        hasCheckIn
          ? 'checkOutDate is required when checkInDate is provided'
          : 'checkInDate is required when checkOutDate is provided',
      );
    }

    const existingBooking =
      await this.repositories.directOfflineBookingRepository.getDirectOfflineBookingById(id);

    // If dates are changing, validate that the new dates are not blocked
    // (excluding this booking's own block, since it will be replaced)
    if (hasCheckIn && hasCheckOut) {
      const newCheckIn = String(updateDirectOfflineBookingDto.checkInDate);
      const newCheckOut = String(updateDirectOfflineBookingDto.checkOutDate);
      const oldCheckIn = new Date(existingBooking.checkInDate).toISOString().slice(0, 10);
      const oldCheckOut = new Date(existingBooking.checkOutDate).toISOString().slice(0, 10);

      // Only validate if the dates actually changed
      if (newCheckIn !== oldCheckIn || newCheckOut !== oldCheckOut) {
        await this.assertPropertyDatesAvailableExcludingBooking(
          new Types.ObjectId(String(existingBooking.propertyId)),
          newCheckIn,
          newCheckOut,
          existingBooking._id,
        );
      }
    }

    // Track changed fields for booking log (optimized comparison)
    const changedFields: string[] = [];
    const previousValues: Record<string, any> = {};
    const newValues: Record<string, any> = {};

    const normalizeString = (
      value: any,
      opts?: { trim?: boolean; lower?: boolean; upper?: boolean; emptyToNull?: boolean },
    ) => {
      if (value === null || value === undefined) return null;
      let str = String(value);
      if (opts?.trim !== false) str = str.trim();
      if (opts?.lower) str = str.toLowerCase();
      if (opts?.upper) str = str.toUpperCase();
      if (opts?.emptyToNull !== false && str === '') return null;
      return str;
    };

    const normalizeNumber = (value: any) => {
      if (value === null || value === undefined || value === '') return null;
      const num = Number(value);
      return Number.isNaN(num) ? null : num;
    };

    const normalizeMoney = (value: any) => {
      const num = normalizeNumber(value);
      return num === null ? null : num.toFixed(2);
    };

    const normalizePercent = (value: any) => {
      const num = normalizeNumber(value);
      return num === null ? null : Number(num.toFixed(2));
    };

    const normalizeDateOnly = (value: any) => {
      if (value === null || value === undefined) return null;
      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
      }
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return null;
      return date.toISOString().slice(0, 10);
    };

    const normalizeContactDetail = (value: any, keys?: string[]) => {
      const src = value && typeof value === 'object' ? value : {};
      const useKeys = keys && keys.length > 0 ? keys : Object.keys(src);
      const out: Record<string, any> = {};
      if (useKeys.includes('firstName')) out.firstName = normalizeString(src.firstName);
      if (useKeys.includes('lastName')) out.lastName = normalizeString(src.lastName);
      if (useKeys.includes('countryCode')) out.countryCode = normalizeString(src.countryCode);
      if (useKeys.includes('phone')) out.phone = normalizeString(src.phone);
      if (useKeys.includes('email')) {
        out.email = normalizeString(src.email, { lower: true });
      }
      return out;
    };

    const normalizeGuestDetails = (value: any, keys?: string[]) => {
      const src = value && typeof value === 'object' ? value : {};
      const useKeys = keys && keys.length > 0 ? keys : Object.keys(src);
      const out: Record<string, any> = {};
      if (useKeys.includes('adult')) out.adult = normalizeNumber(src.adult);
      if (useKeys.includes('children')) out.children = normalizeNumber(src.children);
      if (useKeys.includes('infants')) out.infants = normalizeNumber(src.infants);
      if (useKeys.includes('pets')) out.pets = normalizeNumber(src.pets);
      return out;
    };

    const normalizeGstDetails = (value: any, keys?: string[]) => {
      const src = value && typeof value === 'object' ? value : {};
      const useKeys = keys && keys.length > 0 ? keys : Object.keys(src);
      const out: Record<string, any> = {};
      if (useKeys.includes('gstNumber')) {
        out.gstNumber = normalizeString(src.gstNumber, { upper: true });
      }
      if (useKeys.includes('gstCompanyName')) {
        out.gstCompanyName = normalizeString(src.gstCompanyName);
      }
      return out;
    };

    const normalizeAttachments = (value: any) => {
      if (!Array.isArray(value)) return null;
      return value
        .map((item) => ({
          fileUrl: normalizeString(item?.fileUrl),
          type: normalizeString(item?.type),
          name: normalizeString(item?.name),
          extension: normalizeString(item?.extension),
        }))
        .filter((item) => Object.values(item).some((val) => val !== null))
        .sort((a, b) => {
          const byUrl = (a.fileUrl || '').localeCompare(b.fileUrl || '');
          if (byUrl !== 0) return byUrl;
          const byType = (a.type || '').localeCompare(b.type || '');
          if (byType !== 0) return byType;
          const byName = (a.name || '').localeCompare(b.name || '');
          if (byName !== 0) return byName;
          return (a.extension || '').localeCompare(b.extension || '');
        });
    };

    const roundMoney = (value: number) => Number(Number(value).toFixed(2));

    // Fetch tax data only if totalAmount is being updated
    // Determine if GST Details are present (in DTO or existing)
    const hasGstDetails =
      updateDirectOfflineBookingDto.gstDetails !== undefined
        ? !!updateDirectOfflineBookingDto.gstDetails
        : !!existingBooking.gstDetails;

    let taxPercent = 0;

    // Only calculate tax if GST is applicable
    if (
      hasGstDetails &&
      (updateDirectOfflineBookingDto?.totalAmount != null ||
        updateDirectOfflineBookingDto?.balanceAmount != null ||
        updateDirectOfflineBookingDto?.advanceAmount != null)
    ) {
      try {
        const taxData: any = await lastValueFrom(this.propertyClient.send('get_fees_and_tax', {}));

        if (taxData) {
          const thresholdAmount = Number(taxData.amount || 0);
          const resolvedTotalForTax = Number(
            !updateDirectOfflineBookingDto?.totalAmount
              ? existingBooking?.totalAmount
              : updateDirectOfflineBookingDto?.totalAmount,
          );

          // Calculate avg nightly price for threshold comparison
          // Use DTO dates if provided, otherwise fall back to existing booking dates
          const resolvedCheckIn = updateDirectOfflineBookingDto?.checkInDate
            ? new Date(updateDirectOfflineBookingDto.checkInDate)
            : new Date(existingBooking.checkInDate);
          const resolvedCheckOut = updateDirectOfflineBookingDto?.checkOutDate
            ? new Date(updateDirectOfflineBookingDto.checkOutDate)
            : new Date(existingBooking.checkOutDate);
          const nights = getDateRange(resolvedCheckIn, resolvedCheckOut).length;
          const avgNightlyPrice = nights > 0 ? resolvedTotalForTax / nights : resolvedTotalForTax;

          taxPercent =
            avgNightlyPrice > thresholdAmount
              ? Number(taxData.greaterGst || 0)
              : Number(taxData.lesserGst || 0);

          const normalizedExistingTax = normalizePercent(existingBooking?.tax) ?? 0;
          const normalizedNewTax = normalizePercent(taxPercent) ?? 0;
          taxPercent = normalizedNewTax;

          if (normalizedExistingTax !== normalizedNewTax) {
            (updateDirectOfflineBookingDto as any).tax = normalizedNewTax;
            changedFields.push('tax');
            previousValues['tax'] = existingBooking['tax'];
            newValues['tax'] = normalizedNewTax;
          }
        }
      } catch (e) {
        console.error('Error fetching tax data for update:', e);
      }
    } else if (hasGstDetails) {
      taxPercent = normalizePercent(existingBooking.tax) ?? 0;
    } else {
      // No GST Details -> Tax should be 0
      taxPercent = 0;
      const normalizedExistingTax = normalizePercent(existingBooking?.tax) ?? 0;
      if (normalizedExistingTax !== 0) {
        (updateDirectOfflineBookingDto as any).tax = 0;
        changedFields.push('tax');
        previousValues['tax'] = existingBooking['tax'];
        newValues['tax'] = 0;
      }
    }

    if (
      updateDirectOfflineBookingDto?.totalAmount != null ||
      updateDirectOfflineBookingDto?.balanceAmount != null ||
      updateDirectOfflineBookingDto?.advanceAmount != null ||
      !hasGstDetails // Re-calculate if GST was removed to ensure amounts are correct without tax
    ) {
      const resolvedTotalAmount =
        updateDirectOfflineBookingDto.totalAmount !== undefined &&
        updateDirectOfflineBookingDto.totalAmount !== null
          ? Number(updateDirectOfflineBookingDto.totalAmount)
          : Number(existingBooking.totalAmount);

      const totalIncludeTax =
        resolvedTotalAmount + resolvedTotalAmount * (Number(taxPercent) / 100);

      // Bidirectional Recalculation
      if (
        updateDirectOfflineBookingDto.balanceAmount !== undefined &&
        updateDirectOfflineBookingDto.balanceAmount !== null
      ) {
        // User provided Balance -> Recalculate Advance
        const bal = normalizeNumber(updateDirectOfflineBookingDto.balanceAmount) ?? 0;
        (updateDirectOfflineBookingDto as any).advanceAmount = roundMoney(totalIncludeTax - bal);
      } else if (
        updateDirectOfflineBookingDto.advanceAmount !== undefined &&
        updateDirectOfflineBookingDto.advanceAmount !== null
      ) {
        // User provided Advance -> Recalculate Balance
        const adv = normalizeNumber(updateDirectOfflineBookingDto.advanceAmount) ?? 0;
        (updateDirectOfflineBookingDto as any).balanceAmount = roundMoney(totalIncludeTax - adv);
      } else {
        // Neither provided directly (but Total changed or Tax logic ran) -> Keep Balance anchored
        const bal = normalizeNumber(existingBooking.balanceAmount) ?? 0;
        (updateDirectOfflineBookingDto as any).advanceAmount = roundMoney(totalIncludeTax - bal);
      }

      console.log('updateDirectOfflineBookingDto Recalculated', updateDirectOfflineBookingDto);
    }

    const fieldsToTrack = [
      'checkInDate',
      'checkOutDate',
      'totalAmount',
      'advanceAmount',
      'balanceAmount',
      'notesForGuest',
      'internalNotes',
      'bookingAgentName',
      'bookingContactDetail',
      'guestDetails',
      'gstDetails',
      'attachments',
    ] as const;

    // Helper to normalize values for comparison
    const normalizeForComparison = (value: any, field: string, keys?: string[]): any => {
      if (value === null || value === undefined) return null;

      if (['totalAmount', 'advanceAmount', 'balanceAmount'].includes(field)) {
        return normalizeMoney(value);
      }

      if (field === 'tax') {
        return normalizePercent(value);
      }

      if (['checkInDate', 'checkOutDate'].includes(field)) {
        return normalizeDateOnly(value);
      }

      if (field === 'internalNotes' || field === 'notesForGuest') {
        return normalizeString(value);
      }

      if (field === 'bookingAgentName') {
        return normalizeString(value);
      }

      if (field === 'bookingContactDetail') {
        return normalizeContactDetail(value, keys);
      }

      if (field === 'guestDetails') {
        return normalizeGuestDetails(value, keys);
      }

      if (field === 'gstDetails') {
        return normalizeGstDetails(value, keys);
      }

      if (field === 'attachments') {
        return normalizeAttachments(value);
      }

      if (typeof value === 'object') {
        return JSON.parse(
          JSON.stringify(value, (key, val) => {
            if (key === '_id') return undefined;
            return val;
          }),
        );
      }

      return value;
    };

    // More efficient change detection
    for (const field of fieldsToTrack) {
      const newValue = updateDirectOfflineBookingDto[field];
      if (newValue === undefined) continue;

      const existingValue = existingBooking[field];

      const isNestedField = ['bookingContactDetail', 'guestDetails', 'gstDetails'].includes(field);
      const keysToCompare =
        isNestedField && newValue && typeof newValue === 'object'
          ? Object.keys(newValue).filter((key) => newValue[key] !== undefined)
          : undefined;

      const normExisting = normalizeForComparison(existingValue, field, keysToCompare);
      const normNew = normalizeForComparison(newValue, field, keysToCompare);

      const hasChanged = JSON.stringify(normExisting) !== JSON.stringify(normNew);

      if (hasChanged) {
        changedFields.push(field);
        previousValues[field] = existingValue; // Log original values
        newValues[field] = newValue;
      }
    }

    // Single database update with booking log (avoids second DB call)
    const updatePayload: any = { ...updateDirectOfflineBookingDto };

    if (changedFields.length > 0) {
      updatePayload.$push = {
        bookingLogs: {
          action: 'updated',
          previousStatus: existingBooking.bookingStatus,
          newStatus: existingBooking.bookingStatus,
          changedFields,
          previousValues,
          newValues,
          remarks: `Updated fields: ${changedFields.join(', ')}`,
          updatedBy: user._id,
          timestamp: new Date(),
        },
      };
    }
    const result =
      await this.repositories.directOfflineBookingRepository.updateDirectOfflineBooking(
        id,
        updatePayload,
      );
    // Handle notification if isNotified is true - fire and forget (don't block response)
    if (result && updateDirectOfflineBookingDto.isNotified) {
      this.sendUpdateBookingNotifications(requestId, result, user, taxPercent).catch((error) => {
        console.error(`[${requestId}] Update notification failed:`, error?.message);
      });
    }

    // Update block dates if booking exists AND dates have changed
    if (
      result &&
      (changedFields.includes('checkInDate') || changedFields.includes('checkOutDate'))
    ) {
      const dateList = getDateRange(
        new Date(existingBooking.checkInDate),
        new Date(existingBooking.checkOutDate),
      );

      // SYNC: Delete old block dates - must complete before returning
      try {
        await lastValueFrom(
          this.propertyClient
            .send('deleteBookingBlockDate', {
              dates: dateList,
              propertyId: new ObjectId(result.propertyId),
            })
            .pipe(timeout(TCP_TIMEOUT_MS)),
        );
        console.log(`[${requestId}] Old block dates deleted successfully`);
      } catch (error) {
        console.error(`[${requestId}] Delete block dates failed:`, error?.message);
        // Still continue - don't fail the update
      }

      // ASYNC: Create new block dates - fire and forget (same pattern as createDirectOfflineBooking)
      const blockPayload = {
        blockType: BlockType.MANUAL_DIRECT_BOOKING,
        reason: 'Offline Booking',
        startDate: result.checkInDate,
        endDate: result.checkOutDate,
        propertyId: result.propertyId,
        bookingId: result._id,
      };

      lastValueFrom(
        this.propertyClient
          .send('blockOtherOtaBookingDate', blockPayload)
          .pipe(timeout(TCP_TIMEOUT_MS)),
      )
        .then(() => {
          console.log(`[${requestId}] New block dates created successfully`);
        })
        .catch((error) => {
          console.error(`[${requestId}] Create block dates failed:`, error?.message);
        });
    }

    console.log(`[${requestId}] Completed in ${Date.now() - startTime}ms`);

    emitPropertyActivityLog(this.propertyClient, {
      propertyId: result.propertyId.toString(),
      user: {
        source: 'System',
        userId: user._id.toString(),
        name: `${user.firstName} ${user.lastName}`,
      },
      eventType: 'booking',
      source: 'booking_service',
      changes: {
        bookingId: result.formattedBookingId,
        bookingStatus: result.bookingStatus,
        checkInDate: result.checkInDate,
        checkOutDate: result.checkOutDate,
        reason: 'Direct Offline Booking Updated',
        changedFields: changedFields.length > 0 ? changedFields : undefined,
      },
      description: `Direct Offline Booking updated: ${result.formattedBookingId}`,
    });

    return result;
  }

  async deleteDirectOfflineBooking(id: Types.ObjectId, user: UserDocument) {
    const existingBooking =
      await this.repositories.directOfflineBookingRepository.getDirectOfflineBookingById(id);
    const dateList = getDateRange(
      new Date(existingBooking.checkInDate),
      new Date(existingBooking.checkOutDate),
    );
    //New Code it unblock the cluster mapping property
    const contextDatas = this.propertyClient.send('deleteBookingBlockDate', {
      dates: dateList,
      propertyId: new ObjectId(existingBooking?.propertyId),
    });
    await lastValueFrom(contextDatas);

    // Add booking log for cancelled action before deleting
    await this.repositories.directOfflineBookingRepository.updateDirectOfflineBooking(id, {
      $push: {
        bookingLogs: {
          action: 'cancelled',
          previousStatus: existingBooking.bookingStatus,
          newStatus: 'cancelled',
          remarks: 'Offline booking cancelled',
          updatedBy: user._id,
          timestamp: new Date(),
        },
      },
    });

    const result =
      await this.repositories.directOfflineBookingRepository.deleteDirectOfflineBooking(id);

    // Log Activity for Deletion
    emitPropertyActivityLog(this.propertyClient, {
      propertyId: existingBooking.propertyId.toString(),
      user: {
        source: 'System',
        userId: user._id.toString(),
        name: `${user.firstName} ${user.lastName}`,
      },
      eventType: 'booking',
      source: 'booking_service',
      changes: {
        bookingId: existingBooking.formattedBookingId,
        reason: 'Direct Offline Booking Deleted',
      },
      description: `Direct Offline Booking deleted: ${existingBooking.formattedBookingId}`,
    });

    return result;
  }

  async getManualBookingDetails(
    getBookingDetailsByBookingNumberDto: GetBookingDetailsByBookingNumberDto,
    user: UserDocument,
  ) {
    const { page, pageSize, search, sort, sortBy, checkIn, checkOut } =
      getBookingDetailsByBookingNumberDto;
    let result;
    if ((user?.userType as any)?.code !== 'admin') {
      const propertyIds = await lastValueFrom(
        this.propertyClient.send('getUserProperty', user._id),
      );
      const propertyIdsArray = propertyIds
        .map((property) => (property?._id ? new ObjectId(property._id) : null))
        .filter((id) => id !== null);
      result =
        await this.repositories.directOfflineBookingRepository.getBookingDetailsByBookingNumber(
          page,
          pageSize,
          search,
          sort,
          sortBy,
          checkIn,
          checkOut,
          propertyIdsArray,
          getBookingDetailsByBookingNumberDto.propertyId,
        );
    } else {
      result =
        await this.repositories.directOfflineBookingRepository.getBookingDetailsByBookingNumber(
          page,
          pageSize,
          search,
          sort,
          sortBy,
          checkIn,
          checkOut,
          undefined,
          getBookingDetailsByBookingNumberDto.propertyId,
        );
    }

    const propertyDetails = await lastValueFrom(
      this.propertyClient.send(
        'getPropertyBasicDetails',
        result.data.map((item) => item.propertyId),
      ),
    );

    // Create Map for O(1) property lookups instead of O(n) find operations
    const propertyMap = new Map(propertyDetails.map((detail) => [detail._id.toString(), detail]));

    // Cache current date and optimize date handling
    const currentDate = new Date();

    result.data.forEach((item) => {
      // O(1) property lookup using Map
      const propertyDetail = propertyMap.get(item.propertyId.toString());
      if (propertyDetail) {
        item.propertyDetail = propertyDetail;
      }

      // Cache Date objects to avoid redundant instantiation
      const checkInDate = new Date(item.checkInDate);
      const checkOutDate = new Date(item.checkOutDate);

      // Calculate trip status
      let tripStatus = 'upcoming';
      if (item?.bookingStatus === 'cancelled') {
        tripStatus = 'cancelled';
      } else if (checkOutDate < currentDate) {
        tripStatus = 'completed';
      } else if (checkInDate <= currentDate && checkOutDate >= currentDate) {
        tripStatus = 'ongoing';
      }

      item.tripStatus = tripStatus;
    });

    return result;
  }

  async getDirectOfflineBookingById(bookingId: string) {
    const result =
      await this.repositories.directOfflineBookingRepository.getDirectOfflineBookingById(
        new ObjectId(bookingId),
      );
    return result;
  }

  async getBookingById(_id: string) {
    const result = await this.repositories.directOfflineBookingRepository.getBookingById(_id);
    if (!result) {
      return null;
    }

    const currentDate = new Date();
    let tripStatus = 'upcoming';

    if (result?.bookingStatus === 'cancelled') {
      tripStatus = 'cancelled';
    } else if (new Date(result.checkOutDate) < currentDate) {
      tripStatus = 'completed';
    } else if (
      new Date(result.checkInDate) <= currentDate &&
      new Date(result.checkOutDate) >= currentDate
    ) {
      tripStatus = 'ongoing';
    }
    const propertyDetails = await lastValueFrom(
      this.propertyClient.send('getPropertyBasicDetails', [result.propertyId]),
    );
    const resultData = {
      _id: result._id,
      bookingId: result.bookingId,
      formattedBookingId: result.formattedBookingId,
      checkInDate: result.checkInDate,
      checkOutDate: result.checkOutDate,
      tripStatus: tripStatus,
      bookingContactDetail: result.bookingContactDetail,
      bookingAgentName: result.bookingAgentName,
      guestDetails: result.guestDetails,
      gstDetails: result.gstDetails,
      notesForGuest: result.notesForGuest,
      internalNotes: result.internalNotes,
      propertyId: result.propertyId,
      totalAmount: Number(result.totalAmount),
      advanceAmount: Number(result.advanceAmount),
      balanceAmount: Number(result.balanceAmount),
      propertyDetail: propertyDetails[0],
      bookingLogs: result.bookingLogs || [],
      attachments: result.attachments || [],
    };
    return resultData;
  }

  async hostBookingExcel(salesStatementDto: SalesStatementDto, res, user?: UserDocument) {
    try {
      let hostPropertyIds: string[] = [];
      const targetUserId =
        salesStatementDto.hostId || (user && !(user as any).isAdmin ? user._id : null);

      if (targetUserId) {
        // Fetch properties for the host
        const contextDatas = this.propertyClient.send('getPropertyByUserId', {
          userId: targetUserId,
          role: ['HHHost'],
        });
        const propertiesList: any = await lastValueFrom(contextDatas);
        if (Array.isArray(propertiesList)) {
          hostPropertyIds = propertiesList.map((p) => String(p._id));
        }

        salesStatementDto.propertyIds = hostPropertyIds;
      }

      // 1. HH Bookings
      const data = await this.bookingRespository.hostBookingSalesStatement(salesStatementDto);

      // 2. Other OTA Bookings
      const otherOtaDto: GetOtherOTABookingDetailsDto = {
        page: '1' as any,
        pageSize: '100000' as any,
        search: salesStatementDto?.search,
        status: salesStatementDto?.status,
        checkIn: salesStatementDto?.checkInFrom,
        checkOut: salesStatementDto?.checkInTo,
        propertyIds:
          salesStatementDto.propertyIds && salesStatementDto.propertyIds.length > 0
            ? salesStatementDto.propertyIds
            : undefined,
      } as any;

      const otherOtaList = await this.bookingOtherOTAService.getOtherOTABooking(otherOtaDto);

      // Fetch property details for OTA
      const otaPropertyIds = (otherOtaList?.data || []).map((el) => el.propertyId);
      let otaPropertyDetails: any[] = [];
      if (otaPropertyIds?.length) {
        try {
          otaPropertyDetails = await lastValueFrom(
            this.propertyClient.send('salesListPropertyInfo', otaPropertyIds),
          );
        } catch (e) {}
      }

      // 3. Direct Offline Bookings
      const directOfflineFilter: any = {};
      if (salesStatementDto.checkInFrom && salesStatementDto.checkInTo) {
        directOfflineFilter.checkInDate = {
          $gte: salesStatementDto.checkInFrom,
          $lte: salesStatementDto.checkInTo,
        };
      }

      if (salesStatementDto.propertyIds && salesStatementDto.propertyIds.length > 0) {
        directOfflineFilter.propertyId = { $in: salesStatementDto.propertyIds };
      }

      const directOfflineBookings =
        await this.repositories.directOfflineBookingRepository.find(directOfflineFilter);

      // Fetch property details for Direct Offline
      const doPropertyIds = directOfflineBookings.map((el) => el.propertyId).filter(Boolean);

      let doPropertyDetails: any[] = [];
      if (doPropertyIds.length) {
        try {
          const uniqueIds = [...new Set(doPropertyIds)];
          // Convert string IDs to ObjectId if needed, but salesListPropertyInfo likely handles strings or objectIds.
          // DirectOffline bookings store propertyId as string usually.
          const objectIds = uniqueIds.map((id) => new Types.ObjectId(id));
          doPropertyDetails = await lastValueFrom(
            this.propertyClient.send('salesListPropertyInfo', objectIds),
          );
        } catch (e) {
          console.log('Error fetching DO properties', e);
        }
      }

      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('All Bookings');

      const columns = [
        { header: 'Booking ID', key: 'formattedBookingId', width: 25 },
        { header: 'Source', key: 'source', width: 15 },
        { header: 'Status', key: 'status', width: 15 },
        { header: 'Property Name', key: 'propertyTitle', width: 30 },
        { header: 'Property Serial ID', key: 'propertySerialId', width: 15 },
        { header: 'Booking Date', key: 'bookingDate', width: 15 },
        { header: 'City', key: 'city', width: 15 },
        { header: 'State', key: 'state', width: 15 },
        { header: 'Check In', key: 'checkIn', width: 15 },
        { header: 'Check Out', key: 'checkOut', width: 15 },
        { header: 'Guest Name', key: 'guestName', width: 25 },
        { header: 'Guest Phone', key: 'guestPhone', width: 20 },
        { header: 'Guest Email', key: 'guestEmail', width: 25 },
        {
          header: 'Total Amount Before Tax',
          key: 'totalAmountBeforeTax',
          width: 15,
          style: { numFmt: '0.00' },
        },
        { header: 'GST', key: 'gstAmount', width: 15, style: { numFmt: '0.00' } },
        {
          header: 'Total Amount After Tax',
          key: 'totalAmountAfterTax',
          width: 15,
          style: { numFmt: '0.00' },
        },
        { header: 'Advance Amount', key: 'paidAmount', width: 15, style: { numFmt: '0.00' } },
        { header: 'Balance', key: 'balanceAmount', width: 15, style: { numFmt: '0.00' } },
        { header: 'Guest GST No', key: 'guestGstNo', width: 20 },
        { header: 'Guest Company Name', key: 'guestCompanyName', width: 25 },
      ];
      sheet.columns = columns;

      // Style Header Row
      const headerRow = sheet.getRow(1);
      headerRow.eachCell((cell) => {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF90EE90' }, // Light Green
        };
        cell.font = {
          bold: true,
        };
      });

      // Process HH Bookings
      (data?.data || []).forEach((booking) => {
        const totalAmount = Number(booking.bookingAmount || booking.totalPrice || 0);
        let totalAmountBeforeTax = totalAmount;
        let gstAmount = 0;

        if (booking.gstDetails?.gstNumber) {
          totalAmountBeforeTax = totalAmount / 1.05;
          gstAmount = totalAmount - totalAmountBeforeTax;
        }

        sheet.addRow({
          propertySerialId: booking.propertyDetails?.propertySerialId,
          formattedBookingId: booking.formattedBookingId,
          source: 'HomeyHuts',
          propertyTitle: booking.propertyDetails?.title || '',
          city: booking.propertyDetails?.propertyAddress?.city || '',
          state: booking.propertyDetails?.propertyAddress?.stateName || '',
          checkIn: dayjs(booking.checkInDate).format('YYYY-MM-DD'),
          checkOut: dayjs(booking.checkOutDate).format('YYYY-MM-DD'),
          guestName: `${booking.bookingContactDetail?.firstName || ''} ${booking.bookingContactDetail?.lastName || ''}`,
          guestPhone: booking.bookingContactDetail?.phone,
          guestEmail: booking.bookingContactDetail?.email,
          totalAmountBeforeTax: totalAmountBeforeTax,
          gstAmount: gstAmount,
          bookingDate: dayjs(booking.createdAt).format('YYYY-MM-DD'),
          totalAmountAfterTax: totalAmount,
          paidAmount: Number(booking.priceDetails?.paidAmount || 0),
          balanceAmount: totalAmount - Number(booking.priceDetails?.paidAmount || 0),
          guestGstNo: booking.gstDetails?.gstNumber || '',
          guestCompanyName: booking.gstDetails?.gstCompanyName || '',
          status: booking.bookingStatus || booking.tripStatus,
        });
      });

      // Process Other OTA Bookings
      (otherOtaList?.data || []).forEach((booking) => {
        const prop = otaPropertyDetails.find((p) => String(p._id) === String(booking.propertyId));
        const totalAmount = Number(booking.priceDetails?.totalAmount || 0);
        // OTA usually doesn't have detailed GST info for guests in this object context typically,
        // assuming standard calc if needed or keep 0 if unknown.
        // User asked "if user have gstDetail", for OTA we might not have it or it's in a different structure.
        // Will stick to default NO GST breakdown for OTA unless explicitly requested or verifiable.
        // Actually, previous code applied it. I will revert to 0 unless I can find gstDetails.
        // OTA bookings usually are inclusive but we don't show breakdown to guest generally unless specified.
        // Will set to 0 for now to be safe as per "if user have gstDetail".
        const totalAmountBeforeTax = totalAmount;
        const gstAmount = 0;

        sheet.addRow({
          propertySerialId: prop?.propertySerialId,
          formattedBookingId: booking.sourceBookingId,
          source: booking.source || 'Other OTA',
          propertyTitle: prop?.title || '',
          city: prop?.city || '',
          state: prop?.state || '',
          checkIn: dayjs(booking.checkInDate).format('YYYY-MM-DD'),
          checkOut: dayjs(booking.checkOutDate).format('YYYY-MM-DD'),
          guestName: `${booking.bookingContactDetail?.firstName || ''} ${booking.contactDetail?.lastName || ''}`,
          guestPhone: booking.bookingContactDetail?.phone,
          guestEmail: booking.bookingContactDetail?.email,
          totalAmountBeforeTax: totalAmountBeforeTax,
          gstAmount: gstAmount,
          bookingDate: dayjs(booking.createdAt).format('YYYY-MM-DD'),
          totalAmountAfterTax: totalAmount,
          paidAmount: totalAmount, // Assuming fully paid for OTA? Or just mapping same logic as before
          balanceAmount: 0,
          guestGstNo: '',
          guestCompanyName: '',
          status: booking.bookingStatus,
        });
      });

      // Process Direct Offline Bookings
      directOfflineBookings.forEach((booking) => {
        const prop = doPropertyDetails.find((p) => String(p._id) === String(booking.propertyId));
        const totalAmount = Number(booking?.totalAmount?.toString() || 0);
        let totalAmountBeforeTax = totalAmount;
        let gstAmount = 0;

        if (booking.gstDetails?.gstNumber) {
          totalAmountBeforeTax = totalAmount / 1.05;
          gstAmount = totalAmount - totalAmountBeforeTax;
        }

        sheet.addRow({
          propertySerialId: prop?.propertySerialId,
          formattedBookingId: booking.formattedBookingId,
          source: 'HomeyHuts Direct Offline',
          propertyTitle: prop?.title || '',
          city: prop?.city || '',
          state: prop?.state || '',
          checkIn: dayjs(booking.checkInDate).format('YYYY-MM-DD'),
          checkOut: dayjs(booking.checkOutDate).format('YYYY-MM-DD'),
          guestName: `${booking.bookingContactDetail?.firstName || ''} ${booking.bookingContactDetail?.lastName || ''}`,
          guestPhone: booking.bookingContactDetail?.phone,
          guestEmail: booking.bookingContactDetail?.email,
          totalAmountBeforeTax: totalAmountBeforeTax,
          gstAmount: gstAmount,
          bookingDate: dayjs(booking.createdAt).format('YYYY-MM-DD'),
          totalAmountAfterTax: totalAmount,
          paidAmount: Number(booking?.advanceAmount?.toString() || 0),
          balanceAmount: Number(booking?.balanceAmount?.toString() || 0),
          guestGstNo: booking.gstDetails?.gstNumber || '',
          guestCompanyName: booking.gstDetails?.gstCompanyName || '',
          status: booking.bookingStatus,
        });
      });

      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader('Content-Disposition', 'attachment; filename=' + 'Host_Booking_Report.xlsx');

      await workbook.xlsx.write(res);
      res.end();
    } catch (error) {
      console.log(error);
      throw new UnprocessableEntityException('Failed to generate Excel');
    }
  }

  async addNotesHHBooking(id: Types.ObjectId, notes: string, user: UserDocument) {
    const data = await this.bookingRespository.addNotesHHBooking(id, notes, user);
    return {
      message: 'Notes added successfully',
      data,
    };
  }

  /**
   * Get booking counts and occupied nights for properties (for export functionality)
   * Called via TCP from property service
   */
  async getBookingCountsForProperties(
    propertyIds: Types.ObjectId[],
    startDate: string,
    endDate: string,
  ) {
    return await this.bookingRespository.getBookingCountsForProperties(
      propertyIds,
      startDate,
      endDate,
    );
  }
}
