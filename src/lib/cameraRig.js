export const CAMERA_MODES = {
  FREE: 'free',
  RIDE: 'ride',
  TOP: 'top',
  SIDE: 'side',
};

export function getCameraPreset(mode, bearing = -20) {
  switch (mode) {
    case CAMERA_MODES.TOP:
      return { pitch: 0, bearing: 0, zoom: 15.2 };
    case CAMERA_MODES.SIDE:
      return { pitch: 52, bearing: (bearing + 90) % 360, zoom: 15.8 };
    case CAMERA_MODES.RIDE:
      return { pitch: 44, bearing, zoom: 15.6 };
    default:
      return null;
  }
}

export function attachGestureRelease(map, onRelease) {
  const handleUserMove = (e) => {
    if (e?.originalEvent) {
      onRelease();
    }
  };

  map.on('dragstart', handleUserMove);
  map.on('zoomstart', handleUserMove);
  map.on('rotatestart', handleUserMove);

  return () => {
    map.off('dragstart', handleUserMove);
    map.off('zoomstart', handleUserMove);
    map.off('rotatestart', handleUserMove);
  };
}
