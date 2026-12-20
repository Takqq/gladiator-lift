import { useCallback, useEffect, useRef, useState } from 'react';

export type HeartRateStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

export interface HeartRateZone {
  num: 1 | 2 | 3 | 4 | 5;
  label: string;
  color: string;
  lightColor: string;
}

export interface HeartRateMonitorState {
  isSupported: boolean;
  status: HeartRateStatus;
  statusDetail: string | null;
  bpm: number | null;
  avgBpm: number | null;
  maxBpm: number | null;
  sampleCount: number;
  zone: HeartRateZone | null;
  deviceName: string | null;
  lastDeviceName: string | null;
  error: string | null;
  isStale: boolean;
  connect: (scanByName?: boolean) => Promise<void>;
  disconnect: () => void;
  resetStats: () => void;
}

// Minimal Web Bluetooth type shims so strict TypeScript compiles cleanly without extra @types packages
interface BluetoothCharacteristicLike extends EventTarget {
  value?: DataView;
  properties?: {
    notify?: boolean;
    indicate?: boolean;
    read?: boolean;
  };
  startNotifications(): Promise<BluetoothCharacteristicLike>;
  stopNotifications(): Promise<BluetoothCharacteristicLike>;
}

interface BluetoothServiceLike {
  getCharacteristic(uuid: string | number): Promise<BluetoothCharacteristicLike>;
}

interface BluetoothGattServerLike {
  connected: boolean;
  connect(): Promise<BluetoothGattServerLike>;
  disconnect(): void;
  getPrimaryService(uuid: string | number): Promise<BluetoothServiceLike>;
}

interface BluetoothDeviceLike extends EventTarget {
  id: string;
  name?: string;
  gatt?: BluetoothGattServerLike;
}

interface NavigatorBluetoothLike {
  requestDevice(options: {
    filters: Array<{ services?: Array<string | number>; namePrefix?: string }>;
    optionalServices?: Array<string | number>;
  }): Promise<BluetoothDeviceLike>;
  getDevices?: () => Promise<BluetoothDeviceLike[]>;
}

const HR_DEVICE_STORAGE_KEY = 'gladiator_lift_hr_device_v1';
const HR_SERVICE_UUID = 'heart_rate'; // Standard BLE 0x180D
const HR_MEASUREMENT_UUID = 'heart_rate_measurement'; // Standard BLE 0x2A37

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, stepLabel: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error(`Timed out while ${stepLabel}. Tap Cancel and retry.`));
    }, timeoutMs);
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export function getHeartRateZone(bpm: number): HeartRateZone {
  if (bpm >= 172) {
    return { num: 5, label: 'Peak', color: '#f43f5e', lightColor: '#be123c' };
  }
  if (bpm >= 153) {
    return { num: 4, label: 'Threshold', color: '#f97316', lightColor: '#c2410c' };
  }
  if (bpm >= 134) {
    return { num: 3, label: 'Tempo', color: '#eab308', lightColor: '#a16207' };
  }
  if (bpm >= 114) {
    return { num: 2, label: 'Aerobic', color: '#4ade80', lightColor: '#15803d' };
  }
  return { num: 1, label: 'Recovery', color: '#5bc0eb', lightColor: '#0369a1' };
}

/** Parse Bluetooth GATT 0x2A37 Heart Rate Measurement payload */
function parseHeartRateValue(dataView: DataView): number | null {
  if (dataView.byteLength < 2) return null;
  const flags = dataView.getUint8(0);
  const isUint16 = (flags & 0x01) !== 0;
  const bpm = isUint16
    ? dataView.byteLength >= 3
      ? dataView.getUint16(1, true)
      : 0
    : dataView.getUint8(1);
  if (!Number.isFinite(bpm) || bpm < 30 || bpm > 240) return null;
  return bpm;
}

function getNavigatorBluetooth(): NavigatorBluetoothLike | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as unknown as { bluetooth?: NavigatorBluetoothLike };
  return nav.bluetooth ?? null;
}

function loadLastDeviceName(): string | null {
  try {
    return localStorage.getItem(HR_DEVICE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveLastDeviceName(name: string): void {
  try {
    localStorage.setItem(HR_DEVICE_STORAGE_KEY, name);
  } catch {
    // ignore storage errors
  }
}

export function useHeartRateMonitor(): HeartRateMonitorState {
  const isSupported = getNavigatorBluetooth() !== null;
  const [status, setStatus] = useState<HeartRateStatus>('disconnected');
  const [statusDetail, setStatusDetail] = useState<string | null>(null);
  const [bpm, setBpm] = useState<number | null>(null);
  const [maxBpm, setMaxBpm] = useState<number | null>(null);
  const [sumBpm, setSumBpm] = useState<number>(0);
  const [sampleCount, setSampleCount] = useState<number>(0);
  const [deviceName, setDeviceName] = useState<string | null>(null);
  const [lastDeviceName, setLastDeviceName] = useState<string | null>(() => loadLastDeviceName());
  const [error, setError] = useState<string | null>(null);
  const [lastBeatAtMs, setLastBeatAtMs] = useState<number | null>(null);
  const [isStale, setIsStale] = useState<boolean>(false);

  const deviceRef = useRef<BluetoothDeviceLike | null>(null);
  const charRef = useRef<BluetoothCharacteristicLike | null>(null);
  const manualDisconnectRef = useRef<boolean>(false);
  const connectingRef = useRef<boolean>(false);
  const connectEpochRef = useRef<number>(0);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptsRef = useRef<number>(0);

  const handleCharacteristicChange = useCallback((event: Event) => {
    const target = event.target as BluetoothCharacteristicLike | null;
    if (!target?.value) return;
    const reading = parseHeartRateValue(target.value);
    if (reading === null) return;
    setBpm(reading);
    setMaxBpm((prev) => (prev === null || reading > prev ? reading : prev));
    setSumBpm((prev) => prev + reading);
    setSampleCount((prev) => prev + 1);
    setLastBeatAtMs(Date.now());
    setIsStale(false);
    setStatusDetail(null);
    setError(null);
  }, []);

  const clearReconnectTimer = () => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  };

  const attachDevice = useCallback(
    async (device: BluetoothDeviceLike, epoch: number) => {
      if (!device.gatt) {
        throw new Error('This Bluetooth device does not expose a GATT heart rate service.');
      }

      const name = device.name?.trim() || 'Heart Rate Monitor';
      deviceRef.current = device;

      setStatusDetail(`Connecting to ${name}...`);
      const server = await withTimeout(device.gatt.connect(), 12000, `connecting to ${name}`);
      if (connectEpochRef.current !== epoch || manualDisconnectRef.current) return;

      // Give Android Chrome's BLE GATT cache a moment to settle (prevents transient GATT error 133)
      await sleep(350);
      if (connectEpochRef.current !== epoch || manualDisconnectRef.current) return;

      setStatusDetail('Discovering Heart Rate service (0x180D)...');
      let service: BluetoothServiceLike;
      try {
        service = await withTimeout(
          server.getPrimaryService(HR_SERVICE_UUID),
          10000,
          'reading Heart Rate service'
        );
      } catch {
        // One clean retry after 500ms in case Android BLE bonding just completed
        if (connectEpochRef.current !== epoch || manualDisconnectRef.current) return;
        await sleep(500);
        const retryServer = server.connected
          ? server
          : await withTimeout(device.gatt.connect(), 10000, `reconnecting to ${name}`);
        service = await withTimeout(
          retryServer.getPrimaryService(HR_SERVICE_UUID),
          10000,
          'reading Heart Rate service'
        );
      }

      if (connectEpochRef.current !== epoch || manualDisconnectRef.current) return;

      setStatusDetail('Subscribing to live BPM stream...');
      const characteristic = await withTimeout(
        service.getCharacteristic(HR_MEASUREMENT_UUID),
        10000,
        'opening Heart Rate measurement'
      );

      if (connectEpochRef.current !== epoch || manualDisconnectRef.current) return;

      // Brief settle pause before CCCD write on Android Samsung/Chrome BLE stacks
      await sleep(250);
      if (connectEpochRef.current !== epoch || manualDisconnectRef.current) return;

      if (charRef.current) {
        charRef.current.removeEventListener(
          'characteristicvaluechanged',
          handleCharacteristicChange
        );
      }

      // Race startNotifications() against the first actual live BPM packet!
      // On Samsung / Android Chrome, live characteristicvaluechanged events can start flowing
      // even if Android swallows the onDescriptorWrite callback that resolves startNotifications().
      let gotFirstBeat = false;
      let resolveFirstBeat: (() => void) | null = null;
      const firstBeatPromise = new Promise<void>((resolve) => {
        resolveFirstBeat = resolve;
      });

      const onBeatPacket = (ev: Event) => {
        handleCharacteristicChange(ev);
        const target = ev.target as BluetoothCharacteristicLike | null;
        if (target?.value && parseHeartRateValue(target.value) !== null) {
          gotFirstBeat = true;
          resolveFirstBeat?.();
        }
      };

      characteristic.addEventListener('characteristicvaluechanged', onBeatPacket);

      const attemptStart = async () => {
        await withTimeout(
          Promise.race([
            characteristic.startNotifications().then(() => undefined),
            firstBeatPromise,
          ]),
          6500,
          'starting live BPM notifications'
        );
      };

      try {
        await attemptStart();
      } catch (firstErr) {
        if (gotFirstBeat) {
          // Beats are already flowing!
        } else {
          if (connectEpochRef.current !== epoch || manualDisconnectRef.current) return;
          setStatusDetail('Retrying BPM stream handshake...');
          // Reset GATT notification state once & retry
          await characteristic.stopNotifications().catch(() => {});
          await sleep(400);
          if (connectEpochRef.current !== epoch || manualDisconnectRef.current) return;
          try {
            await withTimeout(
              Promise.race([
                characteristic.startNotifications().then(() => undefined),
                firstBeatPromise,
              ]),
              7000,
              'starting live BPM notifications'
            );
          } catch {
            if (!gotFirstBeat) {
              characteristic.removeEventListener('characteristicvaluechanged', onBeatPacket);
              throw new Error(
                'Fitbit Air accepted Bluetooth connect, but Chrome timed out enabling BPM notifications. In Google Health -> Fitbit Air -> Share heart rate, tap Disconnect, start sharing fresh, then tap Connect here.'
              );
            }
          }
        }
      }

      if (connectEpochRef.current !== epoch || manualDisconnectRef.current) return;

      // Swap temporary first-beat wrapper cleanly to the steady-state listener
      characteristic.removeEventListener('characteristicvaluechanged', onBeatPacket);
      characteristic.addEventListener('characteristicvaluechanged', handleCharacteristicChange);

      charRef.current = characteristic;
      reconnectAttemptsRef.current = 0;

      setDeviceName(name);
      setLastDeviceName(name);
      saveLastDeviceName(name);
      setStatus('connected');
      setStatusDetail(gotFirstBeat ? null : 'Connected — waiting for first beat...');
      setError(null);
    },
    [handleCharacteristicChange]
  );

  const handleDisconnected = useCallback(() => {
    // Ignore disconnect events while initial connect() flow is actively negotiating / retrying
    if (connectingRef.current) return;

    if (manualDisconnectRef.current) {
      setStatus('disconnected');
      setStatusDetail(null);
      setBpm(null);
      setDeviceName(null);
      return;
    }

    const device = deviceRef.current;
    if (!device || reconnectAttemptsRef.current >= 3) {
      setStatus('disconnected');
      setStatusDetail(null);
      setBpm(null);
      setError('Heart rate sensor disconnected. Tap to reconnect.');
      return;
    }

    reconnectAttemptsRef.current += 1;
    setStatus('reconnecting');
    setStatusDetail(`Reconnecting (${reconnectAttemptsRef.current}/3)...`);
    clearReconnectTimer();
    const epoch = connectEpochRef.current;
    reconnectTimerRef.current = window.setTimeout(() => {
      connectingRef.current = true;
      attachDevice(device, epoch)
        .catch(() => {
          connectingRef.current = false;
          if (!manualDisconnectRef.current && connectEpochRef.current === epoch) {
            handleDisconnected();
          }
        })
        .finally(() => {
          connectingRef.current = false;
        });
    }, 2000);
  }, [attachDevice]);

  const disconnect = useCallback(() => {
    manualDisconnectRef.current = true;
    connectingRef.current = false;
    connectEpochRef.current += 1;
    clearReconnectTimer();

    if (charRef.current) {
      charRef.current.removeEventListener('characteristicvaluechanged', handleCharacteristicChange);
      charRef.current.stopNotifications().catch(() => {});
      charRef.current = null;
    }

    if (deviceRef.current) {
      deviceRef.current.removeEventListener('gattserverdisconnected', handleDisconnected);
      if (deviceRef.current.gatt?.connected) {
        deviceRef.current.gatt.disconnect();
      }
      deviceRef.current = null;
    }

    setStatus('disconnected');
    setStatusDetail(null);
    setBpm(null);
    setDeviceName(null);
    setLastBeatAtMs(null);
    setIsStale(false);
    setError(null);
  }, [handleCharacteristicChange, handleDisconnected]);

  const connect = useCallback(
    async (scanByName = false) => {
      const bt = getNavigatorBluetooth();
      if (!bt) {
        setError('Web Bluetooth is not supported in this browser. Open in Chrome on Android.');
        return;
      }

      manualDisconnectRef.current = false;
      connectingRef.current = true;
      connectEpochRef.current += 1;
      const epoch = connectEpochRef.current;
      clearReconnectTimer();
      setStatus('connecting');
      setStatusDetail('Waiting for Bluetooth device selection...');
      setError(null);

      try {
        const filters = scanByName
          ? [
              { services: [HR_SERVICE_UUID] },
              { namePrefix: 'Fitbit' },
              { namePrefix: 'Charge' },
              { namePrefix: 'Polar' },
              { namePrefix: 'Garmin' },
              { namePrefix: 'Wahoo' },
              { namePrefix: 'Coospo' },
            ]
          : [{ services: [HR_SERVICE_UUID] }];

        const device = await bt.requestDevice({
          filters,
          optionalServices: [HR_SERVICE_UUID],
        });

        if (connectEpochRef.current !== epoch || manualDisconnectRef.current) return;

        if (deviceRef.current && deviceRef.current !== device) {
          deviceRef.current.removeEventListener('gattserverdisconnected', handleDisconnected);
          if (deviceRef.current.gatt?.connected) {
            deviceRef.current.gatt.disconnect();
          }
        }

        device.removeEventListener('gattserverdisconnected', handleDisconnected);
        device.addEventListener('gattserverdisconnected', handleDisconnected);

        await attachDevice(device, epoch);
      } catch (err) {
        if (connectEpochRef.current !== epoch || manualDisconnectRef.current) return;

        if (deviceRef.current?.gatt?.connected) {
          try {
            deviceRef.current.gatt.disconnect();
          } catch {
            // ignore cleanup error
          }
        }

        const msg = err instanceof Error ? err.message : String(err);
        if (msg.toLowerCase().includes('cancelled') || msg.toLowerCase().includes('canceled')) {
          setStatus('disconnected');
          setStatusDetail(null);
          setError(null);
          return;
        }
        if (
          msg.toLowerCase().includes('service') &&
          (msg.toLowerCase().includes('not found') || msg.toLowerCase().includes('no services'))
        ) {
          setError(
            'Picked device is not broadcasting Heart Rate (0x180D). In Google Health -> Fitbit Air -> tap "Share heart rate" and wait for "Waiting to connect", then retry.'
          );
        } else {
          setError(msg || 'Could not connect to Bluetooth heart rate sensor.');
        }
        setStatus('disconnected');
        setStatusDetail(null);
      } finally {
        connectingRef.current = false;
      }
    },
    [attachDevice, handleDisconnected]
  );

  const resetStats = useCallback(() => {
    setMaxBpm(bpm);
    setSumBpm(bpm ?? 0);
    setSampleCount(bpm !== null ? 1 : 0);
  }, [bpm]);

  // Flag stale reading if no beat arrives for 12s while connected
  useEffect(() => {
    if (status !== 'connected' || lastBeatAtMs === null) return;
    const t = window.setInterval(() => {
      setIsStale(Date.now() - lastBeatAtMs > 12000);
    }, 3000);
    return () => window.clearInterval(t);
  }, [status, lastBeatAtMs]);

  // Clean up BLE session cleanly on page unmount
  useEffect(() => {
    return () => {
      clearReconnectTimer();
      if (charRef.current) {
        charRef.current.removeEventListener(
          'characteristicvaluechanged',
          handleCharacteristicChange
        );
      }
      if (deviceRef.current) {
        deviceRef.current.removeEventListener('gattserverdisconnected', handleDisconnected);
      }
    };
  }, [handleCharacteristicChange, handleDisconnected]);

  const avgBpm = sampleCount > 0 ? Math.round(sumBpm / sampleCount) : null;
  const zone = bpm !== null ? getHeartRateZone(bpm) : null;

  return {
    isSupported,
    status,
    statusDetail,
    bpm,
    avgBpm,
    maxBpm,
    sampleCount,
    zone,
    deviceName,
    lastDeviceName,
    error,
    isStale,
    connect,
    disconnect,
    resetStats,
  };
}
