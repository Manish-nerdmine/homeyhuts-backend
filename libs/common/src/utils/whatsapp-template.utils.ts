/**
 * WhatsApp Template Utility Functions
 * Reusable helpers for building WhatsApp template payloads
 */

import { whatsappTemplates } from '../constants';

/**
 * Type definition for WhatsApp template parameter
 */
export interface WhatsAppTemplateParameter {
  type: 'text' | 'currency' | 'date_time' | 'image' | 'document' | 'video';
  text?: string | number;
  currency?: {
    fallback_value: string;
    code: string;
    amount_1000: number;
  };
  date_time?: {
    fallback_value: string;
  };
  image?: {
    link: string;
  };
  document?: {
    link: string;
    filename?: string;
  };
  video?: {
    link: string;
  };
}

/**
 * Type definition for WhatsApp template component
 */
export interface WhatsAppTemplateComponent {
  type: 'header' | 'body' | 'button';
  parameters?: WhatsAppTemplateParameter[];
  sub_type?: 'quick_reply' | 'url';
  index?: string;
}

/**
 * Type definition for WhatsApp template payload
 */
export interface WhatsAppTemplatePayload {
  name: string;
  language: {
    code: string;
  };
  components?: WhatsAppTemplateComponent[];
}

/**
 * Options for building WhatsApp template
 */
export interface BuildWhatsAppTemplateOptions {
  /** Template name key from whatsappTemplates config */
  templateNameKey: keyof typeof whatsappTemplates;
  /** Optional custom language code (defaults to whatsappTemplates.language) */
  languageCode?: string;
  /** Body parameters as an array of values (will be converted to text parameters) */
  bodyParams?: (string | number)[];
  /** Header parameters (optional) */
  headerParams?: WhatsAppTemplateParameter[];
  /** Button parameters (optional) */
  buttonParams?: { index: string; subType: 'quick_reply' | 'url'; parameters: WhatsAppTemplateParameter[] }[];
  /** Full custom components (if you need more control) */
  customComponents?: WhatsAppTemplateComponent[];
}

/**
 * Creates a text parameter for WhatsApp template
 * @param value - The text value (will be converted to string)
 * @returns WhatsAppTemplateParameter object
 */
export const createTextParam = (value: string | number | undefined | null): WhatsAppTemplateParameter => ({
  type: 'text',
  text: value ?? '',
});

/**
 * Creates an array of text parameters from values
 * @param values - Array of text values
 * @returns Array of WhatsAppTemplateParameter objects
 */
export const createTextParams = (values: (string | number | undefined | null)[]): WhatsAppTemplateParameter[] =>
  values.map(createTextParam);

/**
 * Creates a body component with text parameters
 * @param values - Array of text values for body parameters
 * @returns WhatsAppTemplateComponent for body
 */
export const createBodyComponent = (values: (string | number | undefined | null)[]): WhatsAppTemplateComponent => ({
  type: 'body',
  parameters: createTextParams(values),
});

/**
 * Creates a header component with parameters
 * @param params - Array of WhatsAppTemplateParameter for header
 * @returns WhatsAppTemplateComponent for header
 */
export const createHeaderComponent = (params: WhatsAppTemplateParameter[]): WhatsAppTemplateComponent => ({
  type: 'header',
  parameters: params,
});

/**
 * Creates a button component
 * @param index - Button index (e.g., '0', '1')
 * @param subType - Button sub type ('quick_reply' or 'url')
 * @param params - Array of WhatsAppTemplateParameter for button
 * @returns WhatsAppTemplateComponent for button
 */
export const createButtonComponent = (
  index: string,
  subType: 'quick_reply' | 'url',
  params: WhatsAppTemplateParameter[],
): WhatsAppTemplateComponent => ({
  type: 'button',
  sub_type: subType,
  index,
  parameters: params,
});

/**
 * Builds a complete WhatsApp template payload
 * This is the main function to use for creating WhatsApp template payloads
 *
 * @param options - BuildWhatsAppTemplateOptions
 * @returns WhatsAppTemplatePayload object ready to be used in notification context
 *
 * @example
 * // Simple usage with body parameters only
 * const template = buildWhatsAppTemplate({
 *   templateNameKey: 'manualDirectBookingGuest',
 *   bodyParams: ['John Doe', 'Beach Villa', 5000, 2000, 3000, 'Host Name', '9876543210', 'Host Name'],
 * });
 *
 * @example
 * // Usage with custom template name (for dynamic templates)
 * const template = buildWhatsAppTemplateWithName({
 *   templateName: 'custom_template_name',
 *   bodyParams: ['param1', 'param2'],
 * });
 */
export const buildWhatsAppTemplate = (options: BuildWhatsAppTemplateOptions): WhatsAppTemplatePayload => {
  const {
    templateNameKey,
    languageCode = whatsappTemplates.language,
    bodyParams,
    headerParams,
    buttonParams,
    customComponents,
  } = options;

  // Get template config
  const templateConfig = whatsappTemplates[templateNameKey] as { templateName: string } | undefined;
  if (!templateConfig || !templateConfig.templateName) {
    throw new Error(`Invalid template key: ${String(templateNameKey)}`);
  }

  // Build components
  const components: WhatsAppTemplateComponent[] = customComponents || [];

  if (!customComponents) {
    // Add header if provided
    if (headerParams && headerParams.length > 0) {
      components.push(createHeaderComponent(headerParams));
    }

    // Add body if provided
    if (bodyParams && bodyParams.length > 0) {
      components.push(createBodyComponent(bodyParams));
    }

    // Add buttons if provided
    if (buttonParams && buttonParams.length > 0) {
      buttonParams.forEach(({ index, subType, parameters }) => {
        components.push(createButtonComponent(index, subType, parameters));
      });
    }
  }

  return {
    name: templateConfig.templateName,
    language: {
      code: languageCode,
    },
    ...(components.length > 0 && { components }),
  };
};

/**
 * Options for building WhatsApp template with explicit template name
 */
export interface BuildWhatsAppTemplateWithNameOptions {
  /** Explicit template name string */
  templateName: string;
  /** Optional custom language code (defaults to whatsappTemplates.language) */
  languageCode?: string;
  /** Body parameters as an array of values (will be converted to text parameters) */
  bodyParams?: (string | number)[];
  /** Header parameters (optional) */
  headerParams?: WhatsAppTemplateParameter[];
  /** Button parameters (optional) */
  buttonParams?: { index: string; subType: 'quick_reply' | 'url'; parameters: WhatsAppTemplateParameter[] }[];
  /** Full custom components (if you need more control) */
  customComponents?: WhatsAppTemplateComponent[];
}

/**
 * Builds a WhatsApp template payload with explicit template name
 * Use this when you have the template name as a string instead of a config key
 *
 * @param options - BuildWhatsAppTemplateWithNameOptions
 * @returns WhatsAppTemplatePayload object
 */
export const buildWhatsAppTemplateWithName = (options: BuildWhatsAppTemplateWithNameOptions): WhatsAppTemplatePayload => {
  const {
    templateName,
    languageCode = whatsappTemplates.language,
    bodyParams,
    headerParams,
    buttonParams,
    customComponents,
  } = options;

  // Build components
  const components: WhatsAppTemplateComponent[] = customComponents || [];

  if (!customComponents) {
    // Add header if provided
    if (headerParams && headerParams.length > 0) {
      components.push(createHeaderComponent(headerParams));
    }

    // Add body if provided
    if (bodyParams && bodyParams.length > 0) {
      components.push(createBodyComponent(bodyParams));
    }

    // Add buttons if provided
    if (buttonParams && buttonParams.length > 0) {
      buttonParams.forEach(({ index, subType, parameters }) => {
        components.push(createButtonComponent(index, subType, parameters));
      });
    }
  }

  return {
    name: templateName,
    language: {
      code: languageCode,
    },
    ...(components.length > 0 && { components }),
  };
};
