export type Driver = {
  name: string;
  rating: number;
  trips: number;
  car: string;
  colour: string;
  plate: string;
  phone: string;
};

const DRIVERS: Omit<Driver, 'car'>[] = [
  { name: 'Daniel O.', rating: 4.9, trips: 3120, colour: 'Black', plate: 'LK72 XRT', phone: '+44 20 7946 0101' },
  { name: 'Priya S.', rating: 4.95, trips: 1844, colour: 'Silver', plate: 'LB21 KDN', phone: '+44 20 7946 0102' },
  { name: 'Marek W.', rating: 4.8, trips: 5210, colour: 'Grey', plate: 'LR70 VWA', phone: '+44 20 7946 0103' },
  { name: 'Aisha K.', rating: 4.92, trips: 2675, colour: 'White', plate: 'LN23 PZE', phone: '+44 20 7946 0104' },
  { name: 'Tom H.', rating: 4.87, trips: 980, colour: 'Blue', plate: 'LF22 HJC', phone: '+44 20 7946 0105' },
];

const CARS: Record<string, string> = {
  saloon: 'Toyota Corolla Hybrid',
  electric: 'Tesla Model 3',
  executive: 'Mercedes E-Class',
  estate: 'Skoda Superb Estate',
  mpv: 'Mercedes V-Class',
};

export function assignDriver(vehicleId: string): Driver {
  const d = DRIVERS[Math.floor(Math.random() * DRIVERS.length)];
  return { ...d, car: CARS[vehicleId] ?? CARS.saloon };
}
