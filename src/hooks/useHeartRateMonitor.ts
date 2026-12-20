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
  bpm: number | null;
  avgBpm: number | null;
  maxBpm: number | null;
  sampleCount: number;
  zone: HeartRateZone | null;
  deviceName: string | null;
  lastDeviceName: string | null;
  error: string | null;
  isStale: boolean;
  connect: () => Promise<void>;
  disconnect: () => void;
  resetStats: () => void;
}

// Minimal Web Bluetooth type shims so strict TypeScript compiles cleanly without extra @types packages
interface BluetoothCharacteristicLike extends EventTarget {
  value?: DataView;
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
const HR_SERVICE_UUID = 0x180d;
const HR_MEASUREMENT_UUID = 0x2a37;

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
    setError(null);
  }, []);

  const clearReconnectTimer = () => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  };

  const attachDevice = useCallback(
    async (device: BluetoothDeviceLike) => {
      if (!device.gatt) {
        throw new Error('This Bluetooth device does not expose a GATT heart rate service.');
      }

      const server = await device.gatt.connect();
      const service = await server.getPrimaryService(HR_SERVICE_UUID);
      const characteristic = await service.getCharacteristic(HR_MEASUREMENT_UUID);

      if (charRef.current) {
        charRef.current.removeEventListener(
          'characteristicvaluechanged',
          handleCharacteristicChange
        );
      }

      characteristic.addEventListener('characteristicvaluechanged', handleCharacteristicChange);
      await characteristic.startNotifications();

      charRef.current = characteristic;
      deviceRef.current = device;
      reconnectAttemptsRef.current = 0;

      const resolvedName = device.name?.trim() || 'Heart Rate Monitor';
      setDeviceName(resolvedName);
      setLastDeviceName(resolvedName);
      saveLastDeviceName(resolvedName);
      setStatus('connected');
      setError(null);
    },
    [handleCharacteristicChange]
  );

  const handleDisconnected = useCallback(() => {
    if (manualDisconnectRef.current) {
      setStatus('disconnected');
      setBpm(null);
      setDeviceName(null);
      return;
    }

    const device = deviceRef.current;
    if (!device || reconnectAttemptsRef.current >= 3) {
      setStatus('disconnected');
      setBpm(null);
      setError('Heart rate sensor disconnected. Tap to reconnect.');
      return;
    }

    reconnectAttemptsRef.current += 1;
    setStatus('reconnecting');
    clearReconnectTimer();
    reconnectTimerRef.current = window.setTimeout(() => {
      attachDevice(device).catch(() => {
        if (!manualDisconnectRef.current) {
          handleDisconnected();
        }
      });
    }, 2000);
  }, [attachDevice]);

  const disconnect = useCallback(() => {
    manualDisconnectRef.current = true;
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
    setBpm(null);
    setDeviceName(null);
    setLastBeatAtMs(null);
    setIsStale(false);
    setError(null);
  }, [handleCharacteristicChange, handleDisconnected]);

  const connect = useCallback(async () => {
    const bt = getNavigatorBluetooth();
    if (!bt) {
      setError('Web Bluetooth is not supported in this browser. Open in Chrome on Android.');
      return;
    }

    manualDisconnectRef.current = false;
    clearReconnectTimer();
    setStatus('connecting');
    setError(null);

    try {
      const device = await bt.requestDevice({
        filters: [
          { services: [HR_SERVICE_UUID] },
          { namePrefix: 'Fitbit' },
          { namePrefix: 'Charge' },
          { namePrefix: 'Polar' },
          { namePrefix: 'Garmin' },
          { namePrefix: 'Wahoo' },
          { namePrefix: 'Coospo' },
        ],
        optionalServices: [HR_SERVICE_UUID],
      });

      if (deviceRef.current && deviceRef.current !== device) {
        deviceRef.current.removeEventListener('gattserverdisconnected', handleDisconnected);
        if (deviceRef.current.gatt?.connected) {
          deviceRef.current.gatt.disconnect();
        }
      }

      device.removeEventListener('gattserverdisconnected', handleDisconnected);
      device.addEventListener('gattserverdisconnected', handleDisconnected);

      await attachDevice(device);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      // Ignore silent user cancel of the browser Bluetooth chooser
      if (msg.toLowerCase().includes('cancelled') || msg.toLowerCase().includes('canceled')) {
        setStatus('disconnected');
        setError(null);
        return;
      }
      if (msg.toLowerCase().includes('service') && msg.toLowerCase().includes('not found')) {
        setError(
          'Heart rate broadcast not detected yet. In Google Health -> Fitbit Air -> turn on "Share heart rate", then retry.'
        );
      } else {
        setError(msg || 'Could not connect to Bluetooth heart rate sensor.');
      }
      setStatus('disconnected');
    }
  }, [attachDevice, handleDisconnected]);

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
