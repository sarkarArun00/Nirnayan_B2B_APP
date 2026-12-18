import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Image,
  StyleSheet,
  TextInput,
  Modal,
  ActivityIndicator,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import { Picker } from '@react-native-picker/picker';
import { launchImageLibrary } from 'react-native-image-picker';
import { GlobalStyles } from '../../GlobalStyles';
import ClientService from '../../services/client_service';
import { getSession } from '../../utils/session'; // <-- path to the file that exports getSession
import AlertModal from '../../components/AlertModal'; // <-- path to your AlertModal file
import AsyncStorage from '@react-native-async-storage/async-storage';
// ---- Payment mode ids sent as payment_mode_type_id (cash = 1 confirmed; confirm the rest with backend)
const PAYMENT_MODE_IDS = { cash: 1, upi: 2, card: 3, cheque: 4 };

// Screen opened when every overdue amount is cleared
const HOME_ROUTE = 'AppTabs';

const PAYMENT_TABS = [
  { key: 'cash', label: 'Cash', icon: require('../../../assets/cash2.png') },
  { key: 'upi', label: 'UPI', icon: require('../../../assets/upi.png') },
  {
    key: 'card',
    label: 'Debit/Credit Card',
    icon: require('../../../assets/card5.png'),
  },
  {
    key: 'cheque',
    label: 'Cheque',
    icon: require('../../../assets/cheque.png'),
  },
];

// ---- "Received by" options (switch at the top of the section)
const RECEIVER_TYPES = [
  { key: 'logistics', label: 'Logistics', emptyLabel: 'logistics staff' },
  { key: 'account', label: 'Account', emptyLabel: 'accounts staff' },
];

const pad = n => String(n).padStart(2, '0');
const toApiDate = d =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const formatDue = iso => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${d.getFullYear()}`;
};
const money = n => {
  const v = Number(n) || 0;
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
};

function OverDuePayment({ navigation, route }) {
  // Ids come from navigation params first, otherwise from the logged-in user (see loadUser below)
  const [clientId, setClientId] = useState(route?.params?.clientId ?? null);
  const [centreId, setCentreId] = useState(route?.params?.centreId ?? null);
  const [userReady, setUserReady] = useState(false);
const [receiptCreatedAt, setReceiptCreatedAt] = useState(null);
  // ---------- UI state ----------
  const [activePaymentTab, setActivePaymentTab] = useState('cash');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // ---------- API data ----------
  const [logistics, setLogistics] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [banks, setBanks] = useState([]);
  const [outstanding, setOutstanding] = useState(0);
  const [invoices, setInvoices] = useState([]);

  // Outstanding balance: negative = red, zero/positive = green
  const isNegativeOutstanding = Number(outstanding) < 0;
  const outstandingColor = isNegativeOutstanding ? '#EF6755' : '#20B167';
  const outstandingBackground = isNegativeOutstanding
    ? 'rgba(239,103,85,0.15)'
    : 'rgba(32,177,103,0.15)';
  const [notes, setNotes] = useState([]);
  const [coins, setCoins] = useState([]);

  // ---------- Form state ----------
  const [amount, setAmount] = useState('');
  const [remarks, setRemarks] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [receiverType, setReceiverType] = useState('logistics'); // 'logistics' | 'account'
  const [receivedBy, setReceivedBy] = useState(null);
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState([]);
  const [cashFile, setCashFile] = useState(null);
  const [chequeFile, setChequeFile] = useState(null);

  // ---------- Alert modal ----------
  const [alertConfig, setAlertConfig] = useState({
    visible: false,
    type: 'success',
    message: '',
    onOk: null,
  });
  const showAlert = (type, message, onOk = null) =>
    setAlertConfig({ visible: true, type, message, onOk });
  const closeAlert = () => {
    const { onOk } = alertConfig;
    setAlertConfig(prev => ({ ...prev, visible: false, onOk: null }));
    if (onOk) onOk();
  };

  // ---------- Modals ----------
  const [denominationModal, setDenominationModal] = useState(false);
  const [chequeModal, setChequeModal] = useState(false);

  // ---------- Cheque details ----------
  const [chequeNumber, setChequeNumber] = useState('');
  const [chequeDate, setChequeDate] = useState(null);
  const [bankId, setBankId] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [isDatePickerVisible, setDatePickerVisibility] = useState(false);


  
  // ---------- Resolve the logged-in user's ids from the saved session ----------
  useEffect(() => {
    const loadUser = async () => {
      try {
        const session = await getSession();
        const user = session.userData;
        const sessionClientId =
          user?.clientId ?? user?.client_id ?? user?.id ?? null; // <-- adjust to your userData shape
        setClientId(route?.params?.clientId ?? sessionClientId);
        setCentreId(
          route?.params?.centreId ??
            session.centreId ??
            user?.centreId ??
            user?.centre_id ??
            null,
        );
      } catch (e) {
        // ids stay null -> "client not found" message below
      } finally {
        setUserReady(true);
      }
    };
    loadUser();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- Reset the form when the client changes ----------
  useEffect(() => {
    setAmount('');
    setRemarks('');
    setTransactionId('');
    setSelectedInvoiceIds([]);
    setCashFile(null);
    setChequeFile(null);
    setOutstanding(0);
    setInvoices([]);
    setReceiverType('logistics');
    setReceivedBy(null);
  }, [clientId]);

  // ---------- Load all master data (re-runs every time the screen is focused) ----------
  const loadData = useCallback(async () => {
    if (!clientId) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const [denoRes, bankRes, logRes, accRes, invRes] = await Promise.all([
        ClientService.getDenominations(),
        ClientService.getBanks(),
        centreId
          ? ClientService.getLogisticsByCentre(centreId)
          : Promise.resolve([]),
        // TODO: replace with your real "accounts by centre" API call.
        // A failure here must not break the whole screen, so it falls back to [].
        centreId
          ? Promise.resolve(ClientService.getAccountsByCentre?.(centreId)).catch(
              () => [],
            )
          : Promise.resolve([]),
        ClientService.getClientInvoices(clientId, '1,5'),
      ]);

      const activeDeno = (denoRes || []).filter(
        d => d.status && !d.deleteStatus,
      );
      const build = type =>
        activeDeno
          .filter(d => d.type === type)
          .map(d => ({
            id: d.id,
            label: `₹ ${d.denominationName.trim()}`,
            value: Number(d.denominationName),
            count: 0,
          }))
          .filter(d => !isNaN(d.value))
          .sort((a, b) => b.value - a.value);
      setNotes(build('Note'));
      setCoins(build('Coin'));

      setBanks((bankRes || []).filter(b => b.status && !b.delete_status));

      setLogistics(logRes || []);
      setAccounts(accRes || []);
      setReceivedBy(null); // the user picks from the dropdown

      setOutstanding(invRes?.other_data?.outstanding_balance ?? 0);
      setInvoices([
        ...(invRes?.invoices?.pending || []),
        ...(invRes?.invoices?.old || []),
      ]);
    } catch (e) {
      showAlert('error', 'Could not load payment details. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [clientId, centreId]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  // ---------- Denomination helpers (immutable updates) ----------
  const changeCount = (setList, index, delta) =>
    setList(prev =>
      prev.map((item, i) =>
        i === index
          ? { ...item, count: Math.max(0, item.count + delta) }
          : item,
      ),
    );

  const denominationTotal = useMemo(
    () => [...notes, ...coins].reduce((sum, i) => sum + i.value * i.count, 0),
    [notes, coins],
  );

  // ---------- Invoice selection + auto allocation ----------
  // Tapping an invoice selects/deselects it and fills the Amount field with
  // the total due of all selected invoices. The user can still edit the amount
  // manually afterwards (partial payment) - allocations below handle that.
  const toggleInvoice = id => {
    const next = selectedInvoiceIds.includes(id)
      ? selectedInvoiceIds.filter(x => x !== id)
      : [...selectedInvoiceIds, id];

    setSelectedInvoiceIds(next);

    const total = invoices
      .filter(inv => next.includes(inv.id))
      .reduce((sum, inv) => sum + (Number(inv.due_amount) || 0), 0);

    setAmount(total > 0 ? money(total) : '');
  };

  const allocations = useMemo(() => {
    let remaining = Number(amount) || 0;
    return invoices
      .filter(inv => selectedInvoiceIds.includes(inv.id))
      .map(inv => {
        const alloc = Math.min(Number(inv.due_amount) || 0, remaining);
        remaining -= alloc;
        return { invoice_id: inv.id, amount: alloc };
      })
      .filter(a => a.amount > 0);
  }, [amount, invoices, selectedInvoiceIds]);

  // ---------- Received by (Logistics / Account) ----------
  const receiverList = receiverType === 'logistics' ? logistics : accounts;
  const activeReceiverMeta =
    RECEIVER_TYPES.find(r => r.key === receiverType) || RECEIVER_TYPES[0];

  const switchReceiverType = type => {
    if (type === receiverType) return;
    setReceiverType(type);
    setReceivedBy(null); // ids from the other list are not valid here
  };

  // ---------- File pickers ----------
  const pickFile = async setter => {
    const res = await launchImageLibrary({
      mediaType: 'photo',
      selectionLimit: 1,
    });
    if (res.didCancel || res.errorCode) return;
    const asset = res.assets?.[0];
    if (asset) {
      setter({
        uri: asset.uri,
        name: asset.fileName || `upload_${Date.now()}.jpg`,
        type: asset.type || 'image/jpeg',
      });
    }
  };

  // ---------- Cheque modal ----------
  const handleConfirmDate = date => {
    setChequeDate(date);
    setDatePickerVisibility(false);
  };

  const saveCheque = () => {
    if (!chequeNumber || !chequeDate || !bankId) {
      showAlert('warning', 'Enter cheque number, date and bank.');
      return;
    }
    setChequeModal(false);
  };

  const saveDenominations = () => {
    if (denominationTotal > 0) setAmount(String(denominationTotal));
    setDenominationModal(false);
  };

  // Clears the form after a partial payment so the user can pay the rest
  const resetForm = () => {
    setAmount('');
    setRemarks('');
    setTransactionId('');
    setSelectedInvoiceIds([]);
    setCashFile(null);
    setChequeFile(null);
    setReceivedBy(null);
    setChequeNumber('');
    setChequeDate(null);
    setBankId('');
    setAccountNumber('');
    setNotes(prev => prev.map(n => ({ ...n, count: 0 })));
    setCoins(prev => prev.map(c => ({ ...c, count: 0 })));
  };

  // ---------- Submit ----------
  const handlePay = async () => {
    if (!clientId)
      return showAlert('error', 'Client not found. Please log in again.');
    const received = Number(amount);
    if (!received || received <= 0)
      return showAlert('warning', 'Please enter a valid amount.');

    if (activePaymentTab === 'cash') {
      if (denominationTotal !== received)
        return showAlert(
          'warning',
          `Breakdown total (₹ ${denominationTotal}) must equal the amount (₹ ${received}).`,
        );
      if (!receivedBy)
        return showAlert(
          'warning',
          `Please choose the ${activeReceiverMeta.label.toLowerCase()} who received the cash.`,
        );
    }
    if (activePaymentTab === 'cheque') {
      if (!chequeFile)
        return showAlert('warning', 'Please upload the scanned cheque.');
      if (!chequeNumber || !chequeDate || !bankId)
        return showAlert('warning', 'Please fill in the cheque details.');
      if (!receivedBy)
        return showAlert(
          'warning',
          `Please choose the ${activeReceiverMeta.label.toLowerCase()} who received the cheque.`,
        );
    }

    const isCash = activePaymentTab === 'cash';
    const isCheque = activePaymentTab === 'cheque';
    const isOnline = activePaymentTab === 'upi' || activePaymentTab === 'card';

    const denominations = isCash
      ? [...notes, ...coins]
          .filter(d => d.count > 0)
          .map(d => ({
            denomination_id: d.id,
            count: d.count,
            amount: d.value,
          }))
      : [];

    // Mirrors the Postman request: every key is always sent (empty when not applicable)
    const fd = new FormData();
    fd.append('bank', isCheque ? String(bankId) : '');
    fd.append(
      'cheque_date',
      isCheque && chequeDate ? toApiDate(chequeDate) : '',
    );
    fd.append('cheque_number', isCheque ? chequeNumber : '');
    fd.append('denominations', JSON.stringify(denominations));
    fd.append(
      'invoices',
      JSON.stringify(
        allocations.map(a => ({
          invoice_id: String(a.invoice_id),
          amount: a.amount,
        })),
      ),
    );
    fd.append('remarks', remarks);
    fd.append('received_by', isCash || isCheque ? String(receivedBy) : '');
    // Only needed if the backend must know which list the id came from.
    // Remove this line if the API does not accept it.
    fd.append('received_by_type', isCash || isCheque ? receiverType : '');
    fd.append('received_amount', String(received));
    fd.append('payment_date', toApiDate(new Date()));
    fd.append(
      'payment_mode_type_id',
      String(PAYMENT_MODE_IDS[activePaymentTab]),
    );
    fd.append('client_id', String(clientId));
    fd.append('transection_id', isOnline ? transactionId : ''); // spelling matches the API

    const file = isCash ? cashFile : isCheque ? chequeFile : null;
    if (file) fd.append('file', file); // only when a file exists, never an empty one

    try {
      setSubmitting(true); // spinner stays on the button while we verify
      const res = await ClientService.createPayment(fd);

      if (!res?.success) {
        showAlert('error', res?.message || 'Payment could not be saved.');
        return;
      }
// Store receipt creation date
const createdAt = res?.data?.createdAt || new Date().toISOString();

setReceiptCreatedAt(createdAt);

// Save in session
const session = await getSession();

await AsyncStorage.setItem(
  'receiptCreatedAt',
  createdAt,
);


      const receiptText = res.data?.receiptId
        ? `\nReceipt: ${res.data.receiptId}`
        : '';
      const successMsg = `${res.message || 'Payment saved.'}${receiptText}`;

      // Verify with the overdue API (one retry in case the server is still updating)
      const checkOverdue = async () => {
        const od = await ClientService.getOverdueInvoices(clientId);
        if (!od?.success) return null; // unknown
        return Array.isArray(od.data) ? od.data : [];
      };

      let overdueList = null;
      try {
        overdueList = await checkOverdue();
        if (overdueList && overdueList.length > 0) {
          await new Promise(r => setTimeout(r, 1500));
          overdueList = (await checkOverdue()) ?? overdueList;
        }
      } catch (err) {
        overdueList = null; // network problem -> unknown
      }

      const goHome = () =>
        navigation.reset({ index: 0, routes: [{ name: HOME_ROUTE }] });
      const goLock = () =>
        navigation.reset({
          index: 0,
          routes: [{ name: 'LockAppForOverDuePayment' }],
        });

      // Step 1: always show the success alert first
      showAlert('success', successMsg, () => {
        // Everything cleared -> open the app
        if (overdueList && overdueList.length === 0) {
          goHome();
          return;
        }

        // Step 2: something is still overdue -> show the remaining amount
        if (overdueList) {
          const left = overdueList.reduce(
            (sum, inv) => sum + (Number(inv.due_amount) || 0),
            0,
          );
          const leftText = left > 0 ? `₹ ${money(left)} is` : 'Some amount is';
          // small delay so the first alert finishes closing before the next opens
          setTimeout(() => {
            showAlert(
              'warning',
              `${leftText} still overdue. Please pay the remaining amount to continue.Once the full payment is completed, your updated account balance will be reflected in the Account section within 2 hours. `,
              () => {
                // Step 3: go to the lock screen, which re-checks and lists what is left
                resetForm();
                goLock();
              },
            );
          }, 300);
          return;
        }

        // Could not verify -> the lock screen will check again
        goLock();
      });
    } catch (e) {
      showAlert(
        'error',
        e?.response?.data?.message ||
          e?.message ||
          'Something went wrong. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  // ---------- Reusable pieces ----------
  // NOTE: these are plain render functions (called as {renderX()}) and NOT inner
  // components (<X />). Inner components are re-created on every render, which
  // remounts them and makes TextInputs lose focus after each keystroke.

  const renderReceivedBy = () => (
    <View style={{ marginBottom: 10 }}>
      <View style={styles.recHeader}>
        <Text style={[styles.invTitle, { paddingHorizontal: 0 }]}>
          Received By<Text style={{ color: '#EF6755' }}>*</Text>
        </Text>

        <View style={styles.recSwitch}>
          {RECEIVER_TYPES.map(opt => {
            const active = receiverType === opt.key;
            return (
              <TouchableOpacity
                key={opt.key}
                activeOpacity={0.8}
                onPress={() => switchReceiverType(opt.key)}
                style={[
                  styles.recSwitchBtn,
                  active && styles.recSwitchBtnActive,
                ]}
              >
                <Text
                  style={[
                    styles.recSwitchText,
                    active && styles.recSwitchTextActive,
                  ]}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {receiverList.length === 0 ? (
        <Text style={styles.emptyText}>
          No {activeReceiverMeta.emptyLabel} found for this centre.
        </Text>
      ) : (
        <View style={[GlobalStyles.pickerInput, styles.recPickerWrap]}>
          <Picker
            selectedValue={receivedBy ?? ''}
            onValueChange={value => setReceivedBy(value || null)}
            dropdownIconColor="#000"
            style={{ color: receivedBy ? '#000' : '#C2C2C2' }}
          >
            <Picker.Item
              label={`Select ${activeReceiverMeta.label}`}
              value=""
              color="#C2C2C2"
            />
            {receiverList.map(item => (
              <Picker.Item
                key={item.id}
                label={String(item.employee_name || '').trim()}
                value={item.id}
                color="#000"
              />
            ))}
          </Picker>
        </View>
      )}
    </View>
  );

  const renderRemarks = (marginTop = 0) => (
    <>
      <Text style={[styles.invTitle, { paddingHorizontal: 0, marginTop }]}>
        Remarks
      </Text>
      <View style={{ marginTop: 15 }}>
        <TextInput
          placeholder="Write here"
          placeholderTextColor="#898989"
          style={GlobalStyles.textAreaNew}
          value={remarks}
          onChangeText={setRemarks}
          multiline
        />
      </View>
    </>
  );

  const renderPayButton = label => (
    <TouchableOpacity
      style={[GlobalStyles.applyBtnFullWidth, submitting && { opacity: 0.6 }]}
      onPress={handlePay}
      disabled={submitting}
    >
      {submitting ? (
        <ActivityIndicator color="#fff" />
      ) : (
        <Text style={GlobalStyles.applyBtnTextNew}>{label}</Text>
      )}
    </TouchableOpacity>
  );

  const renderTransactionIdField = () => (
    <View style={{ marginBottom: 20 }}>
      <Text
        style={[styles.invTitle, { paddingHorizontal: 0, marginBottom: 10 }]}
      >
        Transaction ID
      </Text>
      <TextInput
        placeholder="Enter transaction ID"
        placeholderTextColor="#898989"
        style={styles.plainInput}
        value={transactionId}
        onChangeText={setTransactionId}
      />
    </View>
  );

  const renderPaymentContent = () => {
    switch (activePaymentTab) {
      case 'cash':
        return (
          <View>
            <TouchableOpacity
              style={styles.uploadMdlBtn}
              onPress={() => setDenominationModal(true)}
            >
              <View style={styles.uploadMdlLeft}>
                <Image
                  style={styles.uploadMdlBtnIcon}
                  source={require('../../../assets/v2rupee.png')}
                />
                <Text style={styles.uploadMdlBtnText}>
                  {denominationTotal > 0
                    ? `Denomination Breakdown (₹ ${denominationTotal})`
                    : 'Add Denomination Breakdown'}
                </Text>
              </View>
              <View style={styles.uploadMdArrow}>
                <Icon name="chevron-forward" size={17} color="#000" />
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.uploadMdlBtn}
              onPress={() => pickFile(setCashFile)}
            >
              <View style={styles.uploadMdlLeft}>
                <Image
                  style={styles.uploadMdlBtnIcon}
                  source={require('../../../assets/payment-rec.png')}
                />
                <Text style={styles.uploadMdlBtnText} numberOfLines={1}>
                  {cashFile
                    ? cashFile.name
                    : 'Upload Cash Slip / Handover Slip'}
                </Text>
              </View>
              <View style={styles.uploadMdArrow}>
                <Icon name="chevron-forward" size={17} color="#000" />
              </View>
            </TouchableOpacity>

            {renderReceivedBy()}
            {renderRemarks(15)}
            {renderPayButton('Pay Now')}
          </View>
        );

      case 'upi':
      case 'card':
        return (
          <View>
            {renderTransactionIdField()}
            {renderRemarks()}
            {renderPayButton('Proceed')}
          </View>
        );

      case 'cheque':
        return (
          <View>
            <TouchableOpacity
              style={styles.uploadMdlBtn}
              onPress={() => pickFile(setChequeFile)}
            >
              <View style={styles.uploadMdlLeft}>
                <Image
                  style={styles.uploadMdlBtnIcon}
                  source={require('../../../assets/payment-rec.png')}
                />
                <Text style={styles.uploadMdlBtnText} numberOfLines={1}>
                  {chequeFile ? chequeFile.name : 'Upload Scanned Cheque'}
                  {!chequeFile && <Text style={GlobalStyles.regText}>*</Text>}
                </Text>
              </View>
              <View style={styles.uploadMdArrow}>
                <Icon name="chevron-forward" size={17} color="#000" />
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.uploadMdlBtn}
              onPress={() => setChequeModal(true)}
            >
              <View style={styles.uploadMdlLeft}>
                <Image
                  style={styles.uploadMdlBtnIcon}
                  source={require('../../../assets/cheque.png')}
                />
                <Text style={styles.uploadMdlBtnText} numberOfLines={1}>
                  {chequeNumber
                    ? `Cheque No. ${chequeNumber}`
                    : 'Enter Cheque Details'}
                  {!chequeNumber && <Text style={GlobalStyles.regText}>*</Text>}
                </Text>
              </View>
              <View style={styles.uploadMdArrow}>
                <Icon name="chevron-forward" size={17} color="#000" />
              </View>
            </TouchableOpacity>

            {renderReceivedBy()}
            {renderRemarks(15)}
            {renderPayButton('Pay Now')}
          </View>
        );

      default:
        return null;
    }
  };

  const renderDenoRows = (list, setList) =>
    list.map((item, index) => (
      <View key={item.id} style={styles.denoRow}>
        <Text style={styles.denoRowAmount}>{item.label}</Text>
        <View style={styles.counterBox}>
          <TouchableOpacity onPress={() => changeCount(setList, index, -1)}>
            <Text style={styles.counterBtn}>−</Text>
          </TouchableOpacity>
          <Text style={styles.counterValue}>{item.count}</Text>
          <TouchableOpacity onPress={() => changeCount(setList, index, 1)}>
            <Text style={styles.counterBtn}>+</Text>
          </TouchableOpacity>
        </View>
      </View>
    ));

  if (!userReady || loading) {
    return (
      <SafeAreaView
        style={{
          flex: 1,
          backgroundColor: '#FFF',
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <ActivityIndicator size="large" color="#20B167" />
      </SafeAreaView>
    );
  }

  if (!clientId) {
    return (
      <SafeAreaView
        style={{
          flex: 1,
          backgroundColor: '#FFF',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 20,
        }}
      >
        <Text style={styles.emptyText}>
          Client details not found. Please log in again.
        </Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#FFF' }}>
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
            >
              <View style={GlobalStyles.arrowBox}>
                <Image source={require('../../../assets/arrow1.png')} />
              </View>
              <Text style={GlobalStyles.titleText}>Make Payment</Text>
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

        <View>
          {/* Amount */}
          <View style={styles.amtBox}>
            <Text style={styles.amtBoxTitle}>Enter Amount</Text>
            <View style={styles.amtBoxInp}>
              <TextInput
                placeholder="0"
                placeholderTextColor="#000"
                style={styles.amtBoxInput}
                value={amount}
                onChangeText={t => setAmount(t.replace(/[^0-9.]/g, ''))}
                keyboardType="decimal-pad"
                scrollEnabled={false}
                multiline={false}
                numberOfLines={1}
              />
              <Image
                style={styles.amtBoxIcon}
                source={require('../../../assets/patientrecimg4.png')}
              />
            </View>
            <View style={{ justifyContent: 'center', alignItems: 'center' }}>
              <View
                style={[
                  styles.amtBoxOutsBox,
                  { backgroundColor: outstandingBackground },
                ]}
              >
                <Text
                  style={[
                    styles.amtBoxOutstanding,
                    { color: outstandingColor },
                  ]}
                >
                  Outstanding
                </Text>
                <Text
                  style={[
                    styles.amtBoxOutstanding2,
                    { color: outstandingColor },
                  ]}
                >
                  ₹ {money(Math.abs(Number(outstanding) || 0))}
                </Text>
              </View>
            </View>
          </View>

          {/* Invoices */}
          <Text style={styles.invTitle}>Invoice Payments</Text>
          {invoices.length === 0 ? (
            <Text
              style={[
                styles.emptyText,
                { paddingHorizontal: 16, paddingVertical: 12 },
              ]}
            >
              No pending invoices.
            </Text>
          ) : (
            <ScrollView
              horizontal
              contentContainerStyle={styles.invScrollContainer}
              showsHorizontalScrollIndicator={false}
            >
              {invoices.map(inv => {
                const selected = selectedInvoiceIds.includes(inv.id);
                return (
                  <TouchableOpacity
                    key={inv.id}
                    style={[styles.invBox, selected && styles.invBoxSelected]}
                    onPress={() => toggleInvoice(inv.id)}
                    activeOpacity={0.8}
                  >
                    <View style={styles.invBoxLeft}>
                      <Image
                        style={styles.invBoxLeftIcon}
                        source={require('../../../assets/invoice.png')}
                      />
                      <View style={styles.invBoxIn}>
                        <Text style={styles.invBoxId}>{inv.invoice_id}</Text>
                        <Text style={styles.invBoxDate}>
                          Due on {formatDue(inv.due_date)}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.invBoxPrice}>
                      ₹ {money(inv.due_amount)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          {/* Payment method */}
          <View style={{ paddingHorizontal: 16 }}>
            <Text style={[styles.invTitle, { paddingHorizontal: 0 }]}>
              Payment Method
            </Text>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.pmntMethodSec}
            >
              {PAYMENT_TABS.map(item => {
                const active = activePaymentTab === item.key;
                return (
                  <TouchableOpacity
                    key={item.key}
                    style={[styles.pmntOptBoxBtn, active && styles.activeBtn]}
                    onPress={() => setActivePaymentTab(item.key)}
                  >
                    <Image
                      source={item.icon}
                      style={[
                        styles.pmntOptBoxIcon,
                        active && styles.activeIcon,
                      ]}
                    />
                    <Text
                      style={[
                        styles.pmntOptBoxText,
                        active && styles.pmntOptActv,
                      ]}
                    >
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={styles.tabContentWrap}>{renderPaymentContent()}</View>
          </View>
        </View>

        {/* Denomination Breakdown Modal */}
        <Modal
          transparent
          visible={denominationModal}
          animationType="slide"
          onRequestClose={() => setDenominationModal(false)}
        >
          <View style={GlobalStyles.modalOverlay}>
            <View style={GlobalStyles.modalContainer}>
              <TouchableOpacity
                style={GlobalStyles.modalClose}
                onPress={() => setDenominationModal(false)}
              >
                <Text style={GlobalStyles.closeIcon}>✕</Text>
              </TouchableOpacity>
              <Text style={[GlobalStyles.mdlTitle2, { marginBottom: 15 }]}>
                Denomination Breakdown
              </Text>
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={styles.noteHead}>
                  <Image
                    style={styles.noteHeadImg}
                    source={require('../../../assets/v2note.png')}
                  />
                  <Text style={styles.noteHeadTitle}>Note</Text>
                </View>
                {renderDenoRows(notes, setNotes)}

                <View style={styles.noteHead}>
                  <Image
                    style={styles.noteHeadImg}
                    source={require('../../../assets/v2rupee.png')}
                  />
                  <Text style={styles.noteHeadTitle}>Coin</Text>
                </View>
                {renderDenoRows(coins, setCoins)}
              </ScrollView>
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Total Breakdown</Text>
                <Text style={styles.totalValue}>₹ {denominationTotal}</Text>
              </View>
              <TouchableOpacity
                style={GlobalStyles.applyBtnFullWidth}
                onPress={saveDenominations}
              >
                <Text style={GlobalStyles.applyBtnTextNew}>Done</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* Cheque Modal */}
        <Modal
          transparent
          visible={chequeModal}
          animationType="slide"
          onRequestClose={() => setChequeModal(false)}
        >
          <View style={GlobalStyles.modalOverlay}>
            <View style={GlobalStyles.modalContainer}>
              <TouchableOpacity
                style={GlobalStyles.modalClose}
                onPress={() => setChequeModal(false)}
              >
                <Text style={GlobalStyles.closeIcon}>✕</Text>
              </TouchableOpacity>

              <View style={GlobalStyles.inpBox}>
                <Text style={GlobalStyles.label}>Cheque Number</Text>
                <TextInput
                  placeholder="Enter cheque number"
                  placeholderTextColor="#C2C2C2"
                  style={GlobalStyles.inputv2}
                  keyboardType="number-pad"
                  maxLength={10}
                  value={chequeNumber}
                  onChangeText={setChequeNumber}
                />
              </View>

              <View style={GlobalStyles.inpBox}>
                <Text style={GlobalStyles.label}>Cheque Date</Text>
                <TouchableOpacity
                  style={GlobalStyles.inputv2}
                  onPress={() => setDatePickerVisibility(true)}
                >
                  <Text style={GlobalStyles.PlaceholderDateText}>
                    {chequeDate
                      ? chequeDate.toDateString()
                      : 'Select Cheque Date'}
                  </Text>
                  <Image
                    source={require('../../../assets/mdl-calender.png')}
                    style={GlobalStyles.calenderIcon}
                  />
                </TouchableOpacity>
              </View>

              <View style={GlobalStyles.inpBox}>
                <Text style={GlobalStyles.label}>Bank Name</Text>
                <View style={GlobalStyles.pickerInput}>
                  <Picker
                    selectedValue={bankId}
                    onValueChange={value => setBankId(value)}
                    dropdownIconColor="#C2C2C2"
                    style={{ color: bankId ? '#000' : '#C2C2C2' }}
                  >
                    <Picker.Item label="Select Bank" value="" color="#C2C2C2" />
                    {banks.map(b => (
                      <Picker.Item
                        key={b.id}
                        label={b.bank_name.trim()}
                        value={b.id}
                        color="#000"
                      />
                    ))}
                  </Picker>
                </View>
              </View>

              <View style={GlobalStyles.inpBox}>
                <Text style={GlobalStyles.label}>Account Number</Text>
                <TextInput
                  placeholder="Enter account number"
                  placeholderTextColor="#C2C2C2"
                  style={GlobalStyles.inputv2}
                  keyboardType="number-pad"
                  maxLength={12}
                  value={accountNumber}
                  onChangeText={setAccountNumber}
                />
              </View>

              <DateTimePickerModal
                isVisible={isDatePickerVisible}
                mode="date"
                onConfirm={handleConfirmDate}
                onCancel={() => setDatePickerVisibility(false)}
                date={chequeDate || new Date()}
              />

              <TouchableOpacity
                style={GlobalStyles.applyBtnFullWidth}
                onPress={saveCheque}
              >
                <Text style={GlobalStyles.applyBtnTextNew}>Done</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </ScrollView>

      <AlertModal
        visible={alertConfig.visible}
        type={alertConfig.type}
        message={alertConfig.message}
        onClose={closeAlert}
      />
    </SafeAreaView>
  );
}

export default OverDuePayment;

const styles = StyleSheet.create({
  // Amount box
  amtBox: { marginBottom: 15 },
  amtBoxTitle: {
    fontFamily: 'Poppins-Regular',
    fontSize: 16,
    lineHeight: 20,
    color: '#8F8F8F',
    textAlign: 'center',
  },
  amtBoxInp: {
    position: 'relative',
    width: '45%',
    borderBottomWidth: 1,
    borderBottomColor: '#D5D5D5',
    marginBottom: 16,
    alignSelf: 'center',
  },
  amtBoxIcon: {
    position: 'absolute',
    left: 10,
    top: 24,
    width: 20,
    height: 20,
    resizeMode: 'contain',
    tintColor: '#D5D5D5',
  },
  amtBoxInput: {
    fontFamily: 'Poppins-Medium',
    fontSize: 30,
    lineHeight: 32,
    paddingLeft: 40,
    height: 60,
    paddingVertical: 0,
    includeFontPadding: false,
    color: '#000',
  },
  amtBoxOutsBox: {
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  amtBoxOutstanding: {
    fontFamily: 'Poppins-Medium',
    fontSize: 14,
    lineHeight: 18,
  },
  amtBoxOutstanding2: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 20,
    lineHeight: 24,
  },

  // Invoices
  invTitle: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 14,
    lineHeight: 16,
    color: '#4B4B4B',
    paddingHorizontal: 16,
  },
  invScrollContainer: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  invBox: {
    width: 310,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    shadowColor: '#8D8D8D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.17,
    shadowRadius: 16,
    elevation: 8,
    paddingVertical: 18,
    paddingHorizontal: 10,
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  invBoxSelected: { borderColor: '#20B167', backgroundColor: '#F0FDF6' },
  invBoxLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  invBoxLeftIcon: { width: 25, height: 25, resizeMode: 'contain' },
  invBoxIn: { paddingLeft: 5 },
  invBoxId: {
    fontFamily: 'Poppins-Medium',
    fontSize: 14,
    lineHeight: 17,
    color: '#948D7A',
  },
  invBoxDate: {
    fontFamily: 'Poppins-Regular',
    fontSize: 12,
    lineHeight: 15,
    color: '#9F9F9F',
  },
  invBoxPrice: {
    fontFamily: 'Poppins-Medium',
    fontSize: 14,
    lineHeight: 17,
    color: '#EF6755',
  },

  // Payment method
  pmntMethodSec: { flexDirection: 'row', gap: 10, marginVertical: 15 },
  pmntOptBoxBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#20B167',
    borderRadius: 10,
    padding: 8,
  },
  activeBtn: { backgroundColor: '#20B167' },
  pmntOptBoxIcon: {
    width: 30,
    height: 30,
    resizeMode: 'contain',
    tintColor: '#20B167',
  },
  activeIcon: { tintColor: '#fff' },
  pmntOptBoxText: {
    fontFamily: 'Poppins-Medium',
    fontSize: 14,
    lineHeight: 18,
    color: '#000',
  },
  pmntOptActv: { color: '#fff' },
  tabContentWrap: { paddingBottom: 30 },

  uploadMdlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#EEEEEE',
    borderRadius: 5,
    paddingVertical: 14,
    paddingHorizontal: 10,
    marginBottom: 20,
  },
  uploadMdlLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  uploadMdlBtnIcon: { width: 24, height: 24, resizeMode: 'contain' },
  uploadMdlBtnText: {
    fontFamily: 'Poppins-Regular',
    fontSize: 12,
    lineHeight: 14,
    color: '#000',
    flex: 1,
    paddingLeft: 10,
  },
  uploadMdArrow: {
    width: 25,
    height: 25,
    borderRadius: 12,
    backgroundColor: '#F5F5F5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  plainInput: {
    borderWidth: 1,
    borderColor: '#EEEEEE',
    borderRadius: 5,
    paddingHorizontal: 12,
    height: 46,
    fontFamily: 'Poppins-Regular',
    fontSize: 13,
    color: '#000',
  },
  emptyText: { fontFamily: 'Poppins-Regular', fontSize: 12, color: '#8F8F8F' },

  // Received by (Logistics / Account switch + dropdown)
  recHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  recSwitch: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: '#20B167',
    borderRadius: 20,
    overflow: 'hidden',
  },
  recSwitchBtn: { paddingVertical: 6, paddingHorizontal: 14 },
  recSwitchBtnActive: { backgroundColor: '#20B167' },
  recSwitchText: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    lineHeight: 16,
    color: '#20B167',
  },
  recSwitchTextActive: { color: '#fff' },
  recPickerWrap: { borderRadius: 25 },

  // Denomination modal
  noteHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  noteHeadImg: { width: 22, height: 22, resizeMode: 'contain' },
  noteHeadTitle: {
    fontFamily: 'Poppins-Medium',
    fontSize: 14,
    lineHeight: 18,
    color: '#000',
  },
  denoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 15,
  },
  denoRowAmount: {
    fontFamily: 'Poppins-Medium',
    fontSize: 14,
    lineHeight: 18,
    color: '#000',
  },
  counterBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#C5C5C5',
    borderRadius: 4,
    width: 90,
  },
  counterBtn: { padding: 10, color: '#000' },
  counterValue: { fontFamily: 'Poppins-Medium', fontSize: 13, color: '#000' },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#D7D7D7',
    paddingTop: 15,
    paddingBottom: 5,
  },
  totalLabel: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 12,
    lineHeight: 16,
    color: '#4B4B4B',
  },
  totalValue: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 12,
    lineHeight: 15,
    color: '#000',
  },
});