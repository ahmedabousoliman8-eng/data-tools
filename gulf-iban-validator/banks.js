// Bank identifier tables. Only codes confirmed by more than one source are listed;
// an unknown code still validates, it just gets no bank name.

// Saudi Arabia: 2-digit SAMA bank identifier (IBAN positions 5–6).
export const SA_BANKS = {
    '05': { short: 'ALINMA', en: 'Alinma Bank', ar: 'مصرف الإنماء' },
    10: { short: 'SNB', en: 'Saudi National Bank (SNB)', ar: 'البنك الأهلي السعودي' },
    15: { short: 'ALBILAD', en: 'Bank Albilad', ar: 'بنك البلاد' },
    20: { short: 'RIYAD', en: 'Riyad Bank', ar: 'بنك الرياض' },
    30: { short: 'ANB', en: 'Arab National Bank', ar: 'البنك العربي الوطني' },
    40: { short: 'SAMBA', en: 'Samba Financial Group (merged into SNB)', ar: 'سامبا المالية (اندمجت في الأهلي السعودي)', legacy: true },
    45: { short: 'SAB', en: 'Saudi Awwal Bank (SAB, formerly SABB)', ar: 'البنك السعودي الأول (ساب)' },
    50: { short: 'ALAWWAL', en: 'Alawwal Bank (merged into SAB)', ar: 'البنك الأول (اندمج في البنك السعودي الأول)', legacy: true },
    55: { short: 'BSF', en: 'Banque Saudi Fransi', ar: 'البنك السعودي الفرنسي' },
    60: { short: 'BJAZ', en: 'Bank AlJazira', ar: 'بنك الجزيرة' },
    65: { short: 'SAIB', en: 'The Saudi Investment Bank', ar: 'البنك السعودي للاستثمار' },
    71: { short: 'NBB', en: 'National Bank of Bahrain (Saudi branch)', ar: 'بنك البحرين الوطني' },
    75: { short: 'NBK', en: 'National Bank of Kuwait (Saudi branch)', ar: 'بنك الكويت الوطني' },
    76: { short: 'BMUSCAT', en: 'Bank Muscat (Saudi branch)', ar: 'بنك مسقط' },
    80: { short: 'RAJHI', en: 'Al Rajhi Bank', ar: 'مصرف الراجحي' },
    81: { short: 'DEUTSCHE', en: 'Deutsche Bank (Saudi branch)', ar: 'دويتشه بنك' },
    82: { short: 'NBP', en: 'National Bank of Pakistan (Saudi branch)', ar: 'البنك الوطني الباكستاني' },
    84: { short: 'ZIRAAT', en: 'Ziraat Bankasi (Saudi branch)', ar: 'بنك زراعات التركي' },
    85: { short: 'BNP', en: 'BNP Paribas (Saudi branch)', ar: 'بي إن بي باريبا' },
    86: { short: 'JPM', en: 'JPMorgan Chase Bank (Saudi branch)', ar: 'جي بي مورغان تشيس' },
    90: { short: 'GIB', en: 'Gulf International Bank', ar: 'بنك الخليج الدولي' },
    95: { short: 'ENBD', en: 'Emirates NBD (Saudi branch)', ar: 'بنك الإمارات دبي الوطني' },
};

// UAE: 3-digit bank identifier (IBAN positions 5–7).
export const AE_BANKS = {
    '003': { short: 'ADCB', en: 'Abu Dhabi Commercial Bank', ar: 'بنك أبوظبي التجاري' },
    '024': { short: 'DIB', en: 'Dubai Islamic Bank', ar: 'بنك دبي الإسلامي' },
    '026': { short: 'ENBD', en: 'Emirates NBD', ar: 'بنك الإمارات دبي الوطني' },
    '033': { short: 'MASHREQ', en: 'Mashreq Bank', ar: 'بنك المشرق' },
    '035': { short: 'FAB', en: 'First Abu Dhabi Bank', ar: 'بنك أبوظبي الأول' },
    '050': { short: 'ADIB', en: 'Abu Dhabi Islamic Bank', ar: 'مصرف أبوظبي الإسلامي' },
};

// Kuwait, Qatar, Bahrain: 4-letter bank code = first 4 letters of the bank's SWIFT/BIC.
export const KW_BANKS = {
    NBOK: { short: 'NBK', en: 'National Bank of Kuwait', ar: 'بنك الكويت الوطني' },
    KFHO: { short: 'KFH', en: 'Kuwait Finance House', ar: 'بيت التمويل الكويتي' },
    GULB: { short: 'GBK', en: 'Gulf Bank', ar: 'بنك الخليج' },
    CBKU: { short: 'CBK', en: 'Commercial Bank of Kuwait', ar: 'البنك التجاري الكويتي' },
    BBYN: { short: 'BOUBYAN', en: 'Boubyan Bank', ar: 'بنك بوبيان' },
    BURG: { short: 'BURGAN', en: 'Burgan Bank', ar: 'بنك برقان' },
};
export const QA_BANKS = {
    QNBA: { short: 'QNB', en: 'Qatar National Bank (QNB)', ar: 'بنك قطر الوطني' },
    QISB: { short: 'QIB', en: 'Qatar Islamic Bank', ar: 'مصرف قطر الإسلامي' },
    CBQA: { short: 'CBQ', en: 'Commercial Bank of Qatar', ar: 'البنك التجاري القطري' },
    DOHB: { short: 'DOHA', en: 'Doha Bank', ar: 'بنك الدوحة' },
};
export const BH_BANKS = {
    NBOB: { short: 'NBB', en: 'National Bank of Bahrain', ar: 'بنك البحرين الوطني' },
    BBKU: { short: 'BBK', en: 'Bank of Bahrain and Kuwait', ar: 'بنك البحرين والكويت' },
};

const TABLES = { SA: SA_BANKS, AE: AE_BANKS, KW: KW_BANKS, QA: QA_BANKS, BH: BH_BANKS };

export function lookupBank(country, code) {
    const table = TABLES[country];
    if (!table || !code) return null;
    return table[code] ?? null;
}
