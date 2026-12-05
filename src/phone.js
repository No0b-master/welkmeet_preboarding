import { getCountries, getCountryCallingCode, parsePhoneNumberFromString } from 'libphonenumber-js';

const priorityCountries = [
  ['IN', 'India'], ['PK', 'Pakistan'], ['AE', 'UAE'], ['BD', 'Bangladesh'],
  ['PH', 'Philippines'], ['IR', 'Iran'], ['NP', 'Nepal'], ['EG', 'Egypt'],
  ['CN', 'China'], ['LK', 'Sri Lanka'], ['AF', 'Afghanistan'], ['PS', 'Palestine'],
  ['SY', 'Syria'], ['GB', 'United Kingdom'], ['JO', 'Jordan'], ['ET', 'Ethiopia'],
  ['LB', 'Lebanon'], ['SD', 'Sudan'], ['UG', 'Uganda'], ['RU', 'Russia'],
  ['ZA', 'South Africa'], ['MA', 'Morocco'], ['ID', 'Indonesia'], ['NG', 'Nigeria'],
  ['IQ', 'Iraq'], ['YE', 'Yemen'], ['SO', 'Somalia'], ['SA', 'Saudi Arabia'],
  ['FR', 'France'], ['TR', 'Turkey'], ['CA', 'Canada'], ['US', 'United States'],
  ['KE', 'Kenya'], ['UA', 'Ukraine'], ['DZ', 'Algeria'], ['TN', 'Tunisia'],
  ['AU', 'Australia'], ['TH', 'Thailand'], ['IT', 'Italy'], ['KR', 'South Korea'],
  ['BR', 'Brazil'], ['DE', 'Germany'],
];

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
const priorityCodes = new Set(priorityCountries.map(([code]) => code));
const remainingCountries = getCountries()
  .filter((code) => !priorityCodes.has(code))
  .map((code) => [code, regionNames.of(code) || code])
  .sort((first, second) => first[1].localeCompare(second[1]));

export const countries = [...priorityCountries, ...remainingCountries].map(([code, name]) => ({
  code,
  name,
  callingCode: `+${getCountryCallingCode(code)}`,
  flag: String.fromCodePoint(...[...code].map((letter) => letter.charCodeAt(0) + 127397)),
}));

export function formatPhone(countryCode, number) {
  const rawNumber = number.trim();
  if (/^\+?[\d\s().-]+$/.test(rawNumber)) {
    const parsed = parsePhoneNumberFromString(rawNumber, countryCode);
    if (parsed) return parsed.number;
  }
  const callingCode = countries.find((country) => country.code === countryCode)?.callingCode || '';
  return `${callingCode}${rawNumber.replace(/[\s().-]/g, '')}`;
}