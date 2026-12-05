/**
 * Bangla QR (EMVCo Merchant-Presented Mode) & MFS QR Code Generator
 * Conforms to Bangladesh Bank national interoperable QR standards and MFS specifications.
 */

// CRC-16/CCITT-FALSE (Polynomial 0x1021, Initial 0xFFFF)
function crc16Ccitt(str) {
  let crc = 0xFFFF;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xFFFF;
      } else {
        crc = (crc << 1) & 0xFFFF;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function tlv(tag, val) {
  const v = String(val || '');
  const len = String(v.length).padStart(2, '0');
  return tag + len + v;
}

/**
 * Generates an authentic EMVCo-compliant Bangla QR payload for Merchant accounts
 */
function generateBanglaQRPayload({ walletType, number, accountType, merchantName, amount }) {
  const cleanNumber = (number || '').replace(/[^0-9]/g, '');
  const norm11 = cleanNumber.startsWith('88') ? cleanNumber.slice(2) : cleanNumber;
  const norm13 = cleanNumber.startsWith('88') ? cleanNumber : ('88' + cleanNumber);
  const wType = (walletType || 'bKash').toLowerCase();

  let payload = '';

  // Tag 00: Payload Format Indicator (01)
  payload += tlv('00', '01');

  // Tag 01: Point of Initiation Method (12 = Dynamic with Amount, 11 = Static)
  const isDynamic = amount && Number(amount) > 0;
  payload += tlv('01', isDynamic ? '12' : '11');

  // Tag 26: National Bangla QR Interoperable Identifier
  const sub26 = tlv('00', 'BD.COM.BANGLAQR') + tlv('01', norm13);
  payload += tlv('26', sub26);

  // Tag 28/29: Provider Specific Information
  if (wType === 'bkash') {
    const subBkash = tlv('00', 'BD.COM.BKASH') + tlv('01', norm13) + tlv('02', accountType === 'merchant' ? 'MERCHANT' : 'PERSONAL');
    payload += tlv('29', subBkash);
  } else if (wType === 'nagad') {
    const subNagad = tlv('00', 'BD.COM.NAGAD') + tlv('01', norm13) + tlv('02', accountType === 'merchant' ? 'MERCHANT' : 'PERSONAL');
    payload += tlv('28', subNagad);
  } else if (wType === 'rocket') {
    const subRocket = tlv('00', 'BD.COM.ROCKET') + tlv('01', norm13);
    payload += tlv('30', subRocket);
  } else if (wType === 'upay') {
    const subUpay = tlv('00', 'BD.COM.UPAY') + tlv('01', norm13);
    payload += tlv('31', subUpay);
  }

  // Tag 52: Merchant Category Code (5399 = General Services / Misc Stores)
  payload += tlv('52', '5399');

  // Tag 53: Transaction Currency (050 = BDT)
  payload += tlv('53', '050');

  // Tag 54: Transaction Amount
  if (isDynamic) {
    payload += tlv('54', Number(amount).toFixed(2));
  }

  // Tag 58: Country Code (BD = Bangladesh)
  payload += tlv('58', 'BD');

  // Tag 59: Merchant Name
  const safeName = (merchantName || 'OLPAY Merchant')
    .replace(/[^a-zA-Z0-9 ]/g, '')
    .trim()
    .substring(0, 25) || 'MERCHANT';
  payload += tlv('59', safeName);

  // Tag 60: Merchant City
  payload += tlv('60', 'DHAKA');

  // Tag 62: Additional Data Field
  const addData = tlv('01', norm11) + tlv('07', norm13);
  payload += tlv('62', addData);

  // Tag 63: CRC Checksum
  const toHash = payload + '6304';
  const checksum = crc16Ccitt(toHash);
  return toHash + checksum;
}

/**
 * Resolves the appropriate QR payload for the account type:
 * - Personal / Send Money accounts: Plain phone number (which bKash/Nagad Send Money QR scanner natively reads and fills)
 * - Merchant accounts: Standard EMVCo Bangla QR payload
 */
function getMfsQRPayload({ walletType, number, accountType, merchantName, amount }) {
  const cleanNumber = (number || '').replace(/[^0-9]/g, '');
  const norm11 = cleanNumber.startsWith('88') ? cleanNumber.slice(2) : cleanNumber;
  const accType = (accountType || 'personal').toLowerCase();

  // For Personal / Agent Send Money: bKash/Nagad App Send Money scanner natively parses the phone number
  if (accType === 'personal' || accType === 'agent') {
    return norm11;
  }

  // For official merchant accounts: use full Bangla QR standard
  return generateBanglaQRPayload({ walletType, number, accountType, merchantName, amount });
}

module.exports = {
  crc16Ccitt,
  generateBanglaQRPayload,
  getMfsQRPayload
};
