import React from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { MAPS_API_KEY } from '../utils/storeLocation';

export const MapsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  if (!MAPS_API_KEY) {
    return <>{children}</>;
  }

  return (
    <APIProvider apiKey={MAPS_API_KEY} libraries={['marker', 'places']} language="es" region="VE">
      {children}
    </APIProvider>
  );
};
