import {
  ValidatorConstraint,
  ValidatorConstraintInterface,
  registerDecorator,
  ValidationOptions,
} from 'class-validator';

@ValidatorConstraint({ name: 'CountryCode', async: false })
export class CountryCodeValidator implements ValidatorConstraintInterface {
  validate(value: string) {
    return !value || value === '+91'; // Allow empty country code or India (+91)
  }

  defaultMessage() {
    return 'Only India (+91) country code is supported.';
  }
}

export function IsCountryCode(validationOptions?: ValidationOptions) {
  return function (object: object, propertyKey: string | symbol) {
    registerDecorator({
      target: object.constructor,
      propertyName: propertyKey.toString(),
      options: validationOptions,
      constraints: [],
      validator: CountryCodeValidator,
    });
  };
}
