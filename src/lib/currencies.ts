export interface CurrencyInfo {
  code: string;
  name: string;
  symbol: string;
  ratePerUSD: number;
  decimals?: number;
}

export const CURRENCIES: CurrencyInfo[] = [
  { code: 'USD', name: 'US Dollar', symbol: 'US$', ratePerUSD: 1, decimals: 0 },
  { code: 'TZS', name: 'Tanzanian Shilling', symbol: 'TZS', ratePerUSD: 2700, decimals: 0 },
  { code: 'EUR', name: 'Euro', symbol: '€', ratePerUSD: 0.92, decimals: 0 },
  { code: 'GBP', name: 'British Pound', symbol: '£', ratePerUSD: 0.79, decimals: 0 },
  { code: 'KES', name: 'Kenyan Shilling', symbol: 'KES', ratePerUSD: 129, decimals: 0 },
  { code: 'UGX', name: 'Ugandan Shilling', symbol: 'UGX', ratePerUSD: 3680, decimals: 0 },
  { code: 'RWF', name: 'Rwandan Franc', symbol: 'RWF', ratePerUSD: 1375, decimals: 0 },
  { code: 'ZAR', name: 'South African Rand', symbol: 'ZAR', ratePerUSD: 18.1, decimals: 0 },
  { code: 'AED', name: 'UAE Dirham', symbol: 'AED', ratePerUSD: 3.67, decimals: 0 },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'CA$', ratePerUSD: 1.4, decimals: 0 },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', ratePerUSD: 1.54, decimals: 0 },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF', ratePerUSD: 0.88, decimals: 0 },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', ratePerUSD: 150, decimals: 0 },
  { code: 'CNY', name: 'Chinese Yuan', symbol: 'CN¥', ratePerUSD: 7.25, decimals: 0 },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', ratePerUSD: 84.5, decimals: 0 },
  { code: 'SAR', name: 'Saudi Riyal', symbol: 'SAR', ratePerUSD: 3.75, decimals: 0 },
  { code: 'SEK', name: 'Swedish Krona', symbol: 'SEK', ratePerUSD: 10.9, decimals: 0 },
  { code: 'NOK', name: 'Norwegian Krone', symbol: 'NOK', ratePerUSD: 11.1, decimals: 0 },
];

export function getCurrencyInfo(code: string, fxTzsPerUsd = 2700): CurrencyInfo {
  const found = CURRENCIES.find((c) => c.code === code) || CURRENCIES[0];
  if (found.code === 'TZS') {
    return { ...found, ratePerUSD: fxTzsPerUsd };
  }
  return found;
}

export function convertUSDToCurrency(usdAmount: number, targetCode: string, fxTzsPerUsd = 2700): number {
  const info = getCurrencyInfo(targetCode, fxTzsPerUsd);
  return usdAmount * info.ratePerUSD;
}

export function formatCurrencyValue(usdAmount: number, targetCode: string, fxTzsPerUsd = 2700): string {
  const info = getCurrencyInfo(targetCode, fxTzsPerUsd);
  const converted = usdAmount * info.ratePerUSD;

  if (info.code === 'USD') {
    const rounded = Math.round(converted * 100) / 100;
    return (
      'US$' +
      rounded.toLocaleString('en-US', {
        minimumFractionDigits: rounded % 1 ? 2 : 0,
        maximumFractionDigits: 2,
      })
    );
  }

  if (info.code === 'TZS') {
    const rounded = Math.round(converted / 100) * 100 || Math.round(converted);
    return 'TZS ' + rounded.toLocaleString('en-US');
  }

  const rounded = Math.round(converted);
  const spaceAfter = info.symbol.length > 1 ? ' ' : '';
  return `${info.symbol}${spaceAfter}${rounded.toLocaleString('en-US')}`;
}
