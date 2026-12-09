import { BleManager, type Characteristic, type Device } from 'react-native-ble-plx';

export const PRINTER_SERVICE_UUIDS = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  'e7810a0a-4426-4888-8868-34fb4cd201e1',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  '0000af30-0000-1000-8000-00805f9b34fb',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000fff0-0000-1000-8000-00805f9b34fb',
  '0000fee7-0000-1000-8000-00805f9b34fb',
] as const;

const CHUNK_SIZE = 100;
const DEFAULT_AUTO_RELEASE_DELAY_MS = 5000;

export interface BlePrinterStatus {
  state: 'disconnected' | 'scanning' | 'connecting' | 'connected' | 'printing' | 'error';
  deviceId: string | null;
  deviceName: string | null;
  queueLength: number;
  lastError: string | null;
}

type StatusListener = (status: BlePrinterStatus) => void;

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triple = (b0 << 16) | (b1 << 8) | b2;
    out += BASE64_CHARS[(triple >> 18) & 0x3f];
    out += BASE64_CHARS[(triple >> 12) & 0x3f];
    out += i + 1 < bytes.length ? BASE64_CHARS[(triple >> 6) & 0x3f] : '=';
    out += i + 2 < bytes.length ? BASE64_CHARS[triple & 0x3f] : '=';
  }
  return out;
}

const delay = (ms: number) => new Promise((res) => setTimeout(res, ms));

class BleThermalPrinterService {
  private manager: BleManager | null = null;
  private connectedDevice: Device | null = null;
  private cachedServiceUuid: string | null = null;
  private cachedCharUuid: string | null = null;
  private cachedWriteWithoutResponse = true;
  private printQueue: Array<{ label: string; bytes: Uint8Array }> = [];
  private isProcessingQueue = false;
  private lastFailedJob: { label: string; bytes: Uint8Array } | null = null;
  private autoReleaseTimer: ReturnType<typeof setTimeout> | null = null;
  private autoReleaseEnabled = true;
  private listeners = new Set<StatusListener>();

  private status: BlePrinterStatus = {
    state: 'disconnected',
    deviceId: null,
    deviceName: null,
    queueLength: 0,
    lastError: null,
  };

  private getManager(): BleManager {
    if (!this.manager) {
      this.manager = new BleManager();
    }
    return this.manager;
  }

  private emit(patch: Partial<BlePrinterStatus>) {
    this.status = {
      ...this.status,
      ...patch,
      queueLength: this.printQueue.length,
    };
    this.listeners.forEach((fn) => fn(this.status));
  }

  subscribe(listener: StatusListener): () => void {
    this.listeners.add(listener);
    listener(this.status);
    return () => {
      this.listeners.delete(listener);
    };
  }

  setAutoRelease(enabled: boolean) {
    this.autoReleaseEnabled = enabled;
  }

  async scanPrinters(
    onDeviceFound: (device: { id: string; name: string }) => void,
    durationMs: number = 6000
  ): Promise<void> {
    const manager = this.getManager();
    const seen = new Set<string>();
    this.emit({ state: 'scanning', lastError: null });

    manager.startDeviceScan(null, { allowDuplicates: false }, (error, device) => {
      if (error) {
        this.emit({ state: 'error', lastError: error.message });
        return;
      }
      if (!device || seen.has(device.id)) return;
      const name = device.name || device.localName;
      if (!name) return;
      seen.add(device.id);
      onDeviceFound({ id: device.id, name });
    });

    await delay(durationMs);
    manager.stopDeviceScan();
    if (this.status.state === 'scanning') {
      this.emit({
        state: this.connectedDevice ? 'connected' : 'disconnected',
      });
    }
  }

  async connect(deviceId: string, deviceName?: string): Promise<void> {
    if (this.autoReleaseTimer) {
      clearTimeout(this.autoReleaseTimer);
      this.autoReleaseTimer = null;
    }
    const manager = this.getManager();
    this.emit({
      state: 'connecting',
      deviceId,
      deviceName: deviceName ?? this.status.deviceName,
      lastError: null,
    });

    const device = await manager.connectToDevice(deviceId, { timeout: 8000 });
    await device.discoverAllServicesAndCharacteristics();
    this.connectedDevice = device;
    await this.discoverWritableCharacteristic(device);

    this.emit({
      state: 'connected',
      deviceId: device.id,
      deviceName: device.name || deviceName || 'BLE Printer',
      lastError: null,
    });
  }

  async disconnect(): Promise<void> {
    if (this.autoReleaseTimer) {
      clearTimeout(this.autoReleaseTimer);
      this.autoReleaseTimer = null;
    }
    if (this.connectedDevice) {
      await this.connectedDevice.cancelConnection().catch(() => {});
      this.connectedDevice = null;
    }
    this.emit({ state: 'disconnected', lastError: null });
  }

  private async discoverWritableCharacteristic(device: Device): Promise<Characteristic> {
    if (this.cachedServiceUuid && this.cachedCharUuid) {
      const chars = await device.characteristicsForService(this.cachedServiceUuid);
      const hit = chars.find((c) => c.uuid.toLowerCase() === this.cachedCharUuid);
      if (hit) return hit;
    }

    const services = await device.services();
    const prioritized = [...services].sort((a, b) => {
      const aKnown = PRINTER_SERVICE_UUIDS.includes(
        a.uuid.toLowerCase() as (typeof PRINTER_SERVICE_UUIDS)[number]
      );
      const bKnown = PRINTER_SERVICE_UUIDS.includes(
        b.uuid.toLowerCase() as (typeof PRINTER_SERVICE_UUIDS)[number]
      );
      return Number(bKnown) - Number(aKnown);
    });

    for (const svc of prioritized) {
      const chars = await svc.characteristics();
      const writable =
        chars.find((c) => c.isWritableWithoutResponse) ||
        chars.find((c) => c.isWritableWithResponse);
      if (writable) {
        this.cachedServiceUuid = svc.uuid;
        this.cachedCharUuid = writable.uuid.toLowerCase();
        this.cachedWriteWithoutResponse = writable.isWritableWithoutResponse;
        return writable;
      }
    }
    throw new Error('Không tìm thấy GATT Characteristic hỗ trợ ghi trên máy in.');
  }

  private async ensureConnected(): Promise<Device> {
    if (this.connectedDevice) {
      const isConn = await this.connectedDevice.isConnected().catch(() => false);
      if (isConn) return this.connectedDevice;
    }
    if (!this.status.deviceId) {
      throw new Error('Chưa kết nối máy in nhiệt BLE.');
    }

    let lastErr: unknown = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await this.connect(this.status.deviceId, this.status.deviceName ?? undefined);
        if (this.connectedDevice) return this.connectedDevice;
      } catch (err) {
        lastErr = err;
        await delay(800);
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error('Không thể kết nối lại máy in.');
  }

  private async sendRawBytes(bytes: Uint8Array): Promise<void> {
    const device = await this.ensureConnected();
    const char = await this.discoverWritableCharacteristic(device);
    const delayPerChunk = bytes.length > 3000 ? 10 : 6;

    for (let offset = 0, chunkIdx = 0; offset < bytes.length; offset += CHUNK_SIZE, chunkIdx++) {
      const slice = bytes.subarray(offset, Math.min(offset + CHUNK_SIZE, bytes.length));
      const base64 = uint8ArrayToBase64(slice);
      if (this.cachedWriteWithoutResponse) {
        await char.writeWithoutResponse(base64);
      } else {
        await char.writeWithResponse(base64);
      }
      await delay(delayPerChunk);
      if (chunkIdx > 0 && chunkIdx % 30 === 0) {
        await delay(20);
      }
    }
  }

  enqueuePrintTask(label: string, bytes: Uint8Array): void {
    if (this.autoReleaseTimer) {
      clearTimeout(this.autoReleaseTimer);
      this.autoReleaseTimer = null;
    }
    this.printQueue.push({ label, bytes });
    this.emit({});
    if (!this.isProcessingQueue) {
      this.processQueue();
    }
  }

  private async processQueue(): Promise<void> {
    this.isProcessingQueue = true;
    while (this.printQueue.length > 0) {
      const job = this.printQueue.shift()!;
      this.emit({ state: 'printing', lastError: null });
      try {
        await this.sendRawBytes(job.bytes);
        this.lastFailedJob = null;
        await delay(120);
      } catch (err) {
        this.lastFailedJob = job;
        this.emit({
          state: 'error',
          lastError: err instanceof Error ? err.message : 'Lỗi in BLE',
        });
      }
    }
    this.isProcessingQueue = false;
    if (this.status.state === 'printing') {
      this.emit({ state: 'connected' });
    }
    if (this.autoReleaseEnabled) {
      this.scheduleAutoRelease();
    }
  }

  private scheduleAutoRelease(): void {
    if (this.autoReleaseTimer) clearTimeout(this.autoReleaseTimer);
    this.autoReleaseTimer = setTimeout(() => {
      if (!this.isProcessingQueue && this.printQueue.length === 0) {
        this.disconnect().catch(() => {});
      }
    }, DEFAULT_AUTO_RELEASE_DELAY_MS);
  }

  retryLastPrintTask(): void {
    if (this.lastFailedJob) {
      this.enqueuePrintTask(this.lastFailedJob.label, this.lastFailedJob.bytes);
    }
  }

  clearPrintQueue(): void {
    this.printQueue = [];
    this.emit({});
  }
}

export const blePrinterService = new BleThermalPrinterService();
