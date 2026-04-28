import 'reflect-metadata';

jest.mock('@app/common', () => {
  class AbstractRepository {
    protected model: unknown;

    constructor(model: unknown) {
      this.model = model;
    }
  }

  class UserActivity {}
  class MessageTemplate {}

  return {
    AbstractRepository,
    UserActivity,
    MessageTemplate,
    SMSConfig: {},
    whatsappTemplates: {},
  };
});

jest.mock('puppeteer', () => ({
  launch: jest.fn(),
}));

import * as puppeteer from 'puppeteer';

import { UsersActivityRepository } from './notifications.repository';

describe('UsersActivityRepository.generatePdf', () => {
  const launchMock = puppeteer.launch as jest.Mock;
  let consoleLogSpy: jest.SpyInstance;

  const createPage = () => ({
    setRequestInterception: jest.fn().mockResolvedValue(undefined),
    on: jest.fn(),
    setDefaultNavigationTimeout: jest.fn(),
    setContent: jest.fn().mockResolvedValue(undefined),
    emulateMediaType: jest.fn().mockResolvedValue(undefined),
    pdf: jest.fn().mockResolvedValue(Buffer.from('pdf')),
  });

  beforeEach(() => {
    jest.clearAllMocks();
    consoleLogSpy = jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    consoleLogSpy.mockRestore();
  });

  it('waits for dom content loaded and a short settle delay before generating the PDF', async () => {
    const page = createPage();
    const close = jest.fn().mockResolvedValue(undefined);
    const setTimeoutSpy = jest
      .spyOn(global, 'setTimeout')
      .mockImplementation((handler: TimerHandler) => {
        if (typeof handler === 'function') {
          handler();
        }

        return 0 as unknown as ReturnType<typeof setTimeout>;
      });

    launchMock.mockResolvedValue({
      newPage: jest.fn().mockResolvedValue(page),
      close,
    });

    const repository = new UsersActivityRepository({} as never);

    await expect(repository.generatePdf('<html><body>invoice</body></html>')).resolves.toEqual(
      Buffer.from('pdf'),
    );

    expect(page.setContent).toHaveBeenCalledWith('<html><body>invoice</body></html>', {
      waitUntil: 'domcontentloaded',
      timeout: 15000,
    });
    expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), 500);
    expect(page.pdf).toHaveBeenCalled();
    expect(close).toHaveBeenCalled();

    setTimeoutSpy.mockRestore();
  });
});
