// Comparison stills for refinement passes. Reachable only by typing the URL: `?yaw=` (degrees)
// holds the turntable at an angle, `?t=` (seconds) freezes the idle and the breeze, and
// `?tilt=` (degrees) sets the camera elevation, and `?zoom=` with `?focus=` (a height in metres)
// moves in for close-ups. Missing or invalid values give the normal page.

function number(parameters, name) {
  const raw = parameters.get(name);
  if (raw === null || raw.trim() === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

export function readAuthoring(search) {
  const parameters = new URLSearchParams(search);
  const yaw = number(parameters, 'yaw');
  const time = number(parameters, 't');
  const tilt = number(parameters, 'tilt');
  const zoom = number(parameters, 'zoom');
  const focus = number(parameters, 'focus');
  return {
    zoom: zoom !== null && zoom > 1 ? zoom : null,
    focus,
    yaw: yaw === null ? null : (yaw * Math.PI) / 180,
    time,
    tilt: tilt === null ? null : (tilt * Math.PI) / 180,
  };
}
