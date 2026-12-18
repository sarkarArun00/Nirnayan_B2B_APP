import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  Image,
  Modal,
  Dimensions,
} from 'react-native';
import { Picker } from '@react-native-picker/picker';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import Ionicons from 'react-native-vector-icons/Ionicons';
import LinearGradient from 'react-native-linear-gradient';
import ConfettiCannon from 'react-native-confetti-cannon';
import RazorpayCheckout from 'react-native-razorpay';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GlobalStyles } from '../../GlobalStyles';
import ClientServices from '../../services/client_service';

// PUBLIC key id only. The key SECRET must never be in the app.
const RAZORPAY_KEY_ID = 'rzp_test_JOVdiPnCOhnUlR';

const SCREEN_WIDTH = Dimensions.get('window').width;

// Set to true once your server endpoint exists. When true, a payment that
// cannot be verified on the server is NOT recorded in LIMS.
const REQUIRE_SERVER_VERIFY = false;

const formatAmount = v =>
  Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

const STATUS = { IDLE: 'idle', SUCCESS: 'success' };

// ASSUMPTION: adjust icon file names to the ones used in Accounts
const PAY_TABS = [
  { key: 'cash', label: 'Cash', icon: require('../../../assets/cash.png') },
  { key: 'upi', label: 'UPI', icon: require('../../../assets/upi.png') },
  {
    key: 'card',
    label: 'Debit/Credit Card',
    icon: require('../../../assets/card.png'),
  },
  {
    key: 'cheque',
    label: 'Cheque',
    icon: require('../../../assets/cheque.png'),
  },
];

// ASSUMPTION: replace with your real BANKS list from Accounts
const BANKS = [
  { label: 'State Bank of India', value: 'SBI' },
  { label: 'HDFC Bank', value: 'HDFC' },
  { label: 'ICICI Bank', value: 'ICICI' },
  { label: 'Axis Bank', value: 'AXIS' },
];

export default function RazorpayPayment({ navigation, route }) {
  const partner = route?.params?.partner;
  const selectedPartner = partner;
  const initialDue = Number(partner?.payable) || 0;

  // modal opens as soon as the screen opens
  const [paymentTypeMdl, setPaymentTypeMdl] = useState(true);

  const [activePaymentTab, setActivePaymentTab] = useState('cash');
  const [partnerDue, setPartnerDue] = useState(null);
  const [dueLoading, setDueLoading] = useState(false);
  const [dueError, setDueError] = useState('');

  const [payForm, setPayForm] = useState({
    discount: '',
    collection: '',
    amount: initialDue ? String(initialDue) : '',
    chequeNo: '',
  });
  const [bankName, setBankName] = useState('');
  const [chequeDate, setChequeDate] = useState(null);
  const [chequePickerOpen, setChequePickerOpen] = useState(false);

  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState('');
  const [status, setStatus] = useState(STATUS.IDLE);
  const [paymentId, setPaymentId] = useState('');
  const [paidAmount, setPaidAmount] = useState(0);

  const partnerPayable = Number(partnerDue?.balanceAmount ?? initialDue) || 0;
  const payAmount = Number(payForm.amount) || 0;
  const amountOk = payAmount >= 1 && payAmount <= partnerPayable;

  const chequeOk =
    activePaymentTab !== 'cheque' ||
    (!!payForm.chequeNo && !!chequeDate && !!bankName);
  const canPay = !paying && !dueLoading && amountOk && chequeOk;

  // ---------- field helpers ----------
  const setPayField = (k, v) => setPayForm(p => ({ ...p, [k]: v }));
  const setPayAmountField = (k, t) => {
    const cleaned = t.replace(/[^0-9.]/g, '');
    if (/^\d*\.?\d{0,2}$/.test(cleaned)) setPayField(k, cleaned);
  };

  // ---------- load due when screen opens ----------
  const fetchPartnerDue = useCallback(async partnerId => {
    try {
      setDueLoading(true);
      setDueError('');
      // ASSUMPTION: use the same service method as in Accounts
      const res = await ClientServices.getPartnerDue({
        partner_id: Number(partnerId),
      });
      const data = res?.data ?? res;
      setPartnerDue(data);
      const bal = Number(data?.balanceAmount);
      if (bal) setPayField('amount', String(bal));
    } catch (e) {
      setDueError('Could not load due amount. Tap to retry.');
    } finally {
      setDueLoading(false);
    }
  }, []);

  useEffect(() => {
    if (partner?.partnerId) fetchPartnerDue(partner.partnerId);
  }, [partner?.partnerId, fetchPartnerDue]);

  const closePayModal = () => {
    if (paying) return;
    setPaymentTypeMdl(false);
    navigation.goBack();
  };

  // ---------- server-side check of the Razorpay payment ----------
  // ASSUMPTION: ClientServices.getRazorpayPayment(paymentId) calls your
  // server endpoint (the one that uses the key SECRET) and returns
  // { success, status, amount, method, utr }.
  const verifyRazorpayPayment = async razorpayPaymentId => {
    try {
      const v = await ClientServices.getRazorpayPayment(razorpayPaymentId);
      if (!v?.success) throw new Error('verify failed');
      if (v.status !== 'captured') {
        throw new Error(
          `Payment ${razorpayPaymentId} is not captured (status: ${v.status}).`,
        );
      }
      if (Math.abs(Number(v.amount) - payAmount) > 0.01) {
        throw new Error(
          `Payment ${razorpayPaymentId} amount does not match. Contact support.`,
        );
      }
      return v.utr || razorpayPaymentId;
    } catch (e) {
      if (REQUIRE_SERVER_VERIFY) throw e;
      // fallback: use the payment id as the reference
      return razorpayPaymentId;
    }
  };

  // ---------- pay ----------
  const handlePartnerPay = async () => {
    if (!canPay) return;
    try {
      setPaying(true);
      setPayError('');

      let trn = '';
      let utr = '';
      let remarks = '';

      if (activePaymentTab === 'upi' || activePaymentTab === 'card') {
        const result = await RazorpayCheckout.open({
          key: RAZORPAY_KEY_ID,
          amount: Math.round(payAmount * 100), // paise
          currency: 'INR',
          name: 'Nirnayan Healthcare',
          description: `Partner payment - ${partner?.partnerName ?? ''}`,
          prefill: { name: partner?.partnerName },
          theme: { color: '#00A651' },
        });
        trn = result.razorpay_payment_id;
        utr = await verifyRazorpayPayment(trn);
        remarks = `Razorpay ${trn}`;
      } else if (activePaymentTab === 'cheque') {
        trn = payForm.chequeNo;
        remarks = `Cheque ${payForm.chequeNo} - ${bankName}`;
      }

      const createdBy = await AsyncStorage.getItem('user_id');

      // ASSUMPTION: confirm exact field names with your LIMS API
      const lims = await ClientServices.receivePartnerPayment({
        partner_id: Number(partner?.partnerId),
        mode: activePaymentTab.toUpperCase(), // CASH | UPI | CARD | CHEQUE
        amount: payAmount,
        trn,
        utr, // LIMS requires this for UPI
        remarks,
        discount: Number(payForm.discount) || 0,
        collection_charges: Number(payForm.collection) || 0,
        cheque_date:
          activePaymentTab === 'cheque' ? chequeDate?.toISOString() : undefined,
        bank_name: activePaymentTab === 'cheque' ? bankName : undefined,
        created_by: String(createdBy),
      });

      if (!lims?.success) {
        throw new Error(
          trn
            ? `Payment ${trn} was taken but LIMS did not record it${
                lims?.error ? ` (${lims.error})` : ''
              }. Contact support with this ID.`
            : lims?.error ||
              'LIMS did not record the payment. Please try again.',
        );
      }

      setPaymentId(trn);
      setPaidAmount(payAmount);
      setPaymentTypeMdl(false);
      setStatus(STATUS.SUCCESS);
    } catch (e) {
      // Razorpay rejects with { code, description }; code 0 = user cancelled
      const cancelled = e?.code === 0 || e?.code === 'PAYMENT_CANCELLED';
      setPayError(
        cancelled
          ? 'Payment was cancelled. You have not been charged.'
          : e?.description || e?.message || 'Payment failed. Please try again.',
      );
    } finally {
      setPaying(false);
    }
  };

  // ---------- success screen ----------
  if (status === STATUS.SUCCESS) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.resultWrap}>
          <View style={[styles.resultIcon, { backgroundColor: '#E8FFF8' }]}>
            <Ionicons name="checkmark" size={44} color="#00A651" />
          </View>
          <Text style={styles.resultTitle}>Payment successful</Text>
          <Text style={styles.resultAmount}>₹{formatAmount(paidAmount)}</Text>
          <Text style={styles.resultSub}>Paid for {partner?.partnerName}</Text>
          {!!paymentId && (
            <Text style={styles.resultRef}>Reference: {paymentId}</Text>
          )}
          <TouchableOpacity
            style={[GlobalStyles.applyBtnFullWidth, styles.resultBtn]}
            onPress={() => navigation.goBack()}
          >
            <Text style={GlobalStyles.applyBtnTextNew}>Back to Accounts</Text>
          </TouchableOpacity>
        </View>

        {/* confetti burst from the top centre, plays once */}
        <ConfettiCannon
          count={150}
          origin={{ x: SCREEN_WIDTH / 2, y: -20 }}
          fallSpeed={2800}
          explosionSpeed={350}
          fadeOut
          autoStart
        />
      </SafeAreaView>
    );
  }

  // ---------- main screen (header + modal) ----------
  return (
    <SafeAreaView style={styles.safe}>
      <LinearGradient
        colors={['#d0eede', 'transparent']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={GlobalStyles.background}
      >
        <View style={GlobalStyles.flexdv}>
          <TouchableOpacity
            style={GlobalStyles.leftArrow}
            onPress={closePayModal}
            disabled={paying}
          >
            <View style={GlobalStyles.arrowBox}>
              <Image source={require('../../../assets/arrow1.png')} />
            </View>
            <Text style={GlobalStyles.titleText}>Pay Online</Text>
          </TouchableOpacity>
        </View>
      </LinearGradient>

      {/* reopen button in case the modal is dismissed without leaving */}
      {!paymentTypeMdl && (
        <TouchableOpacity
          style={[GlobalStyles.applyBtnFullWidth, { margin: 16 }]}
          onPress={() => setPaymentTypeMdl(true)}
        >
          <Text style={GlobalStyles.applyBtnTextNew}>
            Choose payment method
          </Text>
        </TouchableOpacity>
      )}

      {/* Payment Type Choose Modal (partner) */}
      <Modal
        transparent
        visible={paymentTypeMdl}
        animationType="slide"
        onRequestClose={closePayModal}
      >
        <View style={GlobalStyles.modalOverlay}>
          <View style={GlobalStyles.modalContainer}>
            <TouchableOpacity
              style={GlobalStyles.modalClose}
              onPress={closePayModal}
            >
              <Text style={GlobalStyles.closeIcon}>✕</Text>
            </TouchableOpacity>

            {selectedPartner && (
              <View style={styles.topHead}>
                <View style={styles.topHeadLeft}>
                  <Image
                    source={require('../../../assets/user2.png')}
                    style={styles.userIconHeader}
                  />
                  <View style={{ flex: 1, paddingLeft: 10 }}>
                    <Text style={styles.headName}>
                      {selectedPartner.partnerName}
                    </Text>
                    <Text style={styles.headDate}>
                      {dueLoading
                        ? 'Loading due amount...'
                        : partnerDue
                        ? `${
                            partnerDue.dueType === 'DUE' ? 'Due' : 'Balance'
                          }: ₹${formatAmount(partnerDue.balanceAmount)}`
                        : `Due: ₹${formatAmount(initialDue)}`}
                    </Text>
                  </View>
                </View>
              </View>
            )}

            <View style={styles.pmntOptBox}>
              {dueLoading && (
                <ActivityIndicator
                  style={{ marginVertical: 10 }}
                  color="#00A651"
                />
              )}

              {!dueLoading && !!dueError && (
                <TouchableOpacity
                  onPress={() => fetchPartnerDue(selectedPartner.partnerId)}
                >
                  <Text style={styles.payErrorText}>{dueError}</Text>
                </TouchableOpacity>
              )}

              <ScrollView
                horizontal
                style={{ flexGrow: 0 }}
                contentContainerStyle={styles.pmntMethodSec}
                showsHorizontalScrollIndicator={false}
              >
                {PAY_TABS.map(t => (
                  <TouchableOpacity
                    key={t.key}
                    disabled={paying}
                    style={[
                      styles.pmntOptBoxBtn,
                      activePaymentTab === t.key
                        ? styles.activeBtn
                        : styles.inactiveBtn,
                    ]}
                    onPress={() => {
                      setActivePaymentTab(t.key);
                      setPayError('');
                    }}
                  >
                    <Image
                      source={t.icon}
                      style={[
                        styles.pmntOptBoxIcon,
                        activePaymentTab === t.key
                          ? styles.activeIcon
                          : styles.inactiveIcon,
                      ]}
                    />
                    <Text
                      style={[
                        styles.pmntOptBoxText,
                        activePaymentTab === t.key
                          ? styles.pmntOptActv
                          : styles.pmntOptInactv,
                      ]}
                    >
                      {t.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <View style={styles.tabContentBox}>
                {partnerDue && (
                  <Text style={styles.payHint}>
                    Today received: ₹{formatAmount(partnerDue.todayReceived)} ·
                    Today business: ₹{formatAmount(partnerDue.todayBusiness)}
                  </Text>
                )}

                {/* CASH */}
                {activePaymentTab === 'cash' && (
                  <View>
                    <View style={styles.pmntInpRow}>
                      <Text style={styles.pmntLabel}>Discount Amount</Text>
                      <TextInput
                        placeholder="Discount Amount"
                        placeholderTextColor="#9A9A9A"
                        keyboardType="decimal-pad"
                        value={payForm.discount}
                        onChangeText={t => setPayAmountField('discount', t)}
                        style={styles.pmntInput}
                      />
                    </View>
                    <View style={styles.pmntInpRow}>
                      <Text style={styles.pmntLabel}>Collection Charges</Text>
                      <TextInput
                        placeholder="Collection Charges"
                        placeholderTextColor="#9A9A9A"
                        keyboardType="decimal-pad"
                        value={payForm.collection}
                        onChangeText={t => setPayAmountField('collection', t)}
                        style={styles.pmntInput}
                      />
                    </View>
                    <View style={styles.pmntInpRow}>
                      <Text style={styles.pmntLabel}>
                        Receive Amount
                        <Text style={GlobalStyles.regText}>*</Text>
                      </Text>
                      <TextInput
                        placeholder="Receive Amount"
                        placeholderTextColor="#9A9A9A"
                        keyboardType="decimal-pad"
                        value={payForm.amount}
                        onChangeText={t => setPayAmountField('amount', t)}
                        style={styles.pmntInput}
                      />
                    </View>
                  </View>
                )}

                {/* UPI / CARD */}
                {(activePaymentTab === 'upi' ||
                  activePaymentTab === 'card') && (
                  <View>
                    <View style={styles.pmntInpRow}>
                      <Text style={styles.pmntLabel}>
                        Receive Amount
                        <Text style={GlobalStyles.regText}>*</Text>
                      </Text>
                      <TextInput
                        placeholder="Receive Amount"
                        placeholderTextColor="#9A9A9A"
                        keyboardType="decimal-pad"
                        value={payForm.amount}
                        onChangeText={t => setPayAmountField('amount', t)}
                        style={styles.pmntInput}
                      />
                    </View>
                    <Text style={styles.payHint}>
                      You will complete the{' '}
                      {activePaymentTab === 'upi' ? 'UPI' : 'card'} payment
                      securely in Razorpay. The reference number is saved
                      automatically.
                    </Text>
                  </View>
                )}

                {/* CHEQUE */}
                {activePaymentTab === 'cheque' && (
                  <View>
                    <View style={styles.pmntInpRow}>
                      <Text style={styles.pmntLabelv2}>
                        Cheque No<Text style={GlobalStyles.regText}>*</Text>
                      </Text>
                      <TextInput
                        placeholder="Enter Cheque No"
                        placeholderTextColor="#9A9A9A"
                        keyboardType="number-pad"
                        value={payForm.chequeNo}
                        onChangeText={t => setPayField('chequeNo', t)}
                        style={styles.pmntInputv2}
                      />
                    </View>

                    <View style={styles.pmntInpRow}>
                      <Text style={styles.pmntLabelv2}>
                        Cheque Date<Text style={GlobalStyles.regText}>*</Text>
                      </Text>
                      <TouchableOpacity
                        style={[
                          styles.pmntInputv2,
                          {
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                          },
                        ]}
                        onPress={() => setChequePickerOpen(true)}
                      >
                        <Text
                          style={{ color: chequeDate ? '#000' : '#9A9A9A' }}
                        >
                          {chequeDate
                            ? chequeDate.toLocaleDateString()
                            : 'Select Cheque Date'}
                        </Text>
                        <Image
                          source={require('../../../assets/mdl-calender.png')}
                          style={{
                            width: 18,
                            height: 18,
                            tintColor: '#00A651',
                          }}
                        />
                      </TouchableOpacity>
                    </View>

                    <View style={styles.pmntInpRow}>
                      <Text style={styles.pmntLabelv2}>
                        Bank Name<Text style={GlobalStyles.regText}>*</Text>
                      </Text>
                      <View
                        style={[
                          styles.pmntInputv2,
                          { paddingRight: 0, paddingLeft: 2 },
                        ]}
                      >
                        <Picker
                          selectedValue={bankName}
                          onValueChange={value => setBankName(value)}
                          dropdownIconColor="#C2C2C2"
                          style={{ color: bankName ? '#000' : '#C2C2C2' }}
                        >
                          <Picker.Item label="Select Bank" value="" />
                          {BANKS.map(b => (
                            <Picker.Item
                              key={b.value}
                              label={b.label}
                              value={b.value}
                            />
                          ))}
                        </Picker>
                      </View>
                    </View>

                    <View style={styles.pmntInpRow}>
                      <Text style={styles.pmntLabelv2}>
                        Receive Amount
                        <Text style={GlobalStyles.regText}>*</Text>
                      </Text>
                      <TextInput
                        placeholder="Receive Amount"
                        placeholderTextColor="#9A9A9A"
                        keyboardType="decimal-pad"
                        value={payForm.amount}
                        onChangeText={t => setPayAmountField('amount', t)}
                        style={styles.pmntInputv2}
                      />
                    </View>
                  </View>
                )}

                {payForm.amount !== '' && !amountOk && (
                  <Text style={styles.payErrorText}>
                    Enter an amount between ₹1 and ₹
                    {formatAmount(partnerPayable)}.
                  </Text>
                )}

                {!!payError && (
                  <Text style={styles.payErrorText}>{payError}</Text>
                )}

                {/* PAY BUTTON */}
                <TouchableOpacity
                  style={[
                    GlobalStyles.applyBtnFullWidth,
                    { marginTop: 16 },
                    !canPay && { opacity: 0.5 },
                  ]}
                  disabled={!canPay}
                  onPress={handlePartnerPay}
                >
                  {paying ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={GlobalStyles.applyBtnTextNew}>
                      {payAmount > 0
                        ? `Pay ₹${formatAmount(payAmount)}`
                        : 'Pay'}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>

        {/* cheque date picker lives INSIDE this Modal so it also shows on iOS */}
        <DateTimePickerModal
          isVisible={chequePickerOpen}
          mode="date"
          date={chequeDate || new Date()}
          onConfirm={d => {
            setChequeDate(d);
            setChequePickerOpen(false);
          }}
          onCancel={() => setChequePickerOpen(false)}
        />
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFF' },

  // ---------- partner header (inside modal) ----------
  topHead: {
    paddingBottom: 12,
    marginBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#D4D4D4',
  },
  topHeadLeft: { flexDirection: 'row', alignItems: 'center' },
  userIconHeader: { width: 26, height: 26, resizeMode: 'contain' },
  headName: {
    fontFamily: 'Poppins-Medium',
    fontSize: 16,
    color: '#000',
  },
  headDate: {
    fontFamily: 'Poppins-Regular',
    fontSize: 13,
    color: '#9A9A9A',
    marginTop: 2,
  },

  // ---------- payment method tabs ----------
  pmntOptBox: { width: '100%' },
  pmntMethodSec: { alignItems: 'center', paddingBottom: 4 },
  pmntOptBoxBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    marginRight: 10,
  },
  activeBtn: { backgroundColor: '#00A651', borderColor: '#00A651' },
  inactiveBtn: { backgroundColor: '#fff', borderColor: '#00A651' },
  pmntOptBoxIcon: { width: 26, height: 26, resizeMode: 'contain' },
  activeIcon: { tintColor: '#fff' },
  inactiveIcon: {},
  pmntOptBoxText: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 14,
    marginLeft: 8,
  },
  pmntOptActv: { color: '#fff' },
  pmntOptInactv: { color: '#000' },

  // ---------- form ----------
  tabContentBox: { marginTop: 12 },
  payHint: {
    fontFamily: 'Poppins-Regular',
    fontSize: 12,
    lineHeight: 17,
    color: '#7E7E7E',
    marginBottom: 12,
  },
  pmntInpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  pmntLabel: {
    width: '36%',
    fontFamily: 'Poppins-Regular',
    fontSize: 14,
    color: '#7D7B7B',
    paddingRight: 8,
  },
  pmntLabelv2: {
    width: '36%',
    fontFamily: 'Poppins-Regular',
    fontSize: 14,
    color: '#7D7B7B',
    paddingRight: 8,
  },
  pmntInput: {
    flex: 1,
    height: 48,
    borderWidth: 1,
    borderColor: '#C5C5C5',
    borderRadius: 12,
    paddingHorizontal: 14,
    fontFamily: 'Poppins-Regular',
    fontSize: 14,
    color: '#000',
  },
  pmntInputv2: {
    flex: 1,
    height: 48,
    borderWidth: 1,
    borderColor: '#C5C5C5',
    borderRadius: 12,
    paddingHorizontal: 14,
    justifyContent: 'center',
    fontFamily: 'Poppins-Regular',
    fontSize: 14,
    color: '#000',
  },
  payErrorText: {
    fontFamily: 'Poppins-Regular',
    fontSize: 12,
    color: '#C71E1E',
    marginTop: 6,
  },

  // ---------- success screen ----------
  resultWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  resultIcon: {
    width: 84,
    height: 84,
    borderRadius: 42,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 18,
  },
  resultTitle: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 18,
    color: '#000',
  },
  resultAmount: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 28,
    color: '#00A651',
    marginVertical: 8,
  },
  resultSub: {
    fontFamily: 'Poppins-Regular',
    fontSize: 13,
    color: '#3F3F3F',
  },
  resultRef: {
    fontFamily: 'Poppins-Regular',
    fontSize: 11,
    color: '#7E7E7E',
    marginTop: 6,
  },
  resultBtn: { alignSelf: 'stretch', marginTop: 28 },
});