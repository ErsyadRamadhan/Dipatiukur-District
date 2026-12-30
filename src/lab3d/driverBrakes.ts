export interface BrakeState {
  brakePressure?: number;
  reverseDelay?: number;
}

// Integrate the pressure ramp over the frame. The pedal response and stopping
// distance stay close at 30, 60 and 120 Hz, including during short taps.
export function brakeStep(state: BrakeState, speed: number, throttle: number, handbrake: boolean,
                          dt: number, serviceRate: number, emergencyRate: number) {
  const stopping = handbrake || (speed * throttle < 0 && Math.abs(throttle) > .05);
  const pressure = state.brakePressure ?? 0;
  const command = handbrake ? 1 : stopping ? Math.abs(throttle) : 0;
  const rate = command > pressure ? (handbrake ? 11 : 6.6) : 14;
  const gain = -Math.expm1(-rate * dt);
  state.brakePressure = pressure + (command - pressure) * gain;
  if (throttle >= -.05) state.reverseDelay = 0;
  if (stopping) {
    const load = command * dt + (pressure - command) * gain / rate;
    const loss = (handbrake ? emergencyRate : serviceRate) * load;
    const remaining = Math.max(0, Math.abs(speed) - loss);
    if (speed > 0 && throttle < -.05 && !remaining) state.reverseDelay = .33;
    return remaining ? Math.sign(speed) * remaining : 0;
  }
  if (speed === 0 && (state.reverseDelay ?? 0) > 0) {
    state.reverseDelay = Math.max(0, state.reverseDelay! - dt);
    return 0;
  }
  return undefined;
}
