export function normalizePhoneDigits(value: string): string {
  return value.replace(/\D/g, '').slice(0, 11);
}

export function formatPhoneBr(value: string | undefined | null): string {
  if (!value) return '';
  const digits = normalizePhoneDigits(value);
  if (digits.length === 0) return '';
  if (digits.length <= 2) {
    return `(${digits}`;
  }
  if (digits.length <= 6) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  }
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
}

export function handlePhoneMaskChange(nextRawValue: string, previousValue: string): string {
  const prevDigits = normalizePhoneDigits(previousValue);
  let nextDigits = normalizePhoneDigits(nextRawValue);

  // When backspacing over a formatting character (space, paren, hyphen),
  // digits count wouldn't change; drop the trailing digit so deletion feels natural.
  if (nextRawValue.length < previousValue.length && nextDigits === prevDigits && nextDigits.length > 0) {
    nextDigits = nextDigits.slice(0, -1);
  }

  return formatPhoneBr(nextDigits);
}

export function isValidBrPhone(value: string): boolean {
  const digits = normalizePhoneDigits(value);
  if (digits.length !== 10 && digits.length !== 11) {
    return false;
  }

  const ddd = Number(digits.slice(0, 2));
  if (Number.isNaN(ddd) || ddd < 11 || ddd > 99) {
    return false;
  }

  // Reject sequences of all identical digits (e.g. 11111111111 or (11) 99999-9999)
  if (/^(\d)\1+$/.test(digits) || /^(\d)\1+$/.test(digits.slice(2))) {
    return false;
  }

  // 11-digit mobile numbers must start subscriber part with 9
  if (digits.length === 11) {
    return digits[2] === '9';
  }

  // 10-digit landline numbers cannot start subscriber part with 0, 1, or 9
  const firstSubscriberDigit = digits[2];
  return firstSubscriberDigit >= '2' && firstSubscriberDigit <= '8';
}
