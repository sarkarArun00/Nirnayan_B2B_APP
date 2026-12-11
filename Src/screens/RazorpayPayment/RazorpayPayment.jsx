import React, { useState, useMemo } from 'react';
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
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import LinearGradient from 'react-native-linear-gradient';
import RazorpayCheckout from 'react-native-razorpay';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GlobalStyles } from '../../GlobalStyles';
import ClientServices from '../../services/client_service';

// PUBLIC key id only. The key SECRET must never be in the app.
const RAZORPAY_KEY_ID = 'rzp_test_JOVdiPnCOhnUlR';

/**
 * Route params (one of the two):
 *   { type: 'patient', registration }   -> registration object from Accounts list
 *   { type: 'partner', partner }        -> partner object from Accounts list
 */

const formatAmount = v =>
  Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

const STATUS = {
  IDLE: 'idle',
  PROCESSING: 'processing',
  SUCCESS: 'success',
  FAILED: 'failed',
};

export default function RazorpayPayment({ navigation, route }) {
  const type = route?.params?.type ?? 'patient';
  const registration = route?.params?.registration;
  const partner = route?.params?.partner;

  // ---------- who / how much ----------
  const info = useMemo(() => {
    if (type === 'partner') {
      return {
        id: partner?.partnerId,
        name: partner?.partnerName,
        subtitle: 'Partner payable',
        due: Number(partner?.payable) || 0,
        description: `Partner payment - ${partner?.partnerName ?? ''}`,
      };
    }
    return {
      id: registration?.id,
      name: registration?.patient?.patient_name?.trim(),
      subtitle: registration?.investigationId,
      due: Number(registration?.due_amount) || 0,
      description: `Invoice ${registration?.investigationId ?? ''}`,
    };
  }, [type, registration, partner]);

  const [amountText, setAmountText] = useState(String(info.due || ''));
  const [status, setStatus] = useState(STATUS.IDLE);
  const [message, setMessage] = useState('');
  const [paymentId, setPaymentId] = useState('');

  const amount = Number(amountText);
  const amountInvalid = !amount || amount <= 0 || amount > info.due;
  const busy = status === STATUS.PROCESSING;

  const onAmountChange = t => {
    // allow digits and a single decimal point, max 2 decimals
    const cleaned = t.replace(/[^0-9.]/g, '');
    if (/^\d*\.?\d{0,2}$/.test(cleaned)) setAmountText(cleaned);
  };

  // ---------- pay ----------
  const handlePay = async () => {
    if (busy || amountInvalid) return;

    try {
      setStatus(STATUS.PROCESSING);
      setMessage('');

      if (type !== 'partner') {
        throw new Error('Online payment is only enabled for partners.');
      }

      // 1. open Razorpay checkout (only the PUBLIC key id is used here)
      const result = await RazorpayCheckout.open({
        key: RAZORPAY_KEY_ID,
        amount: Math.round(amount * 100), // paise
        currency: 'INR',
        name: 'Nirnayan Healthcare',
        description: info.description,
        prefill: { name: info.name },
        theme: { color: '#00A651' },
      });

      // 2. record the payment in LIMS directly
      const createdBy = await AsyncStorage.getItem('user_id');
      const lims = await ClientServices.receivePartnerPayment({
        partner_id: Number(info.id),
        mode: 'CARD',
        amount,
        trn: result.razorpay_payment_id, // Razorpay payment id, not a card number
        remarks: `Razorpay ${result.razorpay_payment_id}`,
        created_by: String(createdBy),
      });

      if (!lims?.success) {
        throw new Error(
          `Payment ${result.razorpay_payment_id} was taken but LIMS did not record it. Contact support with this ID.`,
        );
      }

      setPaymentId(result.razorpay_payment_id);
      setStatus(STATUS.SUCCESS);
    } catch (e) {
      // Razorpay rejects with { code, description }; code 0 = user cancelled
      const cancelled = e?.code === 0 || e?.code === 'PAYMENT_CANCELLED';
      setMessage(
        cancelled
          ? 'Payment was cancelled. You have not been charged.'
          : e?.description || e?.message || 'Payment failed. Please try again.',
      );
      setStatus(STATUS.FAILED);
    }
  };

  const goBackToAccounts = () => navigation.goBack();

  // ---------- success screen ----------
  if (status === STATUS.SUCCESS) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.resultWrap}>
          <View style={[styles.resultIcon, { backgroundColor: '#E8FFF8' }]}>
            <Ionicons name="checkmark" size={44} color="#00A651" />
          </View>
          <Text style={styles.resultTitle}>Payment successful</Text>
          <Text style={styles.resultAmount}>₹{formatAmount(amount)}</Text>
          <Text style={styles.resultSub}>Paid for {info.name}</Text>
          <Text style={styles.resultRef}>Payment ID: {paymentId}</Text>

          <TouchableOpacity
            style={[GlobalStyles.applyBtnFullWidth, styles.resultBtn]}
            onPress={goBackToAccounts}
          >
            <Text style={GlobalStyles.applyBtnTextNew}>Back to Accounts</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ---------- main screen ----------
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView keyboardShouldPersistTaps="handled">
        <LinearGradient
          colors={['#d0eede', 'transparent']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={GlobalStyles.background}
        >
          <View style={GlobalStyles.flexdv}>
            <TouchableOpacity
              style={GlobalStyles.leftArrow}
              onPress={() => navigation.goBack()}
              disabled={busy}
            >
              <View style={GlobalStyles.arrowBox}>
                <Image source={require('../../../assets/arrow1.png')} />
              </View>
              <Text style={GlobalStyles.titleText}>Pay Online</Text>
            </TouchableOpacity>
          </View>
        </LinearGradient>

        <View style={styles.body}>
          {/* Payer card */}
          <View style={styles.card}>
            <View style={styles.payerRow}>
              <View style={styles.payerIcon}>
                <Image
                  source={require('../../../assets/user2.png')}
                  style={styles.payerIconImg}
                />
              </View>
              <View style={{ flex: 1, paddingLeft: 10 }}>
                <Text style={styles.payerName} numberOfLines={1}>
                  {info.name}
                </Text>
                {!!info.subtitle && (
                  <Text style={styles.payerSub}>{info.subtitle}</Text>
                )}
              </View>
            </View>

            <View style={styles.dueRow}>
              <Text style={styles.dueLabel}>Amount due</Text>
              <Text style={styles.dueValue}>₹{formatAmount(info.due)}</Text>
            </View>
          </View>

          {/* Amount input */}
          <View style={styles.card}>
            <Text style={styles.inputLabel}>Amount to pay</Text>
            <View
              style={[
                styles.amountBox,
                amountText !== '' && amountInvalid && styles.amountBoxError,
              ]}
            >
              <Text style={styles.rupee}>₹</Text>
              <TextInput
                value={amountText}
                onChangeText={onAmountChange}
                keyboardType="decimal-pad"
                editable={!busy}
                placeholder="0.00"
                placeholderTextColor="#9A9A9A"
                style={styles.amountInput}
              />
            </View>

            {amountText !== '' && amountInvalid ? (
              <Text style={styles.errorText}>
                Enter an amount between ₹1 and ₹{formatAmount(info.due)}.
              </Text>
            ) : (
              <TouchableOpacity
                onPress={() => setAmountText(String(info.due))}
                disabled={busy}
              >
                <Text style={styles.link}>Pay full amount</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Failure message */}
          {status === STATUS.FAILED && !!message && (
            <View style={styles.failBox}>
              <Ionicons name="alert-circle" size={20} color="#C71E1E" />
              <Text style={styles.failText}>{message}</Text>
            </View>
          )}

          {/* Pay button */}
          <TouchableOpacity
            style={[
              GlobalStyles.applyBtnFullWidth,
              { marginTop: 8 },
              (busy || amountInvalid) && { opacity: 0.5 },
            ]}
            disabled={busy || amountInvalid}
            onPress={handlePay}
          >
            {busy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={GlobalStyles.applyBtnTextNew}>
                {status === STATUS.FAILED
                  ? 'Try again'
                  : `Pay ₹${formatAmount(amount)}`}
              </Text>
            )}
          </TouchableOpacity>

          <View style={styles.secureRow}>
            <Ionicons name="lock-closed-outline" size={14} color="#7E7E7E" />
            <Text style={styles.secureText}>Secured by Razorpay</Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFF' },
  body: { padding: 16 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#f2f2f2',
    padding: 14,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  payerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#D4D4D4',
  },
  payerIcon: {
    width: 35,
    height: 35,
    backgroundColor: '#E8FFF8',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  payerIconImg: { width: 18, height: 18, resizeMode: 'contain' },
  payerName: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 14,
    lineHeight: 17,
    color: '#000',
  },
  payerSub: {
    fontFamily: 'Poppins-Regular',
    fontSize: 12,
    lineHeight: 15,
    color: '#7E7E7E',
    paddingTop: 3,
  },
  dueRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
  },
  dueLabel: {
    fontFamily: 'Poppins-Regular',
    fontSize: 12,
    color: '#202020',
  },
  dueValue: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 16,
    color: '#C80000',
  },
  inputLabel: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    color: '#7D7B7B',
    marginBottom: 8,
  },
  amountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 54,
    borderWidth: 1,
    borderColor: '#C5C5C5',
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  amountBoxError: { borderColor: '#C71E1E' },
  rupee: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 18,
    color: '#000',
    marginRight: 6,
  },
  amountInput: {
    flex: 1,
    fontFamily: 'Poppins-SemiBold',
    fontSize: 18,
    color: '#000',
    padding: 0,
  },
  link: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    color: '#00A651',
    marginTop: 10,
  },
  errorText: {
    fontFamily: 'Poppins-Regular',
    fontSize: 12,
    color: '#C71E1E',
    marginTop: 10,
  },
  failBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FFE4E4',
    borderRadius: 10,
    padding: 12,
    marginBottom: 6,
  },
  failText: {
    flex: 1,
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    lineHeight: 17,
    color: '#C71E1E',
  },
  secureRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    marginTop: 14,
  },
  secureText: {
    fontFamily: 'Poppins-Regular',
    fontSize: 11,
    color: '#7E7E7E',
  },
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