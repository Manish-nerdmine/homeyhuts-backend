import * as fs from 'fs';
import * as path from 'path';
import * as Handlebars from 'handlebars';

describe('manual-booking-to-host email template', () => {
  const templatePath = path.join(__dirname, 'manual-booking-to-host.hbs');
  const templateSource = fs.readFileSync(templatePath, 'utf8');
  const renderTemplate = Handlebars.compile(templateSource);

  const baseContext = {
    hostName: 'Aarav',
    titleText: 'New Booking Confirmed',
    update: 'You’ve received a new reservation for',
    propertyName: 'Lake View Villa',
    guestName: 'Riya',
    guestPhone: '+91 98765 43210',
    checkInDay: 'Friday',
    checkInDisplayDate: '17 April 2026',
    checkOutDay: 'Sunday',
    checkOutDisplayDate: '19 April 2026',
    totalAmount: '15000',
    advancePaid: '5000',
    balance: '10000',
    internalNotes: 'Early check-in requested',
    notesForGuest: 'Self check-in after 2 PM',
  };

  it('renders the guest mobile number row', () => {
    const html = renderTemplate(baseContext);

    expect(html).toContain('Guest Mobile Number');
    expect(html).toContain(baseContext.guestPhone);
  });

  it('renders internal notes with preserved line breaks and safe wrapping styles', () => {
    const internalNotes = [
      'Early check-in requested',
      'Share gate code on arrival',
      'LONGTOKENWITHOUTSPACES1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    ].join('\n');

    const html = renderTemplate({
      ...baseContext,
      internalNotes,
    });

    expect(html).toContain('Internal Notes');
    expect(html).toContain(internalNotes);
    expect(html).toContain('white-space: pre-wrap;');
    expect(html).toContain('word-break: break-word;');
    expect(html).toContain('overflow-wrap: anywhere;');
  });

  it('omits the internal notes block when internal notes are empty', () => {
    const html = renderTemplate({
      ...baseContext,
      internalNotes: '',
    });

    expect(html).not.toContain('Internal Notes');
  });

  it('keeps the guest notes section rendering unchanged', () => {
    const html = renderTemplate(baseContext);

    expect(html).toContain('Notes / Check-In Details for Guest');
    expect(html).toContain(baseContext.notesForGuest);
    expect(html).toContain(
      'color:#555555; white-space: pre-wrap;',
    );
  });
});
