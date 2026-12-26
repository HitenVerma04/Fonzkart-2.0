// Booking and checkout field checks (lib/validate.ts), used by the sell booking, the Buy checkout and sign-up.
import {
    addressProblem, bankAccountProblem, cleanImei, cleanPhone, deviceIdKind, emailOrPhoneProblem, emailProblem, hasCellular,
    ifscProblem, imeiProblem, nameProblem, passwordProblem, phoneProblem, pincodeProblem, quantityProblem, upiProblem,
} from '@/lib/validate';
import * as core from '../mobile/packages/core/src/validate';

describe('cleanPhone', () => {
    it.each([
        ['+91 98765 43210', '9876543210'],
        ['098765 43210', '9876543210'],
        ['91-98765-43210', '9876543210'],
        ['98765abc', '98765'],
        ['987654321012345', '9876543210'],
        ['', ''],
    ])('%s → %s', (input, out) => expect(cleanPhone(input)).toBe(out));
});

describe('phoneProblem', () => {
    it('accepts a real Indian mobile', () => expect(phoneProblem('9876543210')).toBeNull());
    it.each([
        ['', 'Enter your 10-digit mobile number.'],
        ['98765', 'That is 5 digits; a mobile number has 10.'],
        ['9', 'That is 1 digit; a mobile number has 10.'],
        ['98765432101', 'A mobile number has 10 digits (leave out +91).'],
        ['5876543210', 'Indian mobile numbers start with 6, 7, 8 or 9.'],
        ['9999999999', 'Enter a real mobile number.'],
        ['98765-4321', 'Use digits only.'],
    ])('%j → %s', (input, message) => expect(phoneProblem(input)).toBe(message));
    it('is optional when asked', () => expect(phoneProblem('', { required: false })).toBeNull());
});

describe('emailProblem', () => {
    it.each(['name@example.com', 'a.b+c@sub.example.co.in', '  spaced@example.in  '])('accepts %s', e => expect(emailProblem(e)).toBeNull());
    it.each([
        ['', 'Enter your email address.'],
        ['name example.com', 'An email address has no spaces.'],
        ['name.example.com', 'An email address needs an @, like name@example.com.'],
        ['name@example', 'Check the email address, like name@example.com.'],
        ['name@@example.com', 'Check the email address, like name@example.com.'],
        ['name@example.c', 'Check the email address, like name@example.com.'],
    ])('%j → %s', (input, message) => expect(emailProblem(input)).toBe(message));
    it('is optional when asked', () => expect(emailProblem('', { required: false })).toBeNull());
});

describe('emailOrPhoneProblem (sign-in)', () => {
    it('checks an email as an email', () => expect(emailOrPhoneProblem('x@y')).toMatch(/Check the email/));
    it('checks digits as a phone, after cleaning', () => expect(emailOrPhoneProblem('+91 98765 43210')).toBeNull());
    it('refuses anything else', () => expect(emailOrPhoneProblem('asha')).toBe('Enter an email address or a 10-digit mobile number.'));
    it('needs something', () => expect(emailOrPhoneProblem('  ')).toBe('Enter your email or mobile number.'));
});

describe('pincodeProblem', () => {
    it('accepts 560034', () => expect(pincodeProblem('560034')).toBeNull());
    it.each([
        ['', 'Enter the 6-digit pincode.'],
        ['5600', 'A pincode has 6 digits; this has 4.'],
        ['5600341', 'A pincode has 6 digits; this has 7.'],
        ['012345', 'Indian pincodes do not start with 0.'],
        ['56003a', 'A pincode has digits only.'],
    ])('%j → %s', (input, message) => expect(pincodeProblem(input)).toBe(message));
});

describe('names, addresses, passwords', () => {
    it('names need two letters and no codes', () => {
        expect(nameProblem('Asha')).toBeNull();
        expect(nameProblem('  ')).toBe('Enter your name.');
        expect(nameProblem('A')).toBe('Enter your name with at least 2 letters.');
        expect(nameProblem('Asha 12345')).toBe('Check your name: it looks like a number or code.');
        expect(nameProblem('<b>Asha</b>')).toBe('Check your name: it looks like a number or code.');
        expect(nameProblem('', { what: "the account holder's name" })).toBe("Enter the account holder's name.");
        expect(nameProblem('Ñandú')).toBeNull(); // letters of any script
    });
    it('addresses need at least 10 characters', () => {
        expect(addressProblem('')).toBe('Enter the pickup address.');
        expect(addressProblem('Flat 2')).toBe('Add the house number, street and area so we can find you.');
        expect(addressProblem('12, 4th Cross, Koramangala')).toBeNull();
    });
    it('passwords have a minimum length', () => {
        expect(passwordProblem('')).toBe('Enter a password.');
        expect(passwordProblem('abc')).toBe('Use at least 6 characters (3 so far).');
        expect(passwordProblem('abcdef')).toBeNull();
        expect(passwordProblem('abcdef', 8)).toBe('Use at least 8 characters (6 so far).');
    });
});

describe('payout details', () => {
    it.each(['asha@okaxis', 'asha.tester-1@ybl', '9876543210@paytm'])('UPI %s is fine', u => expect(upiProblem(u)).toBeNull());
    it.each(['', 'asha', 'asha@', '@okaxis', 'a@1bank', 'asha tester@okaxis'])('UPI %j is refused', u => expect(upiProblem(u)).not.toBeNull());
    it('IFSC: 4 letters, 0, 6 letters or digits (any case)', () => {
        expect(ifscProblem('SBIN0001234')).toBeNull();
        expect(ifscProblem('sbin0001234')).toBeNull();
        expect(ifscProblem('')).toBe('Enter the IFSC code.');
        expect(ifscProblem('SBIN001234')).toBe('An IFSC has 11 characters, like SBIN0001234; this has 10.');
        expect(ifscProblem('SBIN1001234')).toMatch(/^Check the IFSC/);
        expect(ifscProblem('SB1N0001234')).toMatch(/^Check the IFSC/);
    });
    it('bank accounts have 9 to 18 digits', () => {
        expect(bankAccountProblem('')).toBe('Enter the account number.');
        expect(bankAccountProblem('12345678')).toBe('An account number has 9 to 18 digits.');
        expect(bankAccountProblem('123456789')).toBeNull();
        expect(bankAccountProblem('123456789012345678')).toBeNull();
        expect(bankAccountProblem('1234567890123456789')).toBe('An account number has 9 to 18 digits.');
        expect(bankAccountProblem('12345678a')).toBe('An account number has digits only.');
    });
});

describe('device identity at pickup', () => {
    it('IMEI needs 15 digits and a valid Luhn check digit', () => {
        expect(imeiProblem('490154203237518')).toBeNull();
        expect(imeiProblem('490154203237517')).toBe('This IMEI is not valid; check each digit (dial *#06#).');
        expect(imeiProblem('49015420323751')).toBe('An IMEI has 15 digits; this has 14.');
        expect(imeiProblem('')).toMatch(/Enter the 15-digit IMEI/);
        expect(cleanImei('4901-5420-3237-5189')).toBe('490154203237518');
    });
    it('cellular devices are told apart by IMEI, the rest by serial', () => {
        expect(hasCellular('iPad Air M3 11 inch (WiFi + Cellular)')).toBe(true);
        expect(hasCellular('Galaxy Tab S11 5G')).toBe(true);
        expect(hasCellular('iPad (WiFi Only - 64 GB)')).toBe(false);
        expect(hasCellular('Apple Watch Series 10 (GPS)')).toBe(false);
        expect(deviceIdKind('smartphone')).toBe('imei');
        expect(deviceIdKind(undefined)).toBe('imei');
        expect(deviceIdKind('tablet', 'Galaxy Tab S9 (WiFi Only)')).toBe('serial');
        expect(deviceIdKind('watch', 'Galaxy Watch 7 LTE')).toBe('imei');
        expect(deviceIdKind('laptop', 'MacBook Air')).toBe('serial');
    });
});

describe('bulk quantities', () => {
    it.each([
        ['', 'Enter how many devices.'],
        ['2.5', 'Use a whole number.'],
        ['0', 'Enter at least 1.'],
        ['100001', 'Enter at most 100000.'],
        ['50', null],
    ])('%j → %j', (input, message) => expect(quantityProblem(input)).toBe(message));
});

describe('the website and the apps check fields the same way', () => {
    // lib/validate.ts is a copy of mobile/packages/core/src/validate.ts; the two must agree.
    const samples = ['', ' ', 'a', 'Asha', '9876543210', '+91 98765 43210', '5876543210', '012345', '560034', 'name@example.com',
        'asha@okaxis', 'SBIN0001234', 'sbin0001234', '123456789', '490154203237518', 'Flat 2', '12, 4th Cross, Koramangala'];
    const fns = ['cleanPhone', 'phoneProblem', 'emailProblem', 'emailOrPhoneProblem', 'pincodeProblem', 'nameProblem', 'passwordProblem',
        'addressProblem', 'imeiProblem', 'upiProblem', 'ifscProblem', 'bankAccountProblem', 'quantityProblem'] as const;
    const web = { cleanPhone, phoneProblem, emailProblem, emailOrPhoneProblem, pincodeProblem, nameProblem, passwordProblem, addressProblem,
        imeiProblem, upiProblem, ifscProblem, bankAccountProblem, quantityProblem } as Record<string, (v: string) => unknown>;
    it.each(fns)('%s', name => {
        const app = (core as unknown as Record<string, (v: string) => unknown>)[name];
        for (const s of samples) expect([s, web[name](s)]).toEqual([s, app(s)]);
    });
});
