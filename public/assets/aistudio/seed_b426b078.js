// Sample inventory for the demo. Masaki Comfort II values come from the scope-of-work deck (slides 46–51);
// other listings, guests and reviews are illustrative sample data.
import { addDays } from './engine.js';

const childPolicyMC = [{ from: 0, to: 2, type: 'free' }, { from: 3, to: 10, type: 'pct', value: 30 }, { from: 11, to: 17, type: 'pct', value: 50 }];
const freeKids = [{ from: 0, to: 2, type: 'free' }, { from: 3, to: 17, type: 'free' }];
const std = (days = 7) => [{ id: 'flex', name: `Flexible – ${days} days`, type: 'standard', freeCancelDays: days, payNow: true, meals: 'Room only' }, { id: 'nr', name: 'Non-refundable', type: 'nonref', discount: 10, payNow: true, meals: 'Room only' }];
const bfast = [{ id: 'flex', name: 'Flexible – 5 days', type: 'standard', freeCancelDays: 5, payNow: true, meals: 'Breakfast included' }, { id: 'nr', name: 'Non-refundable', type: 'nonref', discount: 10, payNow: true, meals: 'Breakfast included' }];

const P = (o) => ({ status: 'open', currency: 'USD', groupPricing: true, singlePct: 10, weeklyPct: 10, monthlyPct: 20, memberPrices: true, maxNights: 90, childPolicy: freeKids, instant: true, languages: ['Swahili', 'English'], hostId: 'h-vsg', ...o });

export function seed(today) {
  const d = (n) => addDays(today, n);
  return {
    config: { commissionPct: 8, fx: 2700, cityTaxUSD: 1.5, memberPct: 10, holdMinutes: 14 },
    counters: { DAR: 106, ZNZ: 103, ARK: 101, MOS: 101, booking: 1290, hold: 0, payout: 40, app: 3 },
    users: [
      { id: 'g-amina', name: 'Amina Juma', email: 'amina@example.co.tz', phone: '+255 712 345 678', role: 'guest' },
      { id: 'h-vsg', name: 'ValenSaga Investment Ltd', role: 'host', kyc: 'approved', type: 'business', brela: '86585', tin: '115-594-265' },
      { id: 'h-neema', name: 'Neema Mollel', role: 'host', kyc: 'approved', type: 'individual' },
    ],
    properties: [
      P({ id: 'masaki-comfort-ii', name: 'Masaki Comfort II', number: 'MZ-DAR-000102', type: 'Apartment', city: 'Dar es Salaam', region: 'Dar es Salaam', area: 'Masaki', address: '7 Bandari Ln, House No. 07, Masaki, Dar es Salaam', lat: -6.75393, lng: 39.27648, quality: 3, seedScore: 8.8, seedCount: 24, vibe: 'city', palette: 0,
        childPolicy: childPolicyMC, checkIn: ['14:00', '17:00'], checkOut: ['09:00', '11:00'], smoking: false, pets: false, parties: false, ratePlans: std(7), freeWifi: true,
        highlights: ['Free WiFi', 'Free private parking', 'Air conditioning', 'Full kitchen'],
        facilities: { General: ['Air conditioning', 'Free WiFi', 'Non-smoking rooms', 'Family rooms'], 'Parking and transport': ['Free private parking', 'Airport shuttle (paid)'], 'Reception and cleaning': ['Private check-in', 'Daily housekeeping', 'Laundry'], 'Safety and security': ['24-hour security', 'CCTV', 'Smoke alarms', 'Fire extinguishers', 'First aid kit'], 'Cooking and cleaning': ['Kitchen', 'Washing machine'], Entertainment: ['Flat-screen TV'], 'Outside and view': ['Balcony', 'Garden view'] },
        about: 'A calm two-bedroom apartment on a quiet lane in Masaki, five minutes from the Slipway and Coco Beach. Floor-to-ceiling windows, a full kitchen, fast WiFi for remote work and a balcony over the garden.',
        neighbourhood: 'Masaki is Dar es Salaam’s embassy district: the Slipway shops and sunset bar, Coco Beach, Oyster Bay restaurants and the Sea Cliff all within a short drive.',
        host: 'GoValens runs serviced apartments across Masaki, Mikocheni and Tegeta. Our caretaker meets every guest on site.', openSince: 'March 2022', built: '2019', hostOnSite: false,
        keyCollection: 'Met on site by the caretaker. Keys 14:00–18:00. Electricity covered up to US$20 (TSh 50,000).',
        rooms: [{ id: 'mc2-2br', code: 'A3', name: 'Two-Bedroom Apartment', unitNo: 'MZ-DAR-000102-U01', count: 1, base: 67.93, maxGuests: 3, maxAdults: 2, maxChildren: 1, maxInfants: 1, size: 85, beds: ['Bedroom 1: 1 double bed', 'Bedroom 2: 1 single bed'], bathrooms: '1 private bathroom', amenities: ['Air conditioning', 'Kitchen', 'Washing machine', 'Flat-screen TV', 'Balcony', 'Desk'] }],
        launchDeal: { on: false } }),
      P({ id: 'masaki-comfort-apartments', name: 'Masaki Comfort Apartments', number: 'MZ-DAR-000103', type: 'Apartment', city: 'Dar es Salaam', region: 'Dar es Salaam', area: 'Masaki', address: 'Haile Selassie Rd, Masaki, Dar es Salaam', lat: -6.7462, lng: 39.2801, quality: 4, seedScore: 9.1, seedCount: 41, vibe: 'city', palette: 1, currency: 'TZS',
        checkIn: ['14:00', '20:00'], checkOut: ['08:00', '11:00'], smoking: false, pets: false, parties: false, ratePlans: std(5), weeklyPct: 10, monthlyPct: 20,
        highlights: ['Pass pricing: night, week, month', 'Pay by M-Pesa in nTZS', 'Free WiFi'],
        facilities: { General: ['Air conditioning', 'Free WiFi', 'Lift'], 'Parking and transport': ['Free private parking'], 'Reception and cleaning': ['24-hour front desk', 'Daily housekeeping'], 'Safety and security': ['24-hour security', 'Key card access'], 'Cooking and cleaning': ['Kitchenette', 'Minibar'], Entertainment: ['Flat-screen TV', 'Swimming pool'], 'Outside and view': ['Terrace'] },
        about: 'Serviced one-bedroom units with daily housekeeping and a rooftop terrace. Book by the night, the week or the month.', neighbourhood: 'Walk to Masaki’s cafés, banks and supermarkets.', host: 'Managed by GoValens.', openSince: 'January 2021', built: '2018', hostOnSite: true,
        keyCollection: 'Collect your StayPass key at reception from 14:00.',
        rooms: [{ id: 'mca-a3', code: 'A3', name: 'Unit A3 · One-Bedroom', unitNo: 'MZ-DAR-000103-U03', count: 4, base: 220000, maxGuests: 2, maxAdults: 2, maxChildren: 1, maxInfants: 1, size: 48, beds: ['Bedroom: 1 queen bed'], bathrooms: '1 private bathroom', amenities: ['Air conditioning', 'Kitchenette', 'Smart TV', 'Desk'] }],
        launchDeal: { on: false } }),
      P({ id: 'mikocheni-comfort-i', name: 'Mikocheni Comfort I', number: 'MZ-DAR-000104', type: 'Apartment', city: 'Dar es Salaam', region: 'Dar es Salaam', area: 'Mikocheni', address: 'Mikocheni B, Dar es Salaam', lat: -6.7613, lng: 39.2489, quality: 3, seedScore: 8.4, seedCount: 12, vibe: 'city', palette: 2, ratePlans: std(5),
        checkIn: ['14:00', '20:00'], checkOut: ['08:00', '11:00'], smoking: false, pets: true, parties: false, highlights: ['Pets on request', 'Garden', 'Free parking'],
        facilities: { General: ['Air conditioning', 'Free WiFi'], 'Parking and transport': ['Free private parking'], 'Outside and view': ['Garden view'], 'Cooking and cleaning': ['Kitchen'] },
        about: 'A three-bedroom family apartment with a shared garden in a quiet Mikocheni compound.', neighbourhood: 'Close to Shoppers Plaza and the Regent Estate.', host: 'Managed by GoValens.', openSince: 'June 2023', built: '2015',
        keyCollection: 'Caretaker on site.', launchDeal: { on: true, pct: 20, left: 3, until: d(90) },
        rooms: [{ id: 'mik-3br', code: 'B1', name: 'Three-Bedroom Apartment', unitNo: 'MZ-DAR-000104-U01', count: 2, base: 95, maxGuests: 6, maxAdults: 6, maxChildren: 3, maxInfants: 1, size: 120, beds: ['Bedroom 1: 1 king bed', 'Bedroom 2: 2 single beds', 'Bedroom 3: 1 double bed'], bathrooms: '2 bathrooms', amenities: ['Air conditioning', 'Kitchen', 'Washing machine', 'Flat-screen TV'] }] }),
      P({ id: 'tegeta-comfort', name: 'Tegeta Comfort', number: 'MZ-DAR-000105', type: 'Apartment', city: 'Dar es Salaam', region: 'Dar es Salaam', area: 'Tegeta', address: 'Nyuki Rd, off Bagamoyo Rd, Tegeta, Dar es Salaam', lat: -6.6512, lng: 39.2069, quality: 3, seedScore: 8.2, seedCount: 7, vibe: 'beach', palette: 3, ratePlans: std(5),
        checkIn: ['13:00', '20:00'], checkOut: ['08:00', '11:00'], smoking: false, pets: false, parties: false, highlights: ['Near Kunduchi beach', 'Free parking'],
        facilities: { General: ['Free WiFi'], 'Parking and transport': ['Free private parking'], 'Cooking and cleaning': ['Kitchen'] },
        about: 'Budget-friendly one-bedroom near Kunduchi beach and Mlimani City’s northern road.', neighbourhood: 'Kunduchi and Bahari beaches ten minutes away.', host: 'Managed by GoValens.', openSince: 'August 2024', built: '2020', keyCollection: 'Caretaker on site.', launchDeal: { on: true, pct: 20, left: 2, until: d(60) },
        rooms: [{ id: 'teg-1br', code: 'T1', name: 'One-Bedroom Apartment', unitNo: 'MZ-DAR-000105-U01', count: 3, base: 38, maxGuests: 2, maxAdults: 2, maxChildren: 1, maxInfants: 1, size: 45, beds: ['Bedroom: 1 double bed'], bathrooms: '1 private bathroom', amenities: ['Fan', 'Kitchen', 'TV'] }] }),
      P({ id: 'nungwi-beach-villa', name: 'Kendwa Rock Beach Villa', number: 'MZ-ZNZ-000102', type: 'Villa', city: 'Zanzibar', region: 'Zanzibar', area: 'Nungwi', address: 'Kendwa, Nungwi, Zanzibar North', lat: -5.7516, lng: 39.2934, quality: 4, seedScore: 9.2, seedCount: 63, vibe: 'beach', palette: 4, hostId: 'h-neema', ratePlans: bfast,
        checkIn: ['14:00', '22:00'], checkOut: ['07:00', '11:00'], smoking: false, pets: false, parties: false, highlights: ['Beachfront', 'Private pool', 'Breakfast included'],
        facilities: { General: ['Air conditioning', 'Free WiFi'], Entertainment: ['Swimming pool'], 'Outside and view': ['Terrace', 'View'], 'Parking and transport': ['Airport shuttle (paid)'] },
        about: 'Two-bedroom villa on the sand with a plunge pool and a sunset deck.', neighbourhood: 'Swimmable at all tides; dhow trips leave from the beach.', host: 'Neema hosts from Stone Town and visits every week.', openSince: 'May 2020', built: '2017', keyCollection: 'Met at the villa gate.', launchDeal: { on: false },
        rooms: [{ id: 'nun-villa', code: 'V1', name: 'Two-Bedroom Pool Villa', unitNo: 'MZ-ZNZ-000102-U01', count: 2, base: 210, maxGuests: 4, maxAdults: 4, maxChildren: 2, maxInfants: 1, size: 140, beds: ['Bedroom 1: 1 king bed', 'Bedroom 2: 2 single beds'], bathrooms: '2 private bathrooms', amenities: ['Private pool', 'Air conditioning', 'Outdoor shower'] }] }),
      P({ id: 'stone-town-suite', name: 'Shangani Heritage Suite', number: 'MZ-ZNZ-000103', type: 'Hotel', city: 'Zanzibar', region: 'Zanzibar', area: 'Stone Town', address: 'Shangani St, Stone Town, Zanzibar', lat: -6.1617, lng: 39.1866, quality: 4, seedScore: 8.7, seedCount: 88, vibe: 'culture', palette: 5, hostId: 'h-neema', ratePlans: bfast,
        checkIn: ['13:00', '23:00'], checkOut: ['06:00', '11:00'], smoking: false, pets: false, parties: false, highlights: ['Rooftop breakfast', 'Free cancellation', 'Historic building'],
        facilities: { General: ['Air conditioning', 'Free WiFi'], 'Reception and cleaning': ['24-hour front desk'], 'Outside and view': ['Terrace'] },
        about: 'Carved doors, four-poster beds and a rooftop over the Forodhani gardens.', neighbourhood: 'Two minutes to the night food market.', host: 'Family-run guest house.', openSince: '2016', built: '1890s', keyCollection: 'Reception, 24 hours.', launchDeal: { on: false },
        rooms: [{ id: 'st-dbl', code: 'S2', name: 'Deluxe Double', unitNo: 'MZ-ZNZ-000103-U01', count: 5, base: 120, maxGuests: 2, maxAdults: 2, maxChildren: 1, maxInfants: 1, size: 32, beds: ['1 four-poster double bed'], bathrooms: '1 private bathroom', amenities: ['Air conditioning', 'Minibar'] }] }),
      P({ id: 'paje-beach-house', name: 'Paje Kite Beach House', number: 'MZ-ZNZ-000104', type: 'Homes', city: 'Zanzibar', region: 'Zanzibar', area: 'Paje', address: 'Paje, Zanzibar South', lat: -6.2689, lng: 39.5338, quality: 3, seedScore: 9.0, seedCount: 31, vibe: 'beach', palette: 6, hostId: 'h-neema', ratePlans: bfast,
        checkIn: ['14:00', '20:00'], checkOut: ['07:00', '10:00'], smoking: false, pets: false, parties: false, highlights: ['Breakfast included', 'Kitesurf school next door'],
        facilities: { General: ['Free WiFi'], 'Outside and view': ['Garden view', 'Terrace'], 'Cooking and cleaning': ['Kitchen'] },
        about: 'Bright four-bedroom house on Paje’s lagoon, ideal for groups and kitesurfers.', neighbourhood: 'Beach bars and the Jozani forest nearby.', host: 'Neema’s team lives next door.', openSince: '2019', built: '2012', keyCollection: 'Met on site.', launchDeal: { on: false },
        rooms: [{ id: 'paje-4br', code: 'P4', name: 'Whole House · 4 bedrooms', unitNo: 'MZ-ZNZ-000104-U01', count: 1, base: 260, maxGuests: 8, maxAdults: 8, maxChildren: 4, maxInfants: 2, size: 220, beds: ['4 bedrooms · 5 beds'], bathrooms: '3 bathrooms', amenities: ['Kitchen', 'Outdoor shower', 'Hammocks'] }] }),
      P({ id: 'arusha-safari-lodge', name: 'Ngurdoto Safari Lodge', number: 'MZ-ARK-000101', type: 'Lodge', city: 'Arusha', region: 'Arusha', area: 'Usa River', address: 'Usa River, Arusha', lat: -3.3667, lng: 36.85, quality: 4, seedScore: 9.4, seedCount: 52, vibe: 'safari', palette: 7, ratePlans: bfast,
        checkIn: ['12:00', '22:00'], checkOut: ['06:00', '10:00'], smoking: false, pets: false, parties: false, highlights: ['Gateway to Arusha NP', 'Breakfast included', 'Game drives'],
        facilities: { General: ['Free WiFi'], Entertainment: ['Swimming pool'], 'Parking and transport': ['Free private parking', 'Airport shuttle (paid)'], 'Activities and wellness': ['Game drives', 'Walking safaris'] },
        about: 'Ten safari tents on a coffee farm with Mount Meru views.', neighbourhood: '20 minutes to Arusha National Park gate.', host: 'Owner-run lodge.', openSince: '2014', built: '2014', keyCollection: 'Reception.', launchDeal: { on: false },
        rooms: [{ id: 'ark-tent', code: 'L1', name: 'Luxury Safari Tent', unitNo: 'MZ-ARK-000101-U01', count: 10, base: 180, maxGuests: 3, maxAdults: 2, maxChildren: 1, maxInfants: 1, size: 40, beds: ['1 king bed'], bathrooms: 'En-suite', amenities: ['Private deck', 'Mosquito net'] }] }),
      P({ id: 'moshi-kili-view', name: 'Kibo View Home', number: 'MZ-MOS-000101', type: 'Homes', city: 'Moshi', region: 'Kilimanjaro', area: 'Shanty Town', address: 'Shanty Town, Moshi', lat: -3.3349, lng: 37.3404, quality: 3, seedScore: 8.9, seedCount: 19, vibe: 'safari', palette: 8, ratePlans: std(5),
        checkIn: ['14:00', '20:00'], checkOut: ['08:00', '11:00'], smoking: false, pets: false, parties: false, highlights: ['Kilimanjaro view', 'Climb staging'],
        facilities: { General: ['Free WiFi'], 'Outside and view': ['Garden view', 'View'], 'Cooking and cleaning': ['Kitchen'] },
        about: 'Cottage with a clear morning view of Kibo, popular before and after the climb.', neighbourhood: 'Quiet, leafy, near Moshi Club.', host: 'Local host family.', openSince: '2021', built: '2009', keyCollection: 'Met on site.', launchDeal: { on: true, pct: 20, left: 3, until: d(90) },
        rooms: [{ id: 'mos-cot', code: 'K1', name: 'Two-Bedroom Cottage', unitNo: 'MZ-MOS-000101-U01', count: 1, base: 75, maxGuests: 4, maxAdults: 4, maxChildren: 2, maxInfants: 1, size: 70, beds: ['Bedroom 1: 1 double', 'Bedroom 2: 2 singles'], bathrooms: '1 bathroom', amenities: ['Kitchen', 'Fireplace'] }] }),
    ],
    availability: {},
    holds: [],
    bookings: [
      { ref: 'BK-00ZQ-A3', propertyId: 'masaki-comfort-ii', roomTypeId: 'mc2-2br', ratePlanId: 'flex', checkIn: d(0), checkOut: d(1), rooms: 1, adults: 1, children: [], guest: { name: 'Robert Tunje', email: 'robert@example.com', phone: '+255 754 000 111', country: 'Tanzania' }, payment: { method: 'M-Pesa', amountTZS: 183400, escrow: 'held' }, totalTZS: 183400, commissionTZS: 14672, hostNetTZS: 168728, freeUntil: d(-7), nonref: false, pass: 'night', status: 'confirmed', bookedAt: Date.now() - 3 * 864e5, requests: 'Asked for WhatsApp contact' },
      { ref: 'BK-00ZR-V1', propertyId: 'nungwi-beach-villa', roomTypeId: 'nun-villa', ratePlanId: 'flex', checkIn: d(8), checkOut: d(12), rooms: 1, adults: 2, children: [], guest: { name: 'Amina Juma', email: 'amina@example.co.tz', phone: '+255 712 345 678', country: 'Tanzania' }, guestId: 'g-amina', payment: { method: 'M-Pesa', amountTZS: 2268000, escrow: 'held' }, totalTZS: 2268000, commissionTZS: 181440, hostNetTZS: 2086560, freeUntil: d(3), nonref: false, pass: 'night', status: 'confirmed', bookedAt: Date.now() - 10 * 864e5 },
      { ref: 'BK-00ZP-L1', propertyId: 'arusha-safari-lodge', roomTypeId: 'ark-tent', ratePlanId: 'flex', checkIn: d(-20), checkOut: d(-17), rooms: 1, adults: 2, children: [], guest: { name: 'Amina Juma', email: 'amina@example.co.tz', phone: '+255 712 345 678', country: 'Tanzania' }, guestId: 'g-amina', payment: { method: 'Airtel Money', amountTZS: 1458000, escrow: 'released' }, totalTZS: 1458000, commissionTZS: 116640, hostNetTZS: 1341360, freeUntil: d(-25), nonref: false, pass: 'night', status: 'confirmed', bookedAt: Date.now() - 40 * 864e5 },
      { ref: 'BK-00ZS-A3', propertyId: 'masaki-comfort-apartments', roomTypeId: 'mca-a3', ratePlanId: 'flex', checkIn: d(1), checkOut: d(4), rooms: 1, adults: 2, children: [], guest: { name: 'John Mushi', email: 'john@example.com', phone: '+255 713 222 333', country: 'Tanzania' }, payment: { method: 'Mixx by Yas', amountTZS: 660000, escrow: 'held' }, totalTZS: 660000, commissionTZS: 52800, hostNetTZS: 607200, freeUntil: d(-4), nonref: false, pass: 'night', status: 'confirmed', bookedAt: Date.now() - 2 * 864e5 },
      { ref: 'BK-00ZT-B1', propertyId: 'mikocheni-comfort-i', roomTypeId: 'mik-3br', ratePlanId: 'nr', checkIn: d(-2), checkOut: d(0), rooms: 1, adults: 4, children: [6], guest: { name: 'Grace Nyerere', email: 'grace@example.com', phone: '+255 715 444 555', country: 'Kenya' }, payment: { method: 'Card', amountTZS: 461700, escrow: 'held' }, totalTZS: 461700, commissionTZS: 36936, hostNetTZS: 424764, freeUntil: null, nonref: true, pass: 'night', status: 'confirmed', bookedAt: Date.now() - 9 * 864e5 },
    ],
    payouts: [{ id: 'PO-40', ref: 'BK-00ZP-L1', hostId: 'h-vsg', propertyId: 'arusha-safari-lodge', grossTZS: 1458000, commissionTZS: 116640, netTZS: 1341360, method: 'Selcom · NMB bank', at: Date.now() - 20 * 864e5, by: 'auto' }],
    reviews: [
      { ref: 'BK-00ZP-L1', propertyId: 'arusha-safari-lodge', guest: 'Amina', score: 9.6, cats: { Cleanliness: 10, Comfort: 9.5, Staff: 10, Location: 9, Facilities: 9.5, 'Value for money': 9.5 }, liked: 'Waking up to Meru, and the guides were brilliant.', disliked: 'Road in is bumpy after rain.', date: d(-16), reply: '' },
      { ref: 'BK-00X1-A3', propertyId: 'masaki-comfort-ii', guest: 'Daniel', score: 8.0, cats: { Cleanliness: 8, Comfort: 8, Staff: 9, Location: 9, Facilities: 7, 'Value for money': 8 }, liked: 'Feels like home, quiet street.', disliked: 'Toilets needed attention.', date: d(-35), reply: 'Asante Daniel — the bathroom was refitted in November.' },
      { ref: 'BK-00X2-A3', propertyId: 'masaki-comfort-ii', guest: 'Fatma', score: 10, cats: { Cleanliness: 10, Comfort: 10, Staff: 10, Location: 10, Facilities: 10, 'Value for money': 10 }, liked: 'Caretaker met us late at night. Spotless.', disliked: '', date: d(-50), reply: '' },
    ],
    threads: [
      { id: 't1', ref: 'BK-00ZQ-A3', propertyId: 'masaki-comfort-ii', guest: 'Robert Tunje', unread: 1, messages: [
        { from: 'guest', text: 'Hello, can I get your WhatsApp contact for arrival?', at: d(-1) + ' 18:02' },
        { from: 'host', text: 'Karibu Robert. Address: 7 Bandari Lane, Masaki. Check-in from 14:00; the caretaker will hand over keys.', at: d(-1) + ' 18:20' },
        { from: 'request', kind: 'Early check-in', text: 'Requests check-in at 12:00', status: 'pending', at: d(0) + ' 08:10' }] },
      { id: 't2', ref: 'BK-00ZS-A3', propertyId: 'masaki-comfort-apartments', guest: 'John Mushi', unread: 0, messages: [{ from: 'guest', text: 'Is there parking for one car?', at: d(-1) + ' 10:00' }, { from: 'host', text: 'Yes, free private parking in the basement.', at: d(-1) + ' 10:15' }] },
    ],
    platformNotices: [{ at: d(-12), text: 'Your November commission invoice is ready (8% of stays).' }, { at: d(-2), text: 'Add an exterior photo to lift Masaki Comfort II’s page score from 97% to 100%.' }],
    applications: [
      { id: 'APP-1', kind: 'listing', status: 'pending', submitted: d(-1), hostName: 'Baraka Shirima', hostType: 'individual', data: { name: 'Oysterbay Garden Flat', type: 'Apartment', city: 'Dar es Salaam', area: 'Oysterbay', price: 55, guests: 2, bedrooms: 1, bathrooms: 1, photos: 12 } },
      { id: 'APP-2', kind: 'kyc', status: 'pending', submitted: d(-2), hostName: 'Zuri Coast Ltd', hostType: 'business', data: { name: 'Zuri Coast Ltd', brela: '154 220', tin: '128-776-410', phone: '+255 777 100 200', docs: 'BRELA certificate, TIN, director NIDA' } },
      { id: 'APP-3', kind: 'claim', status: 'pending', submitted: d(-1), hostName: 'ValenSaga Investment Ltd', hostType: 'business', data: { name: 'Damage claim · BK-00ZT-B1', ref: 'BK-00ZT-B1', amountTZS: 80000, evidence: '2 photos: broken glass table top' } },
    ],
    wishlist: ['nungwi-beach-villa'],
    audit: [],
    me: { signedIn: true, userId: 'g-amina', currency: 'USD', lang: 'en', adminRole: 'super' },
  };
}
