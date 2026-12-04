function normalizeAngle(deg) {
  return ((deg % 360) + 360) % 360;
}

function shortestAngleDelta(from, to) {
  return ((to - from + 540) % 360) - 180;
}

export function createCompassController({ onUpdate, onUnavailable }) {
  let active = false;
  let eventName = null;
  let listener = null;
  let timeoutId = null;
  let hasReading = false;
  let smoothedHeading = null;
  let smoothedAltitude = null;

  function handleOrientation(e) {
    let rawHeading = null;

    // iOS Safari provides magnetic heading directly, but flips its reference axis
    // by 180° once portrait tilt crosses beta > 135° (> 45° sky elevation)
    if (typeof e.webkitCompassHeading === "number" && !Number.isNaN(e.webkitCompassHeading)) {
      let heading = normalizeAngle(e.webkitCompassHeading);
      if (typeof e.beta === "number" && !Number.isNaN(e.beta) && e.beta > 135) {
        heading = normalizeAngle(heading + 180);
      }
      rawHeading = heading;
    } else if (typeof e.alpha === "number" && !Number.isNaN(e.alpha)) {
      // Android Chrome absolute orientation (alpha runs counter-clockwise)
      rawHeading = normalizeAngle(360 - e.alpha);
    }

    if (rawHeading === null) return;

    hasReading = true;
    if (timeoutId) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }

    // Portrait tilt: 90° beta = upright facing horizon (0° alt), 180° beta = facing straight up (90° alt)
    const rawAltitude =
      typeof e.beta === "number" && !Number.isNaN(e.beta)
        ? Math.max(-90, Math.min(90, e.beta - 90))
        : 0;

    if (smoothedHeading === null) {
      smoothedHeading = rawHeading;
      smoothedAltitude = rawAltitude;
    } else {
      const alphaSmooth = 0.22;
      smoothedHeading = normalizeAngle(
        smoothedHeading + shortestAngleDelta(smoothedHeading, rawHeading) * alphaSmooth
      );
      smoothedAltitude = smoothedAltitude + (rawAltitude - smoothedAltitude) * alphaSmooth;
    }

    onUpdate({
      heading: smoothedHeading,
      altitude: smoothedAltitude,
    });
  }

  async function start() {
    if (active) return true;

    if (!window.isSecureContext) {
      onUnavailable("Live Compass requires HTTPS (deploy to Vercel to test on mobile).");
      return false;
    }

    if (typeof window.DeviceOrientationEvent === "undefined") {
      onUnavailable("Orientation sensors are not supported on this device.");
      return false;
    }

    // iOS 13+ requires an explicit permission request inside a user click gesture
    if (typeof window.DeviceOrientationEvent.requestPermission === "function") {
      try {
        const result = await window.DeviceOrientationEvent.requestPermission();
        if (result !== "granted") {
          onUnavailable("Compass permission was denied.");
          return false;
        }
      } catch {
        onUnavailable("Unable to request compass permission.");
        return false;
      }
    }

    active = true;
    hasReading = false;
    smoothedHeading = null;
    smoothedAltitude = null;

    eventName =
      "ondeviceorientationabsolute" in window
        ? "deviceorientationabsolute"
        : "deviceorientation";
    listener = handleOrientation;
    window.addEventListener(eventName, listener, true);

    timeoutId = setTimeout(() => {
      if (!hasReading && active) {
        stop();
        onUnavailable("No compass sensor detected. Use the time scrubber on desktop.");
      }
    }, 1500);

    return true;
  }

  function stop() {
    active = false;
    if (timeoutId) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
    if (listener && eventName) {
      window.removeEventListener(eventName, listener, true);
    }
    listener = null;
    eventName = null;
  }

  return {
    start,
    stop,
    isActive: () => active,
  };
}

export function getAimGuidance(phoneHeading, phoneAlt, targetAz, targetAlt) {
  if (targetAlt < 0) {
    return { aligned: false, text: "TARGET BELOW HORIZON" };
  }

  const azDelta = shortestAngleDelta(phoneHeading, targetAz);
  const altDelta = targetAlt - phoneAlt;

  const azAligned = Math.abs(azDelta) <= 12;
  const altAligned = Math.abs(altDelta) <= 12;

  if (azAligned && altAligned) {
    return {
      aligned: true,
      text: `ALIGNED · ${Math.round(targetAz)}° AT ${Math.round(targetAlt)}° ALT`,
    };
  }

  const turnText = azAligned
    ? "ON BEARING"
    : azDelta > 0
      ? `TURN RIGHT ${Math.round(Math.abs(azDelta))}°`
      : `TURN LEFT ${Math.round(Math.abs(azDelta))}°`;

  const tiltText = altAligned
    ? "ALTITUDE SET"
    : altDelta > 0
      ? `TILT UP ${Math.round(Math.abs(altDelta))}°`
      : `TILT DOWN ${Math.round(Math.abs(altDelta))}°`;

  return {
    aligned: false,
    text: `${turnText} · ${tiltText}`,
  };
}
