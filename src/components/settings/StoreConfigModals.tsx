import React, { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { ClayButton } from '@/components/ui/ClayButton';
import { usePos } from '@/store/PosContext';
import { generateVietQRUrl, POPULAR_BANKS } from '@/utils/vietqr';

export type ConfigSectionKey =
  | 'storeInfo'
  | 'receipt'
  | 'kitchen'
  | 'wifi'
  | 'vietqr'
  | null;

interface StoreConfigModalsProps {
  section: ConfigSectionKey;
  onClose: () => void;
}

export function StoreConfigModals({ section, onClose }: StoreConfigModalsProps) {
  const { storeSettings, updateStoreSettings } = usePos();

  const [storeName, setStoreName] = useState(storeSettings.storeName);
  const [storeAddress, setStoreAddress] = useState(storeSettings.storeAddress ?? '');
  const [contactPhone, setContactPhone] = useState(storeSettings.contactPhone ?? '');
  const [paperWidth, setPaperWidth] = useState<'58mm' | '80mm'>(
    storeSettings.receiptPaperWidth
  );
  const [printMode, setPrintMode] = useState<'text_no_accents' | 'graphic_accents'>(
    storeSettings.thermalPrintMode
  );
  const [receiptFooter, setReceiptFooter] = useState(storeSettings.receiptFooter ?? '');
  const [kitchenPrompt, setKitchenPrompt] = useState(
    storeSettings.kitchenTicketPromptOnSave !== false
  );
  const [wifiPassword, setWifiPassword] = useState(storeSettings.wifiPassword ?? '');
  const [wifiOnReceipt, setWifiOnReceipt] = useState(Boolean(storeSettings.wifiOnReceipt));
  const [vietqrEnabled, setVietqrEnabled] = useState(storeSettings.vietqrEnabled !== false);
  const [bankCode, setBankCode] = useState(storeSettings.bankCode ?? 'MB');
  const [bankAccount, setBankAccount] = useState(storeSettings.bankAccount ?? '');
  const [bankAccountName, setBankAccountName] = useState(
    storeSettings.bankAccountName ?? ''
  );

  useEffect(() => {
    if (!section) return;
    setStoreName(storeSettings.storeName);
    setStoreAddress(storeSettings.storeAddress ?? '');
    setContactPhone(storeSettings.contactPhone ?? '');
    setPaperWidth(storeSettings.receiptPaperWidth);
    setPrintMode(storeSettings.thermalPrintMode);
    setReceiptFooter(storeSettings.receiptFooter ?? '');
    setKitchenPrompt(storeSettings.kitchenTicketPromptOnSave !== false);
    setWifiPassword(storeSettings.wifiPassword ?? '');
    setWifiOnReceipt(Boolean(storeSettings.wifiOnReceipt));
    setVietqrEnabled(storeSettings.vietqrEnabled !== false);
    setBankCode(storeSettings.bankCode ?? 'MB');
    setBankAccount(storeSettings.bankAccount ?? '');
    setBankAccountName(storeSettings.bankAccountName ?? '');
  }, [section, storeSettings]);

  if (!section) return null;

  const titles: Record<Exclude<ConfigSectionKey, null>, string> = {
    storeInfo: 'Thông Tin Quán',
    receipt: 'Hóa Đơn & Máy In BLE',
    kitchen: 'Cấu Hình Phiếu Pha Chế',
    wifi: 'WiFi Trên Hóa Đơn',
    vietqr: 'Tài Khoản VietQR',
  };

  const handleSave = async () => {
    if (section === 'storeInfo') {
      await updateStoreSettings({
        storeName: storeName.trim() || 'GÓC - Phê & Trà',
        storeAddress: storeAddress.trim(),
        contactPhone: contactPhone.trim(),
      });
    } else if (section === 'receipt') {
      await updateStoreSettings({
        receiptPaperWidth: paperWidth,
        thermalPrintMode: printMode,
        receiptFooter: receiptFooter.trim(),
      });
    } else if (section === 'kitchen') {
      await updateStoreSettings({
        kitchenTicketPromptOnSave: kitchenPrompt,
      });
    } else if (section === 'wifi') {
      await updateStoreSettings({
        wifiPassword: wifiPassword.trim(),
        wifiOnReceipt,
      });
    } else if (section === 'vietqr') {
      const bankObj = POPULAR_BANKS.find((b) => b.code === bankCode);
      await updateStoreSettings({
        vietqrEnabled,
        bankCode,
        bankName: bankObj?.name ?? bankCode,
        bankAccount: bankAccount.trim(),
        bankAccountName: bankAccountName.trim().toUpperCase(),
      });
    }
    onClose();
  };

  const qrPreviewUrl =
    section === 'vietqr' && bankAccount.trim()
      ? generateVietQRUrl({
          bankCode,
          accountNo: bankAccount.trim(),
          accountName: bankAccountName.trim().toUpperCase(),
          amount: 50000,
          description: 'GOC TEST QR',
        })
      : null;

  return (
    <ModalSheet visible={Boolean(section)} onClose={onClose} title={titles[section]}>
      <ScrollView className="max-h-[460px]" showsVerticalScrollIndicator={false}>
        <View className="gap-3.5 pb-4">
          {section === 'storeInfo' && (
            <>
              <View>
                <Text className="mb-1 text-xs font-semibold text-brand-muted">Tên quán</Text>
                <TextInput
                  value={storeName}
                  onChangeText={setStoreName}
                  className="min-h-[46px] rounded-2xl bg-clay-inset px-4 text-sm text-brand-fg"
                />
              </View>
              <View>
                <Text className="mb-1 text-xs font-semibold text-brand-muted">Địa chỉ</Text>
                <TextInput
                  value={storeAddress}
                  onChangeText={setStoreAddress}
                  placeholder="Số nhà, đường, quận..."
                  placeholderTextColor="#94A3B8"
                  className="min-h-[46px] rounded-2xl bg-clay-inset px-4 text-sm text-brand-fg"
                />
              </View>
              <View>
                <Text className="mb-1 text-xs font-semibold text-brand-muted">Hotline</Text>
                <TextInput
                  value={contactPhone}
                  onChangeText={setContactPhone}
                  keyboardType="phone-pad"
                  placeholder="0901234567"
                  placeholderTextColor="#94A3B8"
                  className="min-h-[46px] rounded-2xl bg-clay-inset px-4 text-sm text-brand-fg"
                />
              </View>
            </>
          )}

          {section === 'receipt' && (
            <>
              <View>
                <Text className="mb-1.5 text-xs font-semibold text-brand-muted">Khổ giấy</Text>
                <View className="flex-row gap-2.5">
                  {(['58mm', '80mm'] as const).map((w) => (
                    <Pressable
                      key={w}
                      onPress={() => setPaperWidth(w)}
                      className={`min-h-[44px] flex-1 items-center justify-center rounded-2xl border ${
                        paperWidth === w
                          ? 'border-brand-primary bg-emerald-50'
                          : 'border-clay-border bg-clay-inset'
                      }`}
                    >
                      <Text
                        className={`text-sm font-bold ${
                          paperWidth === w ? 'text-brand-dark' : 'text-brand-muted'
                        }`}
                      >
                        {w} ({w === '58mm' ? '32 ký tự' : '48 ký tự'})
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View>
                <Text className="mb-1.5 text-xs font-semibold text-brand-muted">Chế độ in</Text>
                <View className="flex-row gap-2.5">
                  {(
                    [
                      { key: 'text_no_accents', label: 'ESC/POS không dấu (Nhanh)' },
                      { key: 'graphic_accents', label: 'Raster GS v 0 (Có dấu)' },
                    ] as const
                  ).map((m) => (
                    <Pressable
                      key={m.key}
                      onPress={() => setPrintMode(m.key)}
                      className={`min-h-[44px] flex-1 items-center justify-center rounded-2xl border px-2 ${
                        printMode === m.key
                          ? 'border-brand-primary bg-emerald-50'
                          : 'border-clay-border bg-clay-inset'
                      }`}
                    >
                      <Text
                        className={`text-center text-xs font-bold ${
                          printMode === m.key ? 'text-brand-dark' : 'text-brand-muted'
                        }`}
                      >
                        {m.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View>
                <Text className="mb-1 text-xs font-semibold text-brand-muted">
                  Lời chào chân hóa đơn
                </Text>
                <TextInput
                  value={receiptFooter}
                  onChangeText={setReceiptFooter}
                  className="min-h-[46px] rounded-2xl bg-clay-inset px-4 text-sm text-brand-fg"
                />
              </View>
            </>
          )}

          {section === 'kitchen' && (
            <View className="flex-row items-center justify-between rounded-2xl bg-clay-inset px-4 py-3.5">
              <View className="flex-1 pr-3">
                <Text className="text-sm font-bold text-brand-fg">
                  Hỏi in phiếu pha chế khi lưu đơn
                </Text>
                <Text className="mt-0.5 text-xs text-brand-muted">
                  Tự động bật hộp thoại chọn in món mới hoặc toàn bộ sau khi bấm Lưu
                </Text>
              </View>
              <Switch
                value={kitchenPrompt}
                onValueChange={setKitchenPrompt}
                trackColor={{ false: '#CBD5E1', true: '#15803D' }}
              />
            </View>
          )}

          {section === 'wifi' && (
            <>
              <View className="flex-row items-center justify-between rounded-2xl bg-clay-inset px-4 py-3">
                <Text className="text-sm font-bold text-brand-fg">In mật khẩu WiFi trên hóa đơn</Text>
                <Switch
                  value={wifiOnReceipt}
                  onValueChange={setWifiOnReceipt}
                  trackColor={{ false: '#CBD5E1', true: '#15803D' }}
                />
              </View>
              <View>
                <Text className="mb-1 text-xs font-semibold text-brand-muted">Mật khẩu WiFi</Text>
                <TextInput
                  value={wifiPassword}
                  onChangeText={setWifiPassword}
                  placeholder="goccoffee123"
                  placeholderTextColor="#94A3B8"
                  className="min-h-[46px] rounded-2xl bg-clay-inset px-4 text-sm text-brand-fg"
                />
              </View>
            </>
          )}

          {section === 'vietqr' && (
            <>
              <View className="flex-row items-center justify-between rounded-2xl bg-clay-inset px-4 py-3">
                <Text className="text-sm font-bold text-brand-fg">Bật thanh toán VietQR</Text>
                <Switch
                  value={vietqrEnabled}
                  onValueChange={setVietqrEnabled}
                  trackColor={{ false: '#CBD5E1', true: '#15803D' }}
                />
              </View>

              <View>
                <Text className="mb-1.5 text-xs font-semibold text-brand-muted">Ngân hàng</Text>
                <View className="flex-row flex-wrap gap-2">
                  {POPULAR_BANKS.map((b) => (
                    <Pressable
                      key={b.code}
                      onPress={() => setBankCode(b.code)}
                      className={`min-h-[36px] justify-center rounded-xl border px-3 py-1.5 ${
                        bankCode === b.code
                          ? 'border-brand-primary bg-emerald-50'
                          : 'border-clay-border bg-clay-inset'
                      }`}
                    >
                      <Text
                        className={`text-xs font-bold ${
                          bankCode === b.code ? 'text-brand-dark' : 'text-brand-fg'
                        }`}
                      >
                        {b.code}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View>
                <Text className="mb-1 text-xs font-semibold text-brand-muted">Số tài khoản</Text>
                <TextInput
                  value={bankAccount}
                  onChangeText={setBankAccount}
                  keyboardType="number-pad"
                  className="min-h-[46px] rounded-2xl bg-clay-inset px-4 text-sm font-bold text-brand-fg"
                />
              </View>

              <View>
                <Text className="mb-1 text-xs font-semibold text-brand-muted">
                  Tên chủ tài khoản (Không dấu)
                </Text>
                <TextInput
                  value={bankAccountName}
                  onChangeText={setBankAccountName}
                  autoCapitalize="characters"
                  className="min-h-[46px] rounded-2xl bg-clay-inset px-4 text-sm font-bold text-brand-fg"
                />
              </View>

              {qrPreviewUrl && (
                <View className="items-center rounded-2xl border border-clay-border bg-white p-3">
                  <Text className="mb-2 text-xs font-semibold text-brand-muted">
                    Xem trước mã VietQR (50.000đ)
                  </Text>
                  <Image
                    source={{ uri: qrPreviewUrl }}
                    style={{ width: 160, height: 160 }}
                    resizeMode="contain"
                  />
                </View>
              )}
            </>
          )}
        </View>
      </ScrollView>

      <View className="mt-3 flex-row gap-3 border-t border-clay-border pt-3">
        <ClayButton label="Hủy" variant="inset" onPress={onClose} className="flex-1" />
        <ClayButton label="Lưu cấu hình" variant="primary" onPress={handleSave} className="flex-1" />
      </View>
    </ModalSheet>
  );
}
