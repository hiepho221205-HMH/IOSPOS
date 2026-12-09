import { useCallback, useEffect, useState } from 'react';
import {
  blePrinterService,
  type BlePrinterStatus,
} from '@/utils/bluetoothPrinter';
import {
  buildDailyCloseThermalBytes,
  buildKitchenTicketThermalBytes,
  buildReceiptThermalBytes,
  buildTestPrintBytes,
} from '@/utils/escpos';
import type { DailySummary } from '@/utils/dailySettlement';
import type { OrderItem, PosOrder, StoreSettings } from '@/types/pos';

export interface DiscoveredPrinter {
  id: string;
  name: string;
}

export function useBluetoothPrint() {
  const [status, setStatus] = useState<BlePrinterStatus>({
    state: 'disconnected',
    deviceId: null,
    deviceName: null,
    queueLength: 0,
    lastError: null,
  });
  const [devices, setDevices] = useState<DiscoveredPrinter[]>([]);

  useEffect(() => {
    return blePrinterService.subscribe(setStatus);
  }, []);

  const scan = useCallback(async () => {
    setDevices([]);
    await blePrinterService.scanPrinters((dev) => {
      setDevices((prev) => (prev.some((d) => d.id === dev.id) ? prev : [...prev, dev]));
    });
  }, []);

  const connect = useCallback(async (deviceId: string, name?: string) => {
    await blePrinterService.connect(deviceId, name);
  }, []);

  const disconnect = useCallback(async () => {
    await blePrinterService.disconnect();
  }, []);

  const printTest = useCallback((paperWidth: '58mm' | '80mm' = '58mm') => {
    const bytes = buildTestPrintBytes(paperWidth);
    blePrinterService.enqueuePrintTask('In thu BLE', bytes);
  }, []);

  const printReceiptThermal = useCallback((order: PosOrder, store: StoreSettings) => {
    const bytes = buildReceiptThermalBytes(order, store);
    blePrinterService.enqueuePrintTask(`Hoa don #${order.id.slice(-6)}`, bytes);
  }, []);

  const printKitchenTicketThermal = useCallback(
    (params: {
      tableName: string;
      orderId: string;
      items: Array<OrderItem & { qtyToPrint?: number }>;
      scope: 'new' | 'all';
      paperWidth: '58mm' | '80mm';
    }) => {
      const bytes = buildKitchenTicketThermalBytes(params);
      blePrinterService.enqueuePrintTask(`Pha che ${params.tableName}`, bytes);
    },
    []
  );

  const printDailyCloseThermal = useCallback((summary: DailySummary, store: StoreSettings) => {
    const bytes = buildDailyCloseThermalBytes(summary, store);
    blePrinterService.enqueuePrintTask(`Chot ca ${summary.date}`, bytes);
  }, []);

  const retry = useCallback(() => {
    blePrinterService.retryLastPrintTask();
  }, []);

  const clearQueue = useCallback(() => {
    blePrinterService.clearPrintQueue();
  }, []);

  return {
    status,
    devices,
    scan,
    connect,
    disconnect,
    printTest,
    printReceiptThermal,
    printKitchenTicketThermal,
    printDailyCloseThermal,
    retry,
    clearQueue,
  };
}
