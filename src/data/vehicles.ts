export type VehicleClassId = 'saloon' | 'electric' | 'executive' | 'estate' | 'mpv';

export type VehicleClass = {
  id: VehicleClassId;
  name: string;
  description: string;
  example: string;
  seats: number;
  bags: number;
  baseFare: number; // GBP
  perMile: number;
  perMinute: number;
  minimumFare: number;
  icon: 'car-outline' | 'car-sport-outline' | 'leaf-outline' | 'briefcase-outline' | 'bus-outline';
};

export const VEHICLE_CLASSES: VehicleClass[] = [
  { id: 'saloon', name: 'Saloon', description: 'Everyday rides', example: 'Toyota Corolla or similar', seats: 4, bags: 2, baseFare: 3.5, perMile: 2.1, perMinute: 0.3, minimumFare: 9, icon: 'car-outline' },
  { id: 'electric', name: 'Electric', description: 'Zero-emission saloon', example: 'Tesla Model 3 or similar', seats: 4, bags: 2, baseFare: 3.8, perMile: 2.25, perMinute: 0.3, minimumFare: 10, icon: 'leaf-outline' },
  { id: 'executive', name: 'Executive', description: 'Premium, quiet comfort', example: 'Mercedes E-Class or similar', seats: 3, bags: 2, baseFare: 6, perMile: 3.4, perMinute: 0.45, minimumFare: 18, icon: 'briefcase-outline' },
  { id: 'estate', name: 'Estate', description: 'Extra luggage space', example: 'Skoda Superb Estate or similar', seats: 4, bags: 4, baseFare: 4.5, perMile: 2.5, perMinute: 0.35, minimumFare: 12, icon: 'car-sport-outline' },
  { id: 'mpv', name: 'People Carrier', description: 'Groups up to 6', example: 'Mercedes V-Class or similar', seats: 6, bags: 5, baseFare: 6.5, perMile: 3.1, perMinute: 0.45, minimumFare: 20, icon: 'bus-outline' },
];

export function getVehicle(id: VehicleClassId): VehicleClass {
  return VEHICLE_CLASSES.find((v) => v.id === id) ?? VEHICLE_CLASSES[0];
}
