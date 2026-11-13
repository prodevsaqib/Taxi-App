export type Place = {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  kind?: 'airport' | 'station' | 'landmark' | 'area';
};

// Demo gazetteer of London locations. Swap for a geocoding API in production.
export const PLACES: Place[] = [
  { id: 'lhr', name: 'Heathrow Airport', address: 'Terminal 2–5, Hounslow TW6', lat: 51.47, lng: -0.4543, kind: 'airport' },
  { id: 'lgw', name: 'Gatwick Airport', address: 'Horley, Gatwick RH6', lat: 51.1537, lng: -0.1821, kind: 'airport' },
  { id: 'lcy', name: 'London City Airport', address: 'Hartmann Rd, E16', lat: 51.5048, lng: 0.0495, kind: 'airport' },
  { id: 'stn', name: 'Stansted Airport', address: 'Bassingbourn Rd, CM24', lat: 51.886, lng: 0.2389, kind: 'airport' },
  { id: 'kgx', name: "King's Cross St Pancras", address: 'Euston Rd, N1C', lat: 51.5308, lng: -0.1238, kind: 'station' },
  { id: 'pad', name: 'Paddington Station', address: 'Praed St, W2', lat: 51.5154, lng: -0.1755, kind: 'station' },
  { id: 'wat', name: 'Waterloo Station', address: 'Waterloo Rd, SE1', lat: 51.5031, lng: -0.1132, kind: 'station' },
  { id: 'vic', name: 'Victoria Station', address: 'Victoria St, SW1', lat: 51.4952, lng: -0.1441, kind: 'station' },
  { id: 'lst', name: 'Liverpool Street', address: 'Bishopsgate, EC2M', lat: 51.5178, lng: -0.0823, kind: 'station' },
  { id: 'eus', name: 'Euston Station', address: 'Euston Rd, NW1', lat: 51.5282, lng: -0.1337, kind: 'station' },
  { id: 'cnw', name: 'Canary Wharf', address: 'Canada Square, E14', lat: 51.5054, lng: -0.0235, kind: 'area' },
  { id: 'oxc', name: 'Oxford Circus', address: 'Regent St, W1', lat: 51.5152, lng: -0.1419, kind: 'landmark' },
  { id: 'cov', name: 'Covent Garden', address: 'The Piazza, WC2E', lat: 51.5117, lng: -0.124, kind: 'area' },
  { id: 'shd', name: 'The Shard', address: '32 London Bridge St, SE1', lat: 51.5045, lng: -0.0865, kind: 'landmark' },
  { id: 'bkp', name: 'Buckingham Palace', address: 'Westminster, SW1A', lat: 51.5014, lng: -0.1419, kind: 'landmark' },
  { id: 'o2', name: 'The O2', address: 'Peninsula Square, SE10', lat: 51.503, lng: 0.0032, kind: 'landmark' },
  { id: 'wem', name: 'Wembley Stadium', address: 'Wembley HA9', lat: 51.556, lng: -0.2796, kind: 'landmark' },
  { id: 'shb', name: 'Shoreditch High Street', address: 'Shoreditch, E1', lat: 51.5233, lng: -0.0754, kind: 'area' },
  { id: 'cam', name: 'Camden Market', address: 'Camden Lock Pl, NW1', lat: 51.5413, lng: -0.1466, kind: 'area' },
  { id: 'gre', name: 'Greenwich', address: 'Cutty Sark, SE10', lat: 51.4826, lng: -0.0077, kind: 'area' },
  { id: 'ken', name: 'South Kensington', address: 'Exhibition Rd, SW7', lat: 51.4941, lng: -0.1738, kind: 'area' },
  { id: 'ric', name: 'Richmond', address: 'Richmond TW9', lat: 51.4613, lng: -0.3037, kind: 'area' },
  { id: 'whf', name: 'Westfield White City', address: 'Ariel Way, W12', lat: 51.5072, lng: -0.2213, kind: 'area' },
];

export const DEFAULT_PICKUP = PLACES.find((p) => p.id === 'oxc')!;

export function searchPlaces(query: string): Place[] {
  const q = query.trim().toLowerCase();
  if (!q) return PLACES;
  return PLACES.filter(
    (p) => p.name.toLowerCase().includes(q) || p.address.toLowerCase().includes(q),
  );
}
