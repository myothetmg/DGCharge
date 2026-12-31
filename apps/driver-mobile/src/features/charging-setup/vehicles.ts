import { apiRequest } from '../../core';

export type ChargingVehicle = {
  id: string;
  plate_number: string;
  brand: string | null;
  model: string | null;
  owner_type: 'individual_driver' | 'fleet';
  status: string;
  eligible: boolean;
  selection_blocker: 'active_session' | 'reservation' | null;
};

type VehiclePage = { items: ChargingVehicle[]; page: number; total_pages: number };

export function canSelectVehicle(vehicle: ChargingVehicle, driverType: string | undefined) {
  return vehicle.status === 'active' && vehicle.eligible === true && vehicle.selection_blocker === null
    && ((driverType === 'individual' && vehicle.owner_type === 'individual_driver')
      || (driverType === 'fleet' && vehicle.owner_type === 'fleet'));
}

export async function loadChargingVehicles(driverType: string | undefined, signal: AbortSignal) {
  const vehicles = new Map<string, ChargingVehicle>();
  let page = 1;
  let totalPages = 1;
  do {
    const result = await apiRequest<VehiclePage>(`/drivers/me/vehicles?charging_setup=true&status=active&limit=100&page=${page}`, { signal });
    if (result.page !== page || !Number.isSafeInteger(result.total_pages) || result.total_pages < 0 || !Array.isArray(result.items)) {
      throw new Error('Invalid charging vehicle page');
    }
    totalPages = result.total_pages;
    for (const vehicle of result.items) {
      if ((driverType === 'individual' && vehicle.owner_type === 'individual_driver')
          || (driverType === 'fleet' && vehicle.owner_type === 'fleet')) vehicles.set(vehicle.id, vehicle);
    }
    page += 1;
  } while (page <= totalPages);
  return Array.from(vehicles.values());
}
