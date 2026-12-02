export const MAPS_API_KEY =
  (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';

export interface StoreCoordinates {
  lat: number;
  lng: number;
}

export interface ResolvedStoreLocation extends StoreCoordinates {
  address: string | null;
  quotaExceeded?: boolean;
}

export interface PlacesNearbyResult {
  formattedAddress?: string | null;
}

export interface PlacesLibraryLike {
  Place?: {
    searchNearby?: (request: {
      fields: string[];
      locationRestriction: {
        center: { lat: number; lng: number };
        radius: number;
      };
      maxResultCount?: number;
      rankPreference?: 'DISTANCE' | 'POPULARITY';
      language?: string;
      region?: string;
      internalUsageAttributionIds?: Iterable<string> | null;
    }) => Promise<{ places?: PlacesNearbyResult[] }>;
  };
}

function dispatchQuotaExceededIfNeeded(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  if (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('QuotaExceededError') ||
    msg.includes('429')
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    return true;
  }
  return false;
}

export function getCurrentBrowserPosition(): Promise<StoreCoordinates> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      reject(new Error('Tu navegador o dispositivo no soporta geolocalización GPS.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(
            new Error(
              'Permiso de ubicación denegado. Habilita la ubicación en tu navegador para usar tu dirección actual.'
            )
          );
          return;
        }
        if (err.code === err.POSITION_UNAVAILABLE) {
          reject(new Error('No se pudo determinar tu ubicación actual desde el dispositivo.'));
          return;
        }
        if (err.code === err.TIMEOUT) {
          reject(new Error('Tiempo de espera agotado al obtener tu ubicación actual.'));
          return;
        }
        reject(new Error('No se pudo leer tu ubicación GPS actual.'));
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  });
}

export async function resolveAddressFromCoordinates(
  lat: number,
  lng: number,
  placesLib: PlacesLibraryLike | null
): Promise<{ address: string | null; quotaExceeded: boolean }> {
  if (!placesLib?.Place?.searchNearby) {
    return { address: null, quotaExceeded: false };
  }

  const radii = [350, 1500];
  for (const radius of radii) {
    try {
      const { places } = await placesLib.Place.searchNearby({
        fields: ['formattedAddress'],
        locationRestriction: {
          center: { lat, lng },
          radius,
        },
        maxResultCount: 3,
        rankPreference: 'DISTANCE',
        language: 'es',
        region: 'VE',
        internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
      });

      const match = places?.find(
        (place) =>
          typeof place.formattedAddress === 'string' && place.formattedAddress.trim().length > 0
      );
      if (match?.formattedAddress) {
        return { address: match.formattedAddress.trim(), quotaExceeded: false };
      }
    } catch (err) {
      if (dispatchQuotaExceededIfNeeded(err)) {
        return { address: null, quotaExceeded: true };
      }
      return { address: null, quotaExceeded: false };
    }
  }

  return { address: null, quotaExceeded: false };
}

export async function captureStoreLocationWithAddress(
  placesLib: PlacesLibraryLike | null
): Promise<ResolvedStoreLocation> {
  const coords = await getCurrentBrowserPosition();
  const resolved = await resolveAddressFromCoordinates(coords.lat, coords.lng, placesLib);
  return {
    ...coords,
    address: resolved.address,
    quotaExceeded: resolved.quotaExceeded,
  };
}
