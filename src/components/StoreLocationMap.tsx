import React, { useEffect, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Clock, ExternalLink, LocateFixed, MapPin, Navigation } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { DEFAULT_STORE_COORDS } from '../data/seedData';
import { captureStoreLocationWithAddress, MAPS_API_KEY } from '../utils/storeLocation';

interface HQMarkerProps {
  lat: number;
  lng: number;
  storeName: string;
  address: string;
  hours: string;
}

const MapCameraSync: React.FC<{ lat: number; lng: number }> = ({ lat, lng }) => {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    map.panTo({ lat, lng });
  }, [map, lat, lng]);

  return null;
};

const StoreHQMarker: React.FC<HQMarkerProps> = ({ lat, lng, storeName, address, hours }) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [open, setOpen] = useState(true);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat, lng }}
        title={storeName}
        onClick={() => setOpen((prev) => !prev)}
      >
        <Pin background="#991B1B" borderColor="#D4AF37" glyphColor="#FFFFFF" scale={1.2} />
      </AdvancedMarker>

      {open && marker && (
        <InfoWindow anchor={marker} maxWidth={260} onCloseClick={() => setOpen(false)}>
          <div className="p-1 text-[#18181B]">
            <p className="font-serif font-bold text-sm">{storeName}</p>
            <p className="text-xs text-[#18181B]/75 mt-1">{address}</p>
            <p className="text-[11px] text-[#991B1B] mt-1 font-medium">{hours}</p>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

interface StoreLocationPreviewMapProps {
  lat: number;
  lng: number;
  storeName: string;
  address: string;
  hours: string;
  onSelectCoordinates?: (lat: number, lng: number) => void;
}

export const StoreLocationPreviewMap: React.FC<StoreLocationPreviewMapProps> = ({
  lat,
  lng,
  storeName,
  address,
  hours,
  onSelectCoordinates,
}) => {
  const safeLat = Number.isFinite(lat) ? lat : DEFAULT_STORE_COORDS.lat;
  const safeLng = Number.isFinite(lng) ? lng : DEFAULT_STORE_COORDS.lng;

  if (!MAPS_API_KEY) {
    return (
      <div className="rounded-xl border border-dashed border-white/25 bg-black/40 backdrop-blur-md p-4 text-xs text-white/75 flex items-center justify-between gap-3">
        <span>
          Vista previa del mapa disponible al configurar la clave de Google Maps Platform.
        </span>
        <span className="font-mono text-[11px] text-[#F3D37A] shrink-0">
          {safeLat.toFixed(5)}, {safeLng.toFixed(5)}
        </span>
      </div>
    );
  }

  return (
    <div className="rounded-xl overflow-hidden border border-white/20 bg-black/50 h-[250px] w-full">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        defaultCenter={{ lat: safeLat, lng: safeLng }}
        defaultZoom={16}
        gestureHandling="greedy"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        className="w-full h-full min-h-[250px]"
        onClick={(ev) => {
          const clicked = ev.detail.latLng;
          if (clicked && onSelectCoordinates) {
            onSelectCoordinates(
              Number(clicked.lat.toFixed(6)),
              Number(clicked.lng.toFixed(6))
            );
          }
        }}
      >
        <MapCameraSync lat={safeLat} lng={safeLng} />
        <StoreHQMarker
          lat={safeLat}
          lng={safeLng}
          storeName={storeName}
          address={address}
          hours={hours}
        />
      </GoogleMap>
    </div>
  );
};

export const StoreLocationMap: React.FC = () => {
  const { settings, authSession, saveSettings } = useStore();
  const placesLib = useMapsLibrary('places');
  const [updatingLoc, setUpdatingLoc] = useState(false);
  const [locFeedback, setLocFeedback] = useState('');
  const [locError, setLocError] = useState('');

  const position = {
    lat: Number.isFinite(Number(settings.store_lat))
      ? Number(settings.store_lat)
      : DEFAULT_STORE_COORDS.lat,
    lng: Number.isFinite(Number(settings.store_lng))
      ? Number(settings.store_lng)
      : DEFAULT_STORE_COORDS.lng,
  };

  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${position.lat},${position.lng}`;
  const isAdmin = authSession?.role === 'admin';

  const handleUseMyLocationForStore = async () => {
    setLocFeedback('');
    setLocError('');
    setUpdatingLoc(true);
    try {
      const resolved = await captureStoreLocationWithAddress(placesLib);
      const nextSettings = {
        ...settings,
        store_lat: resolved.lat,
        store_lng: resolved.lng,
        store_address: resolved.address || settings.store_address,
      };
      await saveSettings(nextSettings);
      if (resolved.address) {
        setLocFeedback('Ubicación y dirección de la tienda actualizadas con tu ubicación actual.');
      } else {
        setLocFeedback(
          'Coordenadas GPS actualizadas en el mapa. Verifica o ajusta la dirección escrita desde Administración.'
        );
      }
    } catch (err) {
      setLocError(err instanceof Error ? err.message : 'No se pudo obtener tu ubicación actual.');
    } finally {
      setUpdatingLoc(false);
    }
  };

  return (
    <section id="ubicacion" className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left: HQ Address Card */}
        <div className="lg:col-span-5 crystal-dark text-white rounded-2xl p-7 sm:p-9 flex flex-col justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#F3D37A]">
              Sede Principal Yunzan
            </p>
            <h2 className="font-serif text-3xl font-semibold mt-2 text-balance text-white">
              Visita Nuestro Showroom y Sede Mayorista
            </h2>
            <p className="mt-3 text-sm text-white/75 leading-relaxed">
              Conoce nuestras piezas en persona, retira tus pedidos sin costo de envío o coordina
              despachos al mayor directamente en nuestra sede física.
            </p>

            <div className="mt-6 space-y-4 pt-6 border-t border-white/15 text-sm">
              <div className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-[#F3D37A] mt-0.5 shrink-0" />
                <span className="text-white/90">{settings.store_address}</span>
              </div>
              <div className="flex items-start gap-3">
                <Clock className="w-4 h-4 text-[#F3D37A] mt-0.5 shrink-0" />
                <span className="text-white/90">{settings.store_hours}</span>
              </div>
              <div className="flex items-start gap-3">
                <Navigation className="w-4 h-4 text-[#F3D37A] mt-0.5 shrink-0" />
                <span className="font-mono text-xs tabular-nums text-white/70">
                  GPS: {position.lat.toFixed(5)}, {position.lng.toFixed(5)}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-8 space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href={directionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="crystal-gold inline-flex items-center gap-2 px-5 py-3 rounded-lg text-sm font-semibold transition-all"
              >
                <span>Cómo llegar en Google Maps</span>
                <ExternalLink className="w-4 h-4" />
              </a>

              {isAdmin && (
                <button
                  type="button"
                  disabled={updatingLoc}
                  onClick={() => void handleUseMyLocationForStore()}
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-lg border border-white/25 bg-white/10 text-xs font-semibold text-white hover:border-[#D4AF37] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <LocateFixed className={`w-4 h-4 text-[#F3D37A] ${updatingLoc ? 'animate-pulse' : ''}`} />
                  <span>{updatingLoc ? 'Ubicando...' : 'Usar mi ubicación actual'}</span>
                </button>
              )}
            </div>

            {locFeedback && <p className="text-xs text-emerald-300">{locFeedback}</p>}
            {locError && <p className="text-xs text-[#FCA5A5]">{locError}</p>}
          </div>
        </div>

        {/* Right: Interactive Google Map */}
        <div className="lg:col-span-7 crystal-panel rounded-2xl overflow-hidden min-h-[380px] h-[380px] lg:h-auto">
          {MAPS_API_KEY ? (
            <GoogleMap
              mapId="DEMO_MAP_ID"
              defaultCenter={position}
              defaultZoom={15}
              gestureHandling="cooperative"
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              className="w-full h-full min-h-[380px]"
            >
              <MapCameraSync lat={position.lat} lng={position.lng} />
              <StoreHQMarker
                lat={position.lat}
                lng={position.lng}
                storeName={settings.store_name}
                address={settings.store_address}
                hours={settings.store_hours}
              />
            </GoogleMap>
          ) : (
            <div className="w-full h-full min-h-[380px] flex flex-col items-center justify-center p-8 text-center">
              <MapPin className="w-10 h-10 text-[#F3D37A] mb-3" />
              <p className="font-serif text-xl font-semibold text-white">
                Sede {settings.store_name}
              </p>
              <p className="text-sm text-white/75 max-w-md mt-2">{settings.store_address}</p>
              <a
                href={directionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="crystal-crimson mt-4 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-white text-xs font-semibold"
              >
                Abrir ubicación en Google Maps
                <ExternalLink className="w-3.5 h-3.5 text-[#F3D37A]" />
              </a>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
