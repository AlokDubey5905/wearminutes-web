import { useEffect, useRef, useState } from "react";
import { importLibrary, setOptions } from "@googlemaps/js-api-loader";
import { Tracking } from "./api";

const defaultCenter = { lat: 26.4499, lng: 80.3319 };

let mapsLibraryPromise: Promise<google.maps.MapsLibrary> | null = null;
let configuredApiKey: string | null = null;

function loadMapsLibrary(apiKey: string) {
  if (!mapsLibraryPromise) {
    configuredApiKey = apiKey;
    setOptions({ key: apiKey, v: "weekly" });
    mapsLibraryPromise = importLibrary("maps")
      .then((library) => library as google.maps.MapsLibrary)
      .catch((error: unknown) => {
        mapsLibraryPromise = null;
        configuredApiKey = null;
        throw error;
      });
  } else if (configuredApiKey !== apiKey) {
    return Promise.reject(new Error("Google Maps API key changed after the Maps API was loaded"));
  }
  return mapsLibraryPromise;
}

function coordinate(latitude: number | null, longitude: number | null) {
  return latitude !== null && longitude !== null
    ? { lat: latitude, lng: longitude }
    : null;
}

export default function LiveTrackingMap({ tracking }: { tracking: Tracking }) {
  const mapElement = useRef<HTMLDivElement>(null);
  const map = useRef<google.maps.Map | null>(null);
  const courierMarker = useRef<google.maps.Marker | null>(null);
  const destinationMarker = useRef<google.maps.Marker | null>(null);
  const animationFrame = useRef<number | null>(null);
  const boundsInitialized = useRef(false);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState("");
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  const courier = coordinate(tracking.deliveryPartnerLatitude, tracking.deliveryPartnerLongitude);
  const destination = coordinate(tracking.destinationLatitude, tracking.destinationLongitude);

  useEffect(() => {
    if (!apiKey) {
      setMapError("Set VITE_GOOGLE_MAPS_API_KEY to enable the live map.");
      return;
    }

    let cancelled = false;
    void loadMapsLibrary(apiKey).then(({ Map }) => {
      if (cancelled || !mapElement.current) return;
      map.current = new Map(mapElement.current, {
        center: defaultCenter,
        zoom: 14,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true,
        clickableIcons: false,
      });
      setMapReady(true);
    }).catch(() => {
      if (!cancelled) {
        setMapError("Google Maps could not load. Check the API key, Maps JavaScript API, billing, and referrer restrictions.");
      }
    });

    return () => {
      cancelled = true;
      if (animationFrame.current !== null) {
        window.cancelAnimationFrame(animationFrame.current);
      }
      courierMarker.current?.setMap(null);
      destinationMarker.current?.setMap(null);
      map.current = null;
      courierMarker.current = null;
      destinationMarker.current = null;
      setMapReady(false);
    };
  }, [apiKey]);

  useEffect(() => {
    if (!mapReady || !map.current) return;

    if (courier) {
      if (!courierMarker.current) {
        courierMarker.current = new google.maps.Marker({
          map: map.current,
          position: courier,
          title: tracking.deliveryPartnerName ?? "Delivery partner",
          icon: {
            path: google.maps.SymbolPath.CIRCLE,
            scale: 10,
            fillColor: "#315b43",
            fillOpacity: 1,
            strokeColor: "#ffffff",
            strokeWeight: 3,
          },
          zIndex: 2,
        });
      } else {
        const from = courierMarker.current.getPosition()?.toJSON() ?? courier;
        const startedAt = performance.now();
        const duration = 900;
        if (animationFrame.current !== null) {
          window.cancelAnimationFrame(animationFrame.current);
        }
        const animate = (now: number) => {
          const progress = Math.min((now - startedAt) / duration, 1);
          const eased = 1 - (1 - progress) ** 3;
          courierMarker.current?.setPosition({
            lat: from.lat + (courier.lat - from.lat) * eased,
            lng: from.lng + (courier.lng - from.lng) * eased,
          });
          if (progress < 1) {
            animationFrame.current = window.requestAnimationFrame(animate);
          }
        };
        animationFrame.current = window.requestAnimationFrame(animate);
      }
    }

    if (destination) {
      if (!destinationMarker.current) {
        destinationMarker.current = new google.maps.Marker({
          map: map.current,
          position: destination,
          title: "Delivery destination",
          label: { text: "You", color: "#315b43", fontWeight: "700" },
          zIndex: 1,
        });
      } else {
        destinationMarker.current.setPosition(destination);
      }
    }

    if (!boundsInitialized.current) {
      if (courier && destination) {
        const bounds = new google.maps.LatLngBounds();
        bounds.extend(courier);
        bounds.extend(destination);
        if (Math.abs(courier.lat - destination.lat) > 0.001
          || Math.abs(courier.lng - destination.lng) > 0.001) {
          map.current.fitBounds(bounds, 60);
        } else {
          map.current.setCenter(courier);
          map.current.setZoom(15);
        }
        boundsInitialized.current = true;
      } else if (courier || destination) {
        map.current.setCenter(courier ?? destination ?? defaultCenter);
        boundsInitialized.current = true;
      }
    }
  }, [
    courier?.lat,
    courier?.lng,
    destination?.lat,
    destination?.lng,
    mapReady,
    tracking.deliveryPartnerName,
  ]);

  return (
    <div className="live-map" aria-label={`Live map for order ${tracking.orderId}`}>
      <div className="live-map-canvas" ref={mapElement} />
      {mapError && <div className="live-map-message" role="status">{mapError}</div>}
      {!mapError && !mapReady && <div className="live-map-message" role="status">Loading live map…</div>}
      {mapReady && !courier && (
        <div className="live-map-waiting" role="status">Waiting for the courier’s first location update</div>
      )}
    </div>
  );
}
