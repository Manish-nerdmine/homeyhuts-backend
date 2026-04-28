// Common utilities fuctions
import dayjs from 'dayjs';
import tz from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';
import { Response } from 'express';
import moment from 'moment-timezone';

dayjs.extend(utc);
dayjs.extend(tz);

export const getRandomCharacter = (length) => {
  let result = '';
  const symbols = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890';
  for (let i = 0; i < length; i++) {
    result += symbols.charAt(Math.floor(Math.random() * symbols.length));
  }
  return result;
};

export const sendResponse = (message: string, data: Record<string, any> = {}) => {
  data.message = message;
  return data;
};

export const generateRandoneOtp = () => {
  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  return otp;
};

export const generateRandomString = (length) => {
  const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';

  for (let i = 0; i < length; i++) {
    const randomIndex = Math.floor(Math.random() * length);
    result += characters.charAt(randomIndex);
  }

  return result;
};

export const calculateCenterLocation = ({
  neLat,
  neLng,
  swLat,
  swLng,
}: {
  neLat: number;
  neLng: number;
  swLat: number;
  swLng: number;
}): { lat: number; lng: number } => {
  const centerLat = (neLat + swLat) / 2;
  const centerLng = (neLng + swLng) / 2;

  return { lat: centerLat, lng: centerLng };
};

export const convertMtrToRadian = (mtr: number) => mtr / (6371 * 1000);

// export const finalPrice = (
//   price: string,
//   numberOfDays: string,
//   cleaningFees: number,
//   serviceFeesPercentage: number,
//   gstPercentage: number,
// ) => {
//   const subtotal = parseInt(price) * parseInt(numberOfDays) + cleaningFees;

//   const serviceFees = (subtotal * serviceFeesPercentage) / 100;
//   const gst = (subtotal * gstPercentage) / 100;

//   const total = subtotal + serviceFees + gst;

//   return { total: total, serviceFees: serviceFees, gst: gst };
// };

export const addDays = (date: Date, days: number) => {
  const d = new Date(date.valueOf());
  d.setDate(d.getDate() + days);
  return d;
};

export const countDaysBetweenDates = (date1: Date, date2: Date) => {
  const firstDate = new Date(date1);
  const secondDate = new Date(date2);

  // Calculate the difference in time
  const timeDifference = Math.abs(secondDate.getTime() - firstDate.getTime());

  // Convert time difference from milliseconds to days
  const daysDifference = Math.ceil(timeDifference / (1000 * 60 * 60 * 24));

  return daysDifference;
};

export const convertToISTDateTime = (date) => {
  const momentUtcTime = moment.utc(date);
  // Convert the parsed time to IST
  const istTime = momentUtcTime.tz('Asia/Kolkata');

  // Format the IST time back to 12-hour format
  return istTime.format('DD MMM YYYY, h:mm A');
};

export const convertToIST = (time) => {
  const momentUtcTime = moment.utc(time, 'HH:mm');
  // Convert the parsed time to IST
  const istTime = momentUtcTime.tz('Asia/Kolkata');

  // Format the IST time back to 12-hour format
  return istTime.format('hh:mm A');
};

export const expireTimeIST = (time) => {
  // Parse the input time in UTC
  const momentUtcTime = moment.utc(time, 'HH:mm');

  // Convert UTC time to IST
  let istTime = momentUtcTime.tz('Asia/Kolkata');

  // Add 8 hours
  istTime = istTime.add(12, 'hours');

  // Return the formatted IST time in 12-hour format
  return istTime.format('hh:mm A');
};

export const getUserTime = (time = new Date()) => {
  return dayjs.utc(time).tz('Asia/Calcutta');
};

export const getUserTimeinMilliSecond = (time = new Date()) => {
  return getUserTime(time).valueOf() * 1000;
};

export const convertDateIntoDays = (startDate: Date, endDate: Date): number => {
  const differenceInTime = endDate.getTime() - startDate.getTime();

  const differenceInDays = differenceInTime / (1000 * 3600 * 24);

  return Math.ceil(differenceInDays);
};

export const getSpecificDates = (fromDate: string | Date, toDate: string | Date, days: string[]) => {
  console.log('fromDate', fromDate, 'toDate', toDate, 'days', days);
  const specificDates: string[] = [];
  let currentDate = dayjs(fromDate);
  const endDate = dayjs(toDate);

  // Validate inputs
  if (!currentDate.isValid() || !endDate.isValid()) {
    throw new Error('Invalid date format');
  }

  if (!Array.isArray(days) || days.length === 0) {
    throw new Error('Days must be a non-empty array');
  }

  // Normalize days array to lowercase
  const normalizedDays = days.map(day => day.toLowerCase());

  while (currentDate.isBefore(endDate) || currentDate.isSame(endDate, 'day')) {
    const dayOfWeek = currentDate.format('dddd').toLowerCase();

    if (normalizedDays.includes(dayOfWeek)) {
      specificDates.push(currentDate.format('YYYY-MM-DD'));
    }

    currentDate = currentDate.add(1, 'day');
  }

  if (specificDates.length === 0) {
    console.warn('No dates found matching the specified days');
  }

  return specificDates;
};

export const addPadding = (toPad: string, padChar: string = '0', length: number = 5) => {
  return toPad.padStart(length, padChar);
};

export const pdfGenerator = async (htmlContent: string, res?: Response): Promise<string | void> => {
  if (res) {
    res.setHeader('Content-Type', 'text/html');
    res.send(htmlContent);
  } else {
    return htmlContent;
  }
};

/**
 * Extracts country code and phone number from a phone number string
 * @param phoneNumber - Phone number string (can be with or without country code)
 * @param defaultCountryCode - Default country code to use if extraction fails (default: '+91')
 * @returns Object containing countryCode and phone number
 */
export const extractPhoneDetails = (
  phoneNumber: string | null | undefined,
  defaultCountryCode: string = '+91',
): { countryCode: string; phone: string } => {
  try {
    // Handle null, undefined, or empty strings
    if (!phoneNumber || typeof phoneNumber !== 'string' || phoneNumber.trim() === '') {
      return { countryCode: defaultCountryCode, phone: '' };
    }

    // Import parsePhoneNumber from libphonenumber-js
    const { parsePhoneNumber } = require('libphonenumber-js');

    // Clean the number first - safely handle any string operations
    let cleanedNumber: string;
    try {
      cleanedNumber = phoneNumber.replace(/\s+/g, '').trim();
    } catch (error) {
      // If string operations fail, return default
      return { countryCode: defaultCountryCode, phone: phoneNumber };
    }

    // If cleaned number is empty, return early
    if (!cleanedNumber) {
      return { countryCode: defaultCountryCode, phone: '' };
    }

    try {
      // Try to parse the phone number as-is
      const parsedNumber = parsePhoneNumber(phoneNumber);

      if (parsedNumber && parsedNumber.countryCallingCode && parsedNumber.nationalNumber) {
        return {
          countryCode: `+${parsedNumber.countryCallingCode}`,
          phone: parsedNumber.nationalNumber,
        };
      }
    } catch (error) {
      // If parsing fails, try adding + prefix and parsing again
      if (!cleanedNumber.startsWith('+')) {
        try {
          const parsedWithPlus = parsePhoneNumber(`+${cleanedNumber}`);
          if (parsedWithPlus && parsedWithPlus.countryCallingCode && parsedWithPlus.nationalNumber) {
            return {
              countryCode: `+${parsedWithPlus.countryCallingCode}`,
              phone: parsedWithPlus.nationalNumber,
            };
          }
        } catch (innerError) {
          // Continue to manual extraction - no logging to avoid spam
        }
      }
    }

    // Manual extraction as fallback
    // Check if number starts with +
    if (cleanedNumber.startsWith('+')) {
      try {
        // Extract country code (assuming 1-3 digits after +)
        const match = cleanedNumber.match(/^(\+\d{1,3})(\d+)$/);
        if (match && match[1] && match[2]) {
          return {
            countryCode: match[1],
            phone: match[2],
          };
        }
      } catch (error) {
        // Continue to next fallback
      }
    }

    // Check for common country codes without + prefix
    // Common patterns: 91XXXXXXXXXX, 1XXXXXXXXXX, 44XXXXXXXXXX, etc.
    try {
      const countryCodePatterns = [
        { code: '+91', pattern: /^(91)(\d{10})$/ },      // India: 91 + 10 digits
        { code: '+1', pattern: /^(1)(\d{10})$/ },        // US/Canada: 1 + 10 digits
        { code: '+44', pattern: /^(44)(\d{10})$/ },      // UK: 44 + 10 digits
        { code: '+86', pattern: /^(86)(\d{11})$/ },      // China: 86 + 11 digits
        { code: '+61', pattern: /^(61)(\d{9})$/ },       // Australia: 61 + 9 digits
        { code: '+971', pattern: /^(971)(\d{9})$/ },     // UAE: 971 + 9 digits
      ];

      for (const { code, pattern } of countryCodePatterns) {
        const match = cleanedNumber.match(pattern);
        if (match && match[2]) {
          return {
            countryCode: code,
            phone: match[2],
          };
        }
      }
    } catch (error) {
      // Continue to final fallback
    }

    // If no country code found, return default with cleaned number
    return {
      countryCode: defaultCountryCode,
      phone: cleanedNumber.replace(/^\+/, ''), // Remove + if present
    };
  } catch (error) {
    // Ultimate fallback - if anything goes wrong, return safe defaults
    console.error('Unexpected error in extractPhoneDetails:', error);
    return {
      countryCode: defaultCountryCode,
      phone: typeof phoneNumber === 'string' ? phoneNumber : '',
    };
  }
};
