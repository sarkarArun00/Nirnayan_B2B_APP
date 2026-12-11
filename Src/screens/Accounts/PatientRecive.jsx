import React, { useEffect, useMemo, useState } from 'react';

import {
  View,
  Text,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Image,
  TextInput,
  Switch,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';

import LinearGradient from 'react-native-linear-gradient';
import RazorpayCheckout from 'react-native-razorpay';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import { Picker } from '@react-native-picker/picker';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { Dimensions } from 'react-native';
import ConfettiCannon from 'react-native-confetti-cannon';

import { GlobalStyles } from '../../GlobalStyles';

// TODO: change this import to wherever your service object lives
// e.g. the object that contains updatePatientPayment
import ClientService from '../../services/client_service';
const { width, height } = Dimensions.get('window');
// Razorpay PUBLIC KEY ID only
const RAZORPAY_KEY_ID = 'rzp_test_JOVdiPnCOhnUlR';

const formatAmount = value => {
  return Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

// Get the first available field from API response
const getValue = (object, keys, fallback = 0) => {
  for (const key of keys) {
    const value = object?.[key];

    if (value !== undefined && value !== null && value !== '') {
      return value;
    }
  }

  return fallback;
};

const PatientRecive = ({ navigation, route }) => {
  // Complete response from previous screen
  const registration = route?.params?.registration || {};

  const patient = registration?.patient || {};

  // Patient details
  const patientName = patient?.patient_name || registration?.patient_name || '';

  const registrationId = registration?.id || '';

  const investigationId = registration?.investigationId || '';

  // Amount details from API response
  const grossTotal = Number(
    getValue(registration, [
      'gross_amount',
      'grossAmount',
      'gross_total',
      'grossTotal',
    ]),
  );

  const discount = Number(
    getValue(registration, ['discount_amount', 'discountAmount', 'discount']),
  );

  const collectionCharges = Number(
    getValue(registration, [
      'collection_charges',
      'collectionCharges',
      'collection_charge',
    ]),
  );

  const netAmount = Number(getValue(registration, ['net_amount', 'netAmount']));

  const dueAmount = Number(getValue(registration, ['due_amount', 'dueAmount']));

  const discountPercentage = getValue(
    registration,
    ['discount_percentage', 'discountPercentage'],
    null,
  );

  // Investigation items from response
  const investigationItems = useMemo(() => {
    const possibleItems = [
      registration?.investigationItems,
      registration?.investigation_items,
      registration?.investigations,
      registration?.items,
      registration?.services,
    ];

    return possibleItems.find(Array.isArray) || [];
  }, [registration]);

  // Payment states
  const [isEnabled, setIsEnabled] = useState(false);

  const [activePaymentTab, setActivePaymentTab] = useState('cash');

  const [bankName, setBankName] = useState('');
  const [chequeNo, setChequeNo] = useState('');
  const [chequeDate, setChequeDate] = useState(null);

  const [isChequeDatePickerVisible, setChequeDatePickerVisible] =
    useState(false);

  const [discountInput, setDiscountInput] = useState(String(discount || ''));

  const [chargesInput, setChargesInput] = useState(
    String(collectionCharges || ''),
  );

  const [receiveAmount, setReceiveAmount] = useState('');

  const [utr, setUtr] = useState('');
  const [trn, setTrn] = useState('');

  const [loading, setLoading] = useState(false);
  const [paymentId, setPaymentId] = useState('');
  const [paymentSuccess, setPaymentSuccess] = useState(false);

  // Set received amount from API response
  useEffect(() => {
    setReceiveAmount(String(dueAmount || ''));
  }, [dueAmount]);

  // Update discount and charges when response changes
  useEffect(() => {
    setDiscountInput(String(discount || ''));
    setChargesInput(String(collectionCharges || ''));
  }, [discount, collectionCharges]);

  // Dynamic summary calculations
  const calculatedNetAmount =
    netAmount || grossTotal - discount + collectionCharges;

  const currentDue = dueAmount;

  // Date picker
  const showChequeDatePicker = () => {
    setChequeDatePickerVisible(true);
  };

  const hideChequeDatePicker = () => {
    setChequeDatePickerVisible(false);
  };

  const handleChequeDateConfirm = date => {
    setChequeDate(date);
    hideChequeDatePicker();
  };

  // Amount validation
  const validateAmount = () => {
    const amount = Number(receiveAmount);

    if (!amount || amount <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid receive amount.');
      return false;
    }

    if (amount > currentDue) {
      Alert.alert(
        'Invalid Amount',
        `Receive amount cannot exceed ₹${formatAmount(currentDue)}.`,
      );
      return false;
    }

    return true;
  };

  // Cash / UPI / Card / Cheque -> LIMS
  const handleManualPayment = async () => {
    if (loading) return;

    if (!registrationId) {
      Alert.alert('Missing Registration', 'Registration ID is not available.');
      return;
    }

    if (!validateAmount()) return;

    // Tab-specific validation
    if (activePaymentTab === 'upi' && !utr.trim()) {
      Alert.alert('Required', 'Please enter the UTR.');
      return;
    }

    if (activePaymentTab === 'card' && !trn.trim()) {
      Alert.alert('Required', 'Please enter the TRN.');
      return;
    }

    if (activePaymentTab === 'cheque') {
      if (!chequeNo.trim() || !chequeDate || !bankName) {
        Alert.alert(
          'Required',
          'Please enter cheque number, cheque date and bank name.',
        );
        return;
      }
    }

    const isCash = activePaymentTab === 'cash';
    const isUpi = activePaymentTab === 'upi';
    const isCard = activePaymentTab === 'card';
    const isCheque = activePaymentTab === 'cheque';

    const payload = {
      receive_amount: Number(receiveAmount),
      mode: activePaymentTab.toUpperCase(), // CASH | UPI | CARD | CHEQUE
      trn: isCard ? trn.trim() : null,
      discount: isCash ? Number(discountInput) || 0 : 0,
      check_no: isCheque ? chequeNo.trim() : null,
      bank_name: isCheque ? bankName : null,
      check_date: isCheque ? chequeDate.toISOString() : null,
      utr: isUpi ? utr.trim() : null,
      timestamp: new Date().toISOString(),
    };

    try {
      setLoading(true);

      console.log('Payment update request:', JSON.stringify(payload, null, 2));

      const data = await ClientService.updatePatientPayment(
        registrationId,
        payload,
      );

      if (Number(data?.status) !== 1) {
        throw new Error(data?.message || 'Payment update failed.');
      }

      setPaymentId(data?.data?.paymentId || '');
      setPaymentSuccess(true);
    } catch (error) {
      console.log('Payment error:', error?.response?.data || error?.message);

      Alert.alert(
        'Payment Failed',
        error?.response?.data?.message ||
          error?.message ||
          'Payment failed. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  };

  // Razorpay payment + update payment in LIMS
  const handleRazorpayPayment = async () => {
    if (loading) return;

    if (!registrationId) {
      Alert.alert('Missing Registration', 'Registration ID is not available.');
      return;
    }

    if (!validateAmount()) return;

    let razorpayCompleted = false;

    try {
      setLoading(true);
      setPaymentId('');

      const amount = Number(receiveAmount);

      const options = {
        key: RAZORPAY_KEY_ID,
        amount: Math.round(amount * 100),
        currency: 'INR',
        name: 'Nirnayan Healthcare',
        description: `Patient Payment - ${investigationId || registrationId}`,
        prefill: {
          name: patientName,
        },
        theme: {
          color: '#00A651',
        },
      };

      // 1. Open Razorpay checkout
      const result = await RazorpayCheckout.open(options);
      const razorpayPaymentId = result?.razorpay_payment_id;

      if (!razorpayPaymentId) {
        throw new Error('Razorpay payment ID not received.');
      }

      razorpayCompleted = true;
      console.log('Razorpay payment result:', result);

      // 2. Send successful Razorpay payment details to LIMS
      const payload = {
        receive_amount: amount,
        mode: 'UPI',
        trn: null,
        discount: 0,
        check_no: null,
        bank_name: null,
        check_date: null,
        utr: razorpayPaymentId,
        timestamp: new Date().toISOString(),
      };

      console.log('Payment update request:', JSON.stringify(payload, null, 2));

      const data = await ClientService.updatePatientPayment(
        registrationId,
        payload,
      );

      if (Number(data?.status) !== 1) {
        throw new Error(
          data?.message ||
            'Razorpay payment was completed, but the LIMS payment update was not confirmed.',
        );
      }

      // 3. Show success only after LIMS confirms the update
      setPaymentId(data?.data?.paymentId || razorpayPaymentId);
      setPaymentSuccess(true);
    } catch (error) {
      const cancelled =
        !razorpayCompleted &&
        (error?.code === 0 || error?.code === 'PAYMENT_CANCELLED');

      console.log(
        'Razorpay / LIMS payment error:',
        error?.response?.data || error?.description || error?.message,
      );

      if (cancelled) {
        Alert.alert('Payment Cancelled', 'You cancelled the payment.');
      } else if (razorpayCompleted) {
        Alert.alert(
          'Payment Received - Update Pending',
          'Razorpay returned a successful payment, but the LIMS update could not be confirmed. Do not pay again. Please verify this transaction before retrying.',
        );
      } else {
        Alert.alert(
          'Payment Failed',
          error?.description ||
            error?.message ||
            'Payment failed. Please try again.',
        );
      }
    } finally {
      setLoading(false);
    }
  };

  // Payment tab
  const renderPaymentTab = (type, title, icon) => {
    const active = activePaymentTab === type;

    return (
      <TouchableOpacity
        key={type}
        style={[
          styles.paymentTab,
          active ? styles.activeTab : styles.inactiveTab,
        ]}
        onPress={() => setActivePaymentTab(type)}
        disabled={loading}
      >
        <Ionicons
          name={icon}
          size={20}
          color={active ? '#FFFFFF' : '#00A651'}
        />

        <Text
          style={[
            styles.paymentTabText,
            { color: active ? '#FFFFFF' : '#000000' },
          ]}
        >
          {title}
        </Text>
      </TouchableOpacity>
    );
  };

  // Common input component
  const renderInput = (
    label,
    placeholder,
    value,
    onChangeText,
    keyboardType = 'default',
  ) => {
    return (
      <View style={styles.inputRow}>
        <Text style={styles.inputLabel}>{label}</Text>

        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor="#9A9A9A"
          keyboardType={keyboardType}
          style={styles.input}
          editable={!loading}
        />
      </View>
    );
  };

  // Payment success screen
  if (paymentSuccess) {
    const confettiColors = [
      '#00A651',
      '#FFC107',
      '#FF5252',
      '#2196F3',
      '#E040FB',
      '#FF9800',
    ];
    return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.successContainer}>
        <Ionicons name="checkmark-circle" size={80} color="#00A651" />

        <Text style={styles.successTitle}>Payment Successful</Text>

        <Text style={styles.successAmount}>
          ₹{formatAmount(Number(receiveAmount))}
        </Text>

        <Text style={styles.successSubtitle}>{patientName}</Text>

        <Text style={styles.paymentReference}>
          Registration ID: {registrationId}
        </Text>

        {!!paymentId && (
          <Text style={styles.paymentReference}>
            Payment ID: {paymentId}
          </Text>
        )}

        <TouchableOpacity
          style={GlobalStyles.applyBtnFullWidth}
          onPress={() => navigation.goBack()}>
          <Text style={GlobalStyles.applyBtnTextNew}>Done</Text>
        </TouchableOpacity>
      </View>

      {/* LEFT SIDE POPPER */}
      <ConfettiCannon
        count={120}
        origin={{x: -10, y: height * 0.55}}
        explosionSpeed={450}
        fallSpeed={3000}
        fadeOut
        colors={confettiColors}
      />

      {/* RIGHT SIDE POPPER */}
      <ConfettiCannon
        count={120}
        origin={{x: width + 10, y: height * 0.55}}
        explosionSpeed={450}
        fallSpeed={3000}
        fadeOut
        colors={confettiColors}
      />
    </SafeAreaView>
  );
}
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* HEADER */}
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
              disabled={loading}
            >
              <View style={GlobalStyles.arrowBox}>
                <Image source={require('../../../assets/arrow1.png')} />
              </View>

              <Text style={GlobalStyles.titleText}>Receive Amount</Text>
            </TouchableOpacity>

            <View style={GlobalStyles.rightSection}>
              <TouchableOpacity>
                <Image source={require('../../../assets/notification.png')} />
                <View style={GlobalStyles.notiDot} />
              </TouchableOpacity>

              <TouchableOpacity onPress={() => navigation.navigate('Profile')}>
                <Image source={require('../../../assets/menu-bar.png')} />
              </TouchableOpacity>
            </View>
          </View>
        </LinearGradient>

        <View style={styles.body}>
          {/* PATIENT DETAILS */}
          <View style={styles.patientCard}>
            <View style={styles.row}>
              <Ionicons
                name="person-circle-outline"
                size={27}
                color="#00A651"
              />

              <View style={{ flex: 1 }}>
                <Text style={styles.patientName}>
                  {patientName || 'Patient name unavailable'}
                </Text>

                <Text style={styles.patientSub}>
                  Registration ID: {registrationId || '-'}
                </Text>

                {!!investigationId && (
                  <Text style={styles.patientSub}>
                    Investigation ID: {investigationId}
                  </Text>
                )}
              </View>
            </View>
          </View>

          {/* INVESTIGATION ITEMS */}
          <View style={styles.topSection}>
            <View style={styles.row}>
              <Image
                source={require('../../../assets/menu2.png')}
                style={styles.topIcon}
              />

              <Text style={styles.sectionTitle}>Investigation Items</Text>
            </View>

            <Text style={styles.itemCount}>
              {investigationItems.length} items
            </Text>
          </View>

          {/* INVESTIGATION LIST */}
          {investigationItems.length > 0 && (
            <View style={styles.itemsCard}>
              {investigationItems.map((item, index) => (
                <View
                  key={String(item?.id || item?.investigationId || index)}
                  style={styles.investigationRow}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.investigationName}>
                      {item?.investigation_name ||
                        item?.investigationName ||
                        item?.name ||
                        item?.test_name ||
                        '-'}
                    </Text>
                  </View>

                  <Text style={styles.investigationPrice}>
                    ₹
                    {formatAmount(
                      item?.amount || item?.price || item?.rate || 0,
                    )}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {/* PAYMENT SUMMARY */}
          <View style={styles.summaryCard}>
            <View style={styles.row}>
              <Image
                source={require('../../../assets/card.png')}
                style={styles.summaryIcon}
              />

              <Text style={styles.sectionTitle}>Payment Summary</Text>
            </View>

            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Gross Total</Text>

              <Text style={styles.summaryValue}>
                ₹{formatAmount(grossTotal)}
              </Text>
            </View>

            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Discount Amount</Text>

              <Text style={styles.summaryValue}>
                {discountPercentage !== null
                  ? `${discountPercentage}%`
                  : `₹${formatAmount(discount)}`}
              </Text>
            </View>

            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Collection Charges</Text>

              <Text style={styles.summaryValue}>
                ₹{formatAmount(collectionCharges)}
              </Text>
            </View>

            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Net Amount</Text>

              <Text style={styles.summaryValue}>
                ₹{formatAmount(calculatedNetAmount)}
              </Text>
            </View>

            <View style={styles.summaryRow}>
              <Text style={styles.dueLabel}>Due Amount</Text>

              <Text style={styles.dueValue}>₹{formatAmount(dueAmount)}</Text>
            </View>
          </View>

          {/* PAYMENT OPTIONS */}
          <View style={styles.paymentCard}>
            <View style={styles.paymentHeader}>
              <View style={styles.row}>
                <Image
                  source={require('../../../assets/cash.png')}
                  style={styles.paymentHeaderIcon}
                />

                <Text style={styles.sectionTitle}>Payment Option</Text>
              </View>

              <View style={styles.splitRow}>
                <Text style={styles.splitText}>Split Payment</Text>

                <Switch
                  value={isEnabled}
                  onValueChange={setIsEnabled}
                  thumbColor="#FFFFFF"
                  trackColor={{
                    false: '#C6C6C6',
                    true: '#34C759',
                  }}
                />
              </View>
            </View>

            {/* PAYMENT TABS */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.tabsContainer}
            >
              {renderPaymentTab('cash', 'Cash', 'cash-outline')}

              {renderPaymentTab('upi', 'UPI', 'phone-portrait-outline')}

              {renderPaymentTab('card', 'Card', 'card-outline')}

              {renderPaymentTab('cheque', 'Cheque', 'document-text-outline')}

              {renderPaymentTab('razorpay', 'Razorpay', 'wallet-outline')}
            </ScrollView>

            {/* CASH */}
            {activePaymentTab === 'cash' && (
              <View style={styles.tabContent}>
                {renderInput(
                  'Discount Amount',
                  'Discount Amount',
                  discountInput,
                  setDiscountInput,
                  'decimal-pad',
                )}

                {renderInput(
                  'Collection Charges',
                  'Collection Charges',
                  chargesInput,
                  setChargesInput,
                  'decimal-pad',
                )}

                {renderInput(
                  'Receive Amount *',
                  'Enter Receive Amount',
                  receiveAmount,
                  setReceiveAmount,
                  'decimal-pad',
                )}
              </View>
            )}

            {/* UPI */}
            {activePaymentTab === 'upi' && (
              <View style={styles.tabContent}>
                {renderInput('UTR *', 'Enter UTR', utr, setUtr)}

                {renderInput(
                  'Receive Amount *',
                  'Enter Receive Amount',
                  receiveAmount,
                  setReceiveAmount,
                  'decimal-pad',
                )}
              </View>
            )}

            {/* CARD */}
            {activePaymentTab === 'card' && (
              <View style={styles.tabContent}>
                {renderInput('TRN *', 'Enter TRN', trn, setTrn)}

                {renderInput(
                  'Receive Amount *',
                  'Enter Receive Amount',
                  receiveAmount,
                  setReceiveAmount,
                  'decimal-pad',
                )}
              </View>
            )}

            {/* CHEQUE */}
            {activePaymentTab === 'cheque' && (
              <View style={styles.tabContent}>
                <View style={styles.verticalInput}>
                  <Text style={styles.inputLabel}>Cheque No *</Text>

                  <TextInput
                    value={chequeNo}
                    onChangeText={setChequeNo}
                    placeholder="Enter Cheque No"
                    placeholderTextColor="#9A9A9A"
                    style={styles.input}
                    editable={!loading}
                  />
                </View>

                <View style={styles.verticalInput}>
                  <Text style={styles.inputLabel}>Cheque Date *</Text>

                  <TouchableOpacity
                    style={styles.dateInput}
                    onPress={showChequeDatePicker}
                    disabled={loading}
                  >
                    <Text style={styles.dateText}>
                      {chequeDate
                        ? chequeDate.toLocaleDateString()
                        : 'Select Cheque Date'}
                    </Text>

                    <Ionicons
                      name="calendar-outline"
                      size={20}
                      color="#00A651"
                    />
                  </TouchableOpacity>
                </View>

                <View style={styles.verticalInput}>
                  <Text style={styles.inputLabel}>Bank Name *</Text>

                  <View style={styles.pickerBox}>
                    <Picker
                      selectedValue={bankName}
                      onValueChange={setBankName}
                    >
                      <Picker.Item label="Select Bank" value="" />

                      <Picker.Item label="State Bank of India" value="sbi" />

                      <Picker.Item label="HDFC Bank" value="hdfc" />

                      <Picker.Item label="ICICI Bank" value="icici" />

                      <Picker.Item label="Axis Bank" value="axis" />

                      <Picker.Item label="Punjab National Bank" value="pnb" />
                    </Picker>
                  </View>
                </View>

                {renderInput(
                  'Receive Amount *',
                  'Enter Receive Amount',
                  receiveAmount,
                  setReceiveAmount,
                  'decimal-pad',
                )}
              </View>
            )}

            {/* RAZORPAY */}
            {activePaymentTab === 'razorpay' && (
              <View style={styles.razorpayContent}>
                <View style={styles.razorpayHeader}>
                  <Ionicons name="shield-checkmark" size={32} color="#00A651" />

                  <View>
                    <Text style={styles.razorpayTitle}>Online Payment</Text>

                    <Text style={styles.razorpaySubtitle}>
                      Secured by Razorpay
                    </Text>
                  </View>
                </View>

                <View style={styles.amountCard}>
                  <Text style={styles.inputLabel}>Amount to Receive</Text>

                  <View style={styles.amountInputBox}>
                    <Text style={styles.rupee}>₹</Text>

                    <TextInput
                      value={receiveAmount}
                      onChangeText={text => {
                        if (/^\d*\.?\d{0,2}$/.test(text)) {
                          setReceiveAmount(text);
                        }
                      }}
                      keyboardType="decimal-pad"
                      placeholder="0.00"
                      placeholderTextColor="#999"
                      style={styles.amountInput}
                      editable={!loading}
                    />
                  </View>

                  <TouchableOpacity
                    onPress={() => setReceiveAmount(String(dueAmount))}
                    disabled={loading}
                  >
                    <Text style={styles.fullAmount}>Pay Full Due Amount</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.secureInfo}>
                  <Ionicons name="lock-closed" size={16} color="#00A651" />

                  <Text style={styles.secureInfoText}>
                    Secure payment through Razorpay
                  </Text>
                </View>

                <Text style={styles.paymentNote}>
                  Pay using UPI, Debit Card, Credit Card and other supported
                  payment methods.
                </Text>
              </View>
            )}
          </View>

          {/* RECEIVE BUTTON */}
          <TouchableOpacity
            style={[
              GlobalStyles.applyBtnFullWidth,
              loading && { opacity: 0.6 },
            ]}
            disabled={loading}
            onPress={() => {
              if (activePaymentTab === 'razorpay') {
                handleRazorpayPayment();
              } else {
                handleManualPayment();
              }
            }}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={GlobalStyles.applyBtnTextNew}>
                {activePaymentTab === 'razorpay'
                  ? `Pay ₹${formatAmount(Number(receiveAmount) || 0)}`
                  : 'Receive'}
              </Text>
            )}
          </TouchableOpacity>

          {activePaymentTab === 'razorpay' && (
            <View style={styles.footerSecure}>
              <Ionicons name="lock-closed-outline" size={14} color="#777" />

              <Text style={styles.footerSecureText}>Secured by Razorpay</Text>
            </View>
          )}
        </View>
      </ScrollView>

      {/* CHEQUE DATE PICKER */}
      <DateTimePickerModal
        isVisible={isChequeDatePickerVisible}
        mode="date"
        onConfirm={handleChequeDateConfirm}
        onCancel={hideChequeDatePicker}
        date={chequeDate || new Date()}
      />
    </SafeAreaView>
  );
};

export default PatientRecive;

// STYLES
const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },

  body: {
    paddingHorizontal: 16,
    paddingBottom: 25,
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  patientCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: '#E5EEE8',
  },

  patientName: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 14,
    color: '#000',
  },

  patientSub: {
    fontFamily: 'Poppins-Regular',
    fontSize: 11,
    color: '#777',
    marginTop: 3,
  },

  topSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#93ADA0',
    paddingBottom: 12,
    marginBottom: 12,
  },

  topIcon: {
    width: 22,
    height: 22,
    resizeMode: 'contain',
  },

  sectionTitle: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 14,
    color: '#000',
  },

  itemCount: {
    fontFamily: 'Poppins-Regular',
    fontSize: 13,
    color: '#000',
  },

  itemsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E5EEE8',
  },

  investigationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#EEEEEE',
    gap: 10,
  },

  investigationName: {
    fontFamily: 'Poppins-Regular',
    fontSize: 12,
    color: '#333',
  },

  investigationPrice: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    color: '#000',
  },

  summaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#00A635',
    padding: 14,
    marginBottom: 12,
  },

  summaryIcon: {
    width: 24,
    height: 24,
    resizeMode: 'contain',
  },

  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 15,
    gap: 10,
  },

  summaryLabel: {
    fontFamily: 'Poppins-Regular',
    fontSize: 13,
    color: '#000',
  },

  summaryValue: {
    fontFamily: 'Poppins-Medium',
    fontSize: 13,
    color: '#000',
  },

  dueLabel: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 13,
    color: '#000',
  },

  dueValue: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 15,
    color: '#E00F0F',
  },

  paymentCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#00A635',
    padding: 12,
    marginBottom: 12,
  },

  paymentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#93ADA0',
    paddingBottom: 12,
    marginBottom: 15,
  },

  paymentHeaderIcon: {
    width: 27,
    height: 27,
    resizeMode: 'contain',
  },

  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },

  splitText: {
    fontFamily: 'Poppins-Regular',
    fontSize: 11,
    color: '#888',
  },

  tabsContainer: {
    flexDirection: 'row',
    gap: 8,
    paddingBottom: 5,
  },

  paymentTab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },

  activeTab: {
    backgroundColor: '#00A651',
    borderWidth: 1,
    borderColor: '#00A651',
  },

  inactiveTab: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#00A651',
  },

  paymentTabText: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
  },

  tabContent: {
    marginTop: 15,
  },

  inputRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginTop: 10,
    gap: 8,
  },

  inputLabel: {
    fontFamily: 'Poppins-Regular',
    fontSize: 12,
    color: '#7D7B7B',
  },

  input: {
    flex: 1,
    minWidth: 150,
    height: 48,
    borderWidth: 1,
    borderColor: '#C5C5C5',
    borderRadius: 10,
    paddingHorizontal: 10,
    fontFamily: 'Poppins-Regular',
    fontSize: 12,
    color: '#000',
  },

  verticalInput: {
    marginBottom: 14,
    gap: 7,
  },

  dateInput: {
    height: 48,
    borderWidth: 1,
    borderColor: '#C5C5C5',
    borderRadius: 10,
    paddingHorizontal: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  dateText: {
    fontFamily: 'Poppins-Regular',
    fontSize: 12,
    color: '#777',
  },

  pickerBox: {
    height: 50,
    borderWidth: 1,
    borderColor: '#C5C5C5',
    borderRadius: 10,
    justifyContent: 'center',
  },

  razorpayContent: {
    marginTop: 18,
  },

  razorpayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 18,
  },

  razorpayTitle: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 14,
    color: '#000',
  },

  razorpaySubtitle: {
    fontFamily: 'Poppins-Regular',
    fontSize: 11,
    color: '#777',
  },

  amountCard: {
    backgroundColor: '#F7FBF8',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D9EDE0',
    padding: 14,
  },

  amountInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 55,
    borderWidth: 1,
    borderColor: '#00A651',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 12,
    marginTop: 10,
  },

  rupee: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 21,
    color: '#000',
    marginRight: 8,
  },

  amountInput: {
    flex: 1,
    fontFamily: 'Poppins-SemiBold',
    fontSize: 20,
    color: '#000',
    padding: 0,
  },

  fullAmount: {
    fontFamily: 'Poppins-Medium',
    color: '#00A651',
    fontSize: 12,
    marginTop: 12,
  },

  secureInfo: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 7,
    marginTop: 18,
  },

  secureInfoText: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    color: '#00A651',
  },

  paymentNote: {
    fontFamily: 'Poppins-Regular',
    fontSize: 11,
    color: '#777',
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 12,
  },

  footerSecure: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 13,
  },

  footerSecureText: {
    fontFamily: 'Poppins-Regular',
    fontSize: 11,
    color: '#777',
  },

  successContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },

  successTitle: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 20,
    color: '#000',
    marginTop: 15,
  },

  successAmount: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 30,
    color: '#00A651',
    marginVertical: 12,
  },

  successSubtitle: {
    fontFamily: 'Poppins-Regular',
    fontSize: 13,
    color: '#555',
  },

  paymentReference: {
    fontFamily: 'Poppins-Regular',
    fontSize: 11,
    color: '#777',
    marginTop: 10,
    textAlign: 'center',
  },
});
