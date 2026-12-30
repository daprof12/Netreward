import { router } from 'expo-router';
import { confirmIdentity } from '@/lib/identity';
import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, ScrollView, ActivityIndicator } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import { ArrowRight, Building, Plus, AlertCircle, Wallet, CheckCircle2 } from 'lucide-react-native';
import BottomSheet from '@/components/ui/BottomSheet';
import { useWallet } from '@/hooks/useWallet';
import { useWithdrawals } from '@/hooks/useWithdrawals';
import { useCurrencyStore } from '@/stores/useCurrencyStore';
import { useWalletStore } from '@/stores/useWalletStore';
import { useThemeColors, shadows } from '@/theme';
import { formatNrtText } from '@/lib/formatNrt';
import NrtAmount from '@/components/ui/NrtAmount';
import PercentPick from '@/components/ui/PercentPick';
import { Button, Input } from '@/components/ui/Kit';

interface WithdrawModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function WithdrawModal({ isOpen, onClose }: WithdrawModalProps) {
  const colors = useThemeColors();
  const styles = createStyles(colors);
  
  const { wallet } = useWallet();
  const { balanceNRT } = useWalletStore();
  const { mustVerify, verifiedName, banks, noBanks, paymentMethods, addPaymentMethod, requestWithdrawal, isRequestingWithdrawal, isAddingMethod } = useWithdrawals(isOpen);
  const { payCurrency, convertNrt } = useCurrencyStore(), pay = payCurrency();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [amount, setAmount] = useState('');
  const [selectedMethodId, setSelectedMethodId] = useState<string | null>(null);
  
  const [bankCode, setBankCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState('');

  const [isSuccess, setIsSuccess] = useState(false);
  const [showBankPicker, setShowBankPicker] = useState(false);
  const [bankSearch, setBankSearch] = useState('');
  const [problem, setProblem] = useState('');
  const go = (to: 1 | 2 | 3 | 4) => { setProblem(''); setStep(to); };

  const availableBalance = balanceNRT;
  const withdrawAmount = Number(amount) || 0;
  const isAmountValid = withdrawAmount > 0 && withdrawAmount <= availableBalance;
  
  const fiatPreview = convertNrt(withdrawAmount, pay.code);
  // Whole cents only: this is exactly what is sent and paid.
  const payout = `${fiatPreview.symbol}${fiatPreview.value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const tooSmall = withdrawAmount > 0 && withdrawAmount <= availableBalance && fiatPreview.value < 0.01;

  const shownBanks = banks?.filter(b => b.name.toLowerCase().includes(bankSearch.trim().toLowerCase()));
  const method = paymentMethods?.find(m => m.id === selectedMethodId);

  const handleNextAmount = () => {
    if (!isAmountValid || tooSmall) return;
    setStep(2);
  };

  const handleAddBank = async () => {
    if (!bankCode || !accountNumber || !accountName) {
      setProblem('Fill in the bank, the number and the name.');
      return;
    }
    setProblem('');
    try {
      const newMethod = await addPaymentMethod({ bank_code: bankCode, account_number: accountNumber, account_name: accountName });
      setSelectedMethodId(newMethod.id);
      setStep(4);
    } catch (error: any) {
      setProblem(error.message || 'The bank account could not be added.');
    }
  };

  const handleConfirmWithdrawal = async () => {
    if (!selectedMethodId || !(await confirmIdentity('Confirm withdrawal'))) return;
    setProblem('');
    try {
      await requestWithdrawal({
        amountNrt: withdrawAmount,
        paymentMethodId: selectedMethodId,
        fiatAmount: fiatPreview.value,
        currency: pay.code
      });
      setIsSuccess(true);
      setTimeout(() => {
        onClose();
        setTimeout(() => { setStep(1); setAmount(''); setIsSuccess(false); setSelectedMethodId(null); }, 500);
      }, 3000);
    } catch (error: any) {
      setProblem(error.message || 'The withdrawal could not be requested.');
    }
  };

  return (
    <>
      <BottomSheet visible={isOpen && !showBankPicker} onClose={onClose} title="Withdraw Fiat">
        <View style={styles.content}>
          {mustVerify && !isSuccess && (
            <View style={styles.stepContainer}>
              <Text style={styles.stepTitle}>Verify your identity first</Text>
              <Text style={styles.noBanks}>Money only goes to a bank account in your own name. This protects your NRT if someone gets into your account. It stays in your wallet until then.</Text>
              <Button onPress={() => { onClose(); router.push('/settings/kyc' as any); }} style={{ width: '100%', marginTop: 8 }}>Verify my identity</Button>
            </View>
          )}
          {!mustVerify && step === 1 && (
            <View style={styles.stepContainer}>
              <View style={styles.balanceHeader}>
                <Text style={styles.balanceLabel}>Available Balance</Text>
                <NrtAmount value={availableBalance} style={styles.balanceValue} />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>WITHDRAW AMOUNT (NRT)</Text>
                <View style={styles.inputWrapper}>
                  <TextInput
                    style={styles.input}
                    value={amount}
                    onChangeText={setAmount}
                    placeholder="0.00"
                    placeholderTextColor={colors.textTertiary}
                    keyboardType="numeric"
                  />
                </View>
                <View style={{ marginTop: 12, marginBottom: -12 }}><PercentPick base={availableBalance} value={amount} onPick={setAmount} caption="Part of your balance" /></View>
                {withdrawAmount > availableBalance && (
                  <View style={styles.errorRow}>
                    <AlertCircle size={12} color={colors.error} />
                    <Text style={styles.errorText}>Insufficient balance</Text>
                  </View>
                )}
                {tooSmall && <Text style={styles.errorText}>This is worth less than {fiatPreview.symbol}0.01. Enter a larger amount.</Text>}
              </View>

              <View style={styles.previewBox}>
                <View style={styles.previewRow}>
                  <Text style={styles.previewLabel}>You will receive approx:</Text>
                  <Text style={styles.previewValue}>{payout}</Text>
                </View>
                <Text style={styles.previewSubtext}>Based on current NRT rate</Text>
              </View>

              <Pressable
                style={[styles.primaryBtn, (!isAmountValid || tooSmall) && styles.disabledBtn]}
                onPress={handleNextAmount}
                disabled={!isAmountValid || tooSmall}
              >
                <Text style={styles.primaryBtnText}>Continue</Text>
                <ArrowRight size={20} color="#fff" />
              </Pressable>
            </View>
          )}

          {step === 2 && (
            <View style={styles.stepContainer}>
              <Text style={styles.stepTitle}>Select Destination Account</Text>

              <ScrollView style={styles.methodsList}>
                {paymentMethods?.map(method => (
                  <Pressable
                    key={method.id}
                    style={styles.methodCard}
                    onPress={() => { setSelectedMethodId(method.id); go(4); }}
                  >
                    <View style={styles.methodIconWrapper}>
                      <Building size={20} color="#a855f7" />
                    </View>
                    <View style={styles.methodDetails}>
                      <Text style={styles.methodName}>{method.bank_name || 'Bank'}</Text>
                      <Text style={styles.methodNumber}>•••• {method.account_number.slice(-4)}</Text>
                    </View>
                    <ArrowRight size={16} color={colors.textSecondary} />
                  </Pressable>
                ))}
              </ScrollView>

              {noBanks ? <Text style={styles.noBanks}>{noBanks}</Text> : <Pressable style={styles.addBtn} onPress={() => go(3)}>
                <Plus size={18} color={colors.accentText} />
                <Text style={styles.addBtnText}>Add New Bank Account</Text>
              </Pressable>}

              <Pressable style={styles.backBtn} onPress={() => go(1)}>
                <Text style={styles.backBtnText}>Back</Text>
              </Pressable>
            </View>
          )}

          {step === 3 && (
            <View style={styles.stepContainer}>
              <Text style={styles.stepTitle}>Add Bank Account</Text>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>SELECT BANK</Text>
                <Button kind="secondary" disabled={!banks} onPress={() => { setBankSearch(''); setShowBankPicker(true); }} style={{ width: '100%' }}>{banks?.find(b => b.code === bankCode)?.name || (banks ? '-- Choose your bank --' : 'Loading the banks')}</Button>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>ACCOUNT NUMBER</Text>
                <Input
                  style={{ width: '100%' }}
                  value={accountNumber}
                  onChangeText={setAccountNumber}
                  placeholder="e.g. 0123456789"
                  keyboardType="numeric"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>ACCOUNT NAME</Text>
                <Input
                  style={{ width: '100%' }}
                  value={accountName}
                  onChangeText={setAccountName}
                  placeholder="Exact name on account"
                />
                <Text style={styles.helpText}>{verifiedName ? `The account must be in your verified name: ${verifiedName}.` : 'The account must be in your own name, as on your ID.'}</Text>
              </View>

              {!!problem && <Text style={styles.errorText} accessibilityRole="alert">{problem}</Text>}
              <Pressable
                style={[styles.primaryBtn, (isAddingMethod || !bankCode || !accountNumber || !accountName) && styles.disabledBtn]}
                onPress={handleAddBank}
                disabled={isAddingMethod || !bankCode || !accountNumber || !accountName}
              >
                {isAddingMethod ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Save Bank & Continue</Text>}
              </Pressable>
              
              <Pressable style={styles.backBtn} onPress={() => go(2)}>
                <Text style={styles.backBtnText}>Back</Text>
              </Pressable>
            </View>
          )}

          {step === 4 && !isSuccess && (
            <View style={styles.stepContainer}>
              <Text style={styles.stepTitle}>Review Withdrawal</Text>

              <View style={styles.reviewBox}>
                <View style={styles.reviewRow}>
                  <Text style={styles.reviewLabel}>Amount</Text>
                  <Text style={styles.reviewValue}>{withdrawAmount} NRT</Text>
                </View>
                <View style={styles.reviewRow}>
                  <Text style={styles.reviewLabel}>Fiat Equivalent</Text>
                  <Text style={[styles.reviewValue, { color: colors.success }]}>{payout}</Text>
                </View>
                <View style={[styles.reviewRow, { borderBottomWidth: 0, paddingBottom: 0 }]}>
                  <Text style={styles.reviewLabel}>Destination</Text>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.reviewValue}>{method?.bank_name || 'Bank'}</Text>
                    <Text style={styles.reviewSubValue}>•••• {method?.account_number.slice(-4)}</Text>
                    <Text style={styles.reviewSubValue}>{method?.account_name}</Text>
                  </View>
                </View>
              </View>

              {method && !method.name_checked && <Text style={styles.unchecked}>We could not check this name with the bank. Make sure the name and number are right: money sent to a wrong account may not come back.</Text>}

              <View style={styles.alertBox}>
                <AlertCircle size={16} color={colors.warning} />
                <Text style={styles.alertText}>Withdrawals may take up to 24 hours to process and reflect in your bank account.</Text>
              </View>

              {!!problem && <Text style={styles.errorText} accessibilityRole="alert">{problem}</Text>}
              <Pressable
                style={[styles.primaryBtn, isRequestingWithdrawal && styles.disabledBtn]}
                onPress={handleConfirmWithdrawal}
                disabled={isRequestingWithdrawal}
              >
                {isRequestingWithdrawal ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Confirm Withdrawal</Text>}
              </Pressable>

              <Pressable style={styles.backBtn} onPress={() => go(2)}>
                <Text style={styles.backBtnText}>Back</Text>
              </Pressable>
            </View>
          )}

          {isSuccess && (
            <View style={styles.successContainer}>
              <View style={styles.successIconWrapper}>
                <CheckCircle2 size={40} color={colors.success} />
              </View>
              <Text style={styles.successTitle}>Withdrawal Requested</Text>
              <Text style={styles.successSubtitle}>Your withdrawal of {withdrawAmount} NRT has been requested and is pending approval.</Text>
            </View>
          )}

        </View>
      </BottomSheet>

      <BottomSheet visible={showBankPicker} onClose={() => setShowBankPicker(false)} title="Select Bank">
        <Input
          style={[{ width: '100%' }, { marginTop: 12 }]}
          value={bankSearch}
          onChangeText={setBankSearch}
          placeholder="Search for your bank"
          accessibilityLabel="Search for your bank"
          autoCorrect={false}
        />
        <ScrollView style={{ paddingVertical: 12 }} keyboardShouldPersistTaps="handled">
          {shownBanks?.length === 0 && <Text style={[styles.noBanks, { padding: 20 }]}>No bank with this name.</Text>}
          {shownBanks?.map(bank => (
            <Pressable
              key={bank.code}
              style={styles.pickerOption}
              onPress={() => {
                setBankCode(bank.code);
                setShowBankPicker(false);
              }}
            >
              <Text style={[styles.pickerOptionText, bankCode === bank.code && styles.pickerOptionTextActive]}>{bank.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </BottomSheet>
    </>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  content: { paddingVertical: 20 },
  stepContainer: { gap: 16 },
  balanceHeader: { alignItems: 'center', marginBottom: 16 },
  balanceLabel: { fontSize: 14, color: colors.textSecondary, marginBottom: 4 },
  balanceValue: { fontSize: 32, fontWeight: '900', color: colors.textPrimary },
  
  inputGroup: { marginBottom: 16 },
  label: { fontSize: 12, fontWeight: 'bold', color: colors.textSecondary, marginBottom: 8, letterSpacing: 1 },
  inputWrapper: { position: 'relative' },
  input: { width: '100%', backgroundColor: colors.bgSecondary, borderWidth: 1, borderColor: colors.glassBorder, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 16, fontSize: 24, fontWeight: 'bold', color: colors.textPrimary },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8 },
  errorText: { color: colors.error, fontSize: 12 },

  inputField: { width: '100%', backgroundColor: colors.bgSecondary, borderWidth: 1, borderColor: colors.glassBorder, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: colors.textPrimary },
  selectBtn: { width: '100%', backgroundColor: colors.bgSecondary, borderWidth: 1, borderColor: colors.glassBorder, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 14, justifyContent: 'center' },
  selectBtnText: { fontSize: 16, color: colors.textPrimary },
  noBanks: { fontSize: 14, lineHeight: 20, color: colors.textSecondary },
  unchecked: { fontSize: 12, lineHeight: 17, color: colors.textSecondary },
  helpText: { fontSize: 12, color: colors.textSecondary, marginTop: 4 },

  previewBox: { backgroundColor: colors.glass, ...shadows.glass, padding: 16, borderRadius: 20, borderWidth: 1, borderColor: colors.glassBorder },
  previewRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  previewLabel: { fontSize: 14, color: colors.textSecondary },
  previewValue: { fontSize: 18, fontWeight: 'bold', color: colors.success },
  previewSubtext: { fontSize: 12, color: colors.textSecondary, textAlign: 'right' },

  primaryBtn: { width: '100%', backgroundColor: colors.accentFill, borderRadius: 20, paddingVertical: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 8 },
  primaryBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  disabledBtn: { opacity: 0.5 },

  stepTitle: { fontSize: 16, fontWeight: 'bold', color: colors.textPrimary, marginBottom: 16 },
  methodsList: { maxHeight: 200 },
  methodCard: { flexDirection: 'row', alignItems: 'center', padding: 16, backgroundColor: colors.glass, ...shadows.glass, borderRadius: 20, borderWidth: 1, borderColor: colors.glassBorder, marginBottom: 12 },
  methodIconWrapper: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(168, 85, 247, 0.1)', alignItems: 'center', justifyContent: 'center', marginRight: 16 },
  methodDetails: { flex: 1 },
  methodName: { fontSize: 14, fontWeight: 'bold', color: colors.textPrimary },
  methodNumber: { fontSize: 12, color: colors.textSecondary },

  addBtn: { width: '100%', paddingVertical: 16, borderRadius: 20, borderWidth: 1, borderColor: colors.glassBorder, borderStyle: 'dashed', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  addBtnText: { color: colors.accentText, fontSize: 14, fontWeight: 'bold' },
  backBtn: { width: '100%', paddingVertical: 16, alignItems: 'center' },
  backBtnText: { color: colors.textSecondary, fontSize: 14, fontWeight: 'bold' },

  reviewBox: { backgroundColor: colors.glass, ...shadows.glass, padding: 20, borderRadius: 20, borderWidth: 1, borderColor: colors.glassBorder, gap: 16 },
  reviewRow: { flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: colors.glassBorder, paddingBottom: 16 },
  reviewLabel: { fontSize: 14, color: colors.textSecondary },
  reviewValue: { fontSize: 14, fontWeight: 'bold', color: colors.textPrimary },
  reviewSubValue: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },

  alertBox: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: 'rgba(245, 158, 11, 0.1)', borderWidth: 1, borderColor: 'rgba(245, 158, 11, 0.2)', padding: 12, borderRadius: 20, gap: 8 },
  alertText: { flex: 1, fontSize: 12, color: colors.warning, lineHeight: 16 },

  successContainer: { alignItems: 'center', paddingVertical: 40 },
  successIconWrapper: { width: 80, height: 80, borderRadius: 40, backgroundColor: 'rgba(16, 185, 129, 0.2)', alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
  successTitle: { fontSize: 24, fontWeight: '900', color: colors.textPrimary, marginBottom: 8 },
  successSubtitle: { fontSize: 14, color: colors.textSecondary, textAlign: 'center', paddingHorizontal: 20, lineHeight: 20 },

  pickerOption: { paddingVertical: 16, paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: colors.glassBorder },
  pickerOptionText: { fontSize: 16, color: colors.textPrimary },
  pickerOptionTextActive: { color: colors.accentText, fontWeight: 'bold' },
});
