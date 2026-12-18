import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View,
  Text,
  SafeAreaView,
  ScrollView,
  ImageBackground,
  TouchableOpacity,
  Image,
  TextInput,
  StyleSheet,
  Modal,
  ActivityIndicator,
  RefreshControl,
  Animated,
  Easing,
  Platform,
  BackHandler,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { GlobalStyles } from '../../GlobalStyles';
import Ionicons from 'react-native-vector-icons/Ionicons';
import LinearGradient from 'react-native-linear-gradient';
import { Picker } from '@react-native-picker/picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DateTimePicker from '@react-native-community/datetimepicker';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import RazorpayCheckout from 'react-native-razorpay';
import { calculateOverdueDays, formatDueDate } from '../../utils/dateHelpers';
import ClientServices from '../../services/client_service';

// PUBLIC key id only. Never put the key SECRET in the app.
const RAZORPAY_KEY_ID = 'rzp_test_JOVdiPnCOhnUlR';

const BANKS = [
  { label: 'State Bank of India (SBI)', value: 'sbi' },
  { label: 'HDFC Bank', value: 'hdfc' },
  { label: 'ICICI Bank', value: 'icici' },
  { label: 'Axis Bank', value: 'axis' },
  { label: 'Punjab National Bank (PNB)', value: 'pnb' },
  { label: 'Bank of Baroda (BOB)', value: 'bob' },
  { label: 'Canara Bank', value: 'canara' },
  { label: 'Kotak Mahindra Bank', value: 'kotak' },
  { label: 'Union Bank of India', value: 'union' },
  { label: 'IDBI Bank', value: 'idbi' },
  { label: 'Yes Bank', value: 'yes' },
  { label: 'IndusInd Bank', value: 'indusind' },
];

const PAY_TABS = [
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

const EMPTY_PAY_FORM = {
  discount: '',
  collection: '',
  amount: '',
  chequeNo: '',
};

// ---------- helpers (plain functions only, NO hooks here) ----------
const pad = n => String(n).padStart(2, '0');
const toYMD = d =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// 'YYYY-MM-DD' -> local Date (no timezone shift)
const ymdToDate = s => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
// shift a 'YYYY-MM-DD' string by n days
const shiftYMD = (s, n) => {
  const d = ymdToDate(s);
  d.setDate(d.getDate() + n);
  return toYMD(d);
};
// number of days in the range, both ends included
const daysBetween = (a, b) =>
  Math.round((ymdToDate(b) - ymdToDate(a)) / 86400000) + 1;

const formatAmount = v =>
  Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

// returns null when the keystroke should be rejected
const cleanAmount = t => {
  const c = t.replace(/[^0-9.]/g, '');
  return /^\d*\.?\d{0,2}$/.test(c) ? c : null;
};

const formatDate = iso =>
  iso
    ? new Date(iso).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

const getStatus = flag => {
  if (flag === 'PAID') return 'Paid';
  if (flag === 'PARTIAL') return 'Partial';
  if (flag === 'ADVANCE') return 'Advance';
  return 'Due'; // UNPAID / anything else
};

const getPartnerStatus = s => {
  const v = String(s || '').toUpperCase();
  if (v === 'PAID') return 'Paid';
  if (v === 'ADVANCE') return 'Advance';
  return 'Due';
};

const fmtField = d => (d ? d.toLocaleDateString('en-GB') : 'Select date');
const fmtChip = d =>
  d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

// ₹2.84L / ₹1.20Cr style, plain number below 1 lakh
const formatCompact = v => {
  const n = Number(v || 0);
  if (Math.abs(n) >= 1e7) return `₹${(n / 1e7).toFixed(2)}Cr`;
  if (Math.abs(n) >= 1e5) return `₹${(n / 1e5).toFixed(2)}L`;
  return `₹${formatAmount(n)}`;
};

// % change between two numbers; null if there's no previous value to compare
const pctChange = (curr, prev) => {
  const p = Number(prev);
  if (!p) return null;
  return ((Number(curr) - p) / p) * 100;
};
// Silver button with a shine that sweeps across every 1 second
const ShinyPayButton = ({ onPress, title = 'Pay Now' }) => {
  const [btnWidth, setBtnWidth] = useState(0);
  const shine = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(shine, {
        toValue: 1,
        duration: 2200,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [shine]);

  const translateX = shine.interpolate({
    inputRange: [0, 1],
    outputRange: [-80, btnWidth + 80],
  });

  return (
    <TouchableOpacity
      style={styles.creditSumPayBtn}
      onPress={onPress}
      onLayout={e => setBtnWidth(e.nativeEvent.layout.width)}
      activeOpacity={0.8}
    >
      <Text style={styles.creditSumPayBtnText}>{title}</Text>

      <Animated.View
        pointerEvents="none"
        style={[
          styles.creditSumShine,
          { transform: [{ translateX }, { skewX: '-20deg' }] },
        ]}
      >
        <LinearGradient
          colors={[
            'rgba(255,255,255,0)',
            'rgba(255,255,255,0.85)',
            'rgba(255,255,255,0)',
          ]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </TouchableOpacity>
  );
};
// One reusable card
const SummaryCard = ({
  bg,
  borderColor,
  iconBg,
  icon,
  title,
  value,
  percent = null,
  label = 'from Yesterday',
}) => {
  const down = percent !== null && percent < 0;
  const color = down ? '#FF4848' : '#00A635';
  return (
    <View style={[styles.busiRevCardInn, { borderColor }]}>
      <ImageBackground source={bg} style={styles.busiRevCard}>
        {percent !== null && (
          <View style={styles.busiRevCardRevinue}>
            <Ionicons
              name={down ? 'trending-down' : 'trending-up'}
              size={18}
              color={color}
            />
            <Text style={[styles.busiRevCardRevinueText, { color }]}>
              {Math.abs(percent).toFixed(1)}%
            </Text>
          </View>
        )}
        <View style={[styles.busiRevIconBox, { backgroundColor: iconBg }]}>
          {icon}
        </View>
        <Text style={styles.busiRevTitle}>{title}</Text>
        <Text style={styles.busiRevNumber}>{value}</Text>
        <Text style={styles.busiRevLabel}>{label}</Text>
      </ImageBackground>
    </View>
  );
};

function Accounts({ navigation, route }) {
  const [filterModal, setFilterModal] = useState(false);
  const [activeTab, setActiveTab] = useState('patient');
  const [reciveAmount, setReciveAmount] = useState(false);
  const [paymentTypeMdl, setPaymentTypeMdl] = useState(false);

  // ---------- Partner modes on the same screen ----------
  // receiveMode = "Partner Received Amount" (only Receive Amount button)
  // ledgerMode  = "View Ledger" (only ledger icon button)
  const [receiveMode, setReceiveMode] = useState(false);
  const [ledgerMode, setLedgerMode] = useState(false);
  const partnerMode = receiveMode || ledgerMode;

  const openReceiveMode = () => {
    setLedgerMode(false);
    setReceiveMode(true);
    setActiveTab('partner'); // useFocusEffect below fetches partners automatically
  };

  const openLedgerMode = () => {
    setReceiveMode(false);
    setLedgerMode(true);
    setActiveTab('partner');
  };

  const closePartnerMode = () => {
    setReceiveMode(false);
    setLedgerMode(false);
    setActiveTab('patient');
  };

  const handleBack = () => {
    if (partnerMode) closePartnerMode();
    else navigation.goBack();
  };

  // Android hardware back button: leave partner mode first
  useEffect(() => {
    if (!partnerMode) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setReceiveMode(false);
      setLedgerMode(false);
      setActiveTab('patient');
      return true;
    });
    return () => sub.remove();
  }, [partnerMode]);

  // ---------- Credit summary ----------
  const [outstandingBalance, setOutstandingBalance] = useState(0);
  const [overDueDays, setOverDueDays] = useState(0);
  const [pendingInvoiceCount, setPendingInvoiceCount] = useState(0);
  const [dueDateDisplay, setDueDateDisplay] = useState('--');

  // ---------- Filter (draft values are Date objects, default = today) ----------
  const [fromDate, setFromDate] = useState(() => new Date());
  const [toDate, setToDate] = useState(() => new Date());
  const [picker, setPicker] = useState(null); // 'from' | 'to' | null
  const [appliedRange, setAppliedRange] = useState(null); // { from, to } strings

  // The range used by EVERYTHING on the screen. Default = today.
  const todayStr = toYMD(new Date());
  const fromStr = appliedRange?.from ?? todayStr;
  const toStr = appliedRange?.to ?? todayStr;

  const onDateChange = (event, selected) => {
    if (Platform.OS === 'android') setPicker(null);
    if (event?.type === 'dismissed' || !selected) return;
    if (picker === 'from') setFromDate(selected);
    else if (picker === 'to') setToDate(selected);
  };

  // open the filter with the draft set to what is currently applied
  const openFilter = () => {
    setFromDate(ymdToDate(fromStr));
    setToDate(ymdToDate(toStr));
    setPicker(null);
    setFilterModal(true);
  };

  const clearFilters = () => {
    setFromDate(new Date());
    setToDate(new Date());
    setAppliedRange(null); // back to today
  };

  const applyFilter = () => {
    if (!fromDate || !toDate || fromDate > toDate) return;
    setAppliedRange({ from: toYMD(fromDate), to: toYMD(toDate) });
    setPicker(null);
    setFilterModal(false);
  };

  // ---------- Credit summary fetch ----------
  const fetchOutstandingBalance = useCallback(async () => {
    try {
      const clientId = await AsyncStorage.getItem('user_id');
      const balance = await ClientServices.getAllInvoices(clientId);

      const pendingInvoices = balance?.invoices?.pending ?? [];
      const dueDate = pendingInvoices[0]?.due_date;

      setOutstandingBalance(balance?.other_data?.outstanding_balance ?? 0);
      setOverDueDays(calculateOverdueDays(dueDate));
      setPendingInvoiceCount(pendingInvoices.length);
      setDueDateDisplay(formatDueDate(dueDate));
    } catch (e) {
      console.log('Fetch outstanding balance error:', e);
    }
  }, []);

  const creditBalance = Number(outstandingBalance) || 0;
  const isOverdue = overDueDays > 0;

  // ---------- Patient list ----------
  const [patientList, setPatientList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);

  const fetchRegistrations = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      setError(null);
      const res = await ClientServices.getAllB2BRegistration();
      setPatientList(Array.isArray(res) ? res : res?.data ?? []);
    } catch (e) {
      setError('Failed to load patients');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  // patient list follows the same range as everything else
  const visiblePatients = patientList.filter(i => {
    const d = toYMD(new Date(i.createdAt));
    return d >= fromStr && d <= toStr;
  });

  // ---------- Business overview cards (follow the filter) ----------
  const [topPartners, setTopPartners] = useState([]);
  const [prevPartners, setPrevPartners] = useState([]); // previous period

  const fetchBusinessSummary = useCallback(async () => {
    try {
      // previous period = same number of days directly before the selected range
      const span = daysBetween(fromStr, toStr);
      const prevTo = shiftYMD(fromStr, -1);
      const prevFrom = shiftYMD(prevTo, -(span - 1));

      const [top, prev] = await Promise.all([
        ClientServices.getTopPerformingPartners({
          from: fromStr,
          to: toStr,
          limit: '1000',
        }),
        ClientServices.getTopPerformingPartners({
          from: prevFrom,
          to: prevTo,
          limit: '1000',
        }),
      ]);

      setTopPartners(Array.isArray(top?.data) ? top.data : []);
      setPrevPartners(Array.isArray(prev?.data) ? prev.data : []);
    } catch (e) {
      console.log('Fetch business summary error:', e);
    }
  }, [fromStr, toStr]);

  const sumOf = (list, key) =>
    list.reduce((s, p) => s + (Number(p[key]) || 0), 0);

  const totalPatients = sumOf(topPartners, 'totalPatients');
  const totalBusiness = sumOf(topPartners, 'totalBusiness');
  const partnerBusiness = sumOf(topPartners, 'partnerBusiness');
  const netProfit = sumOf(topPartners, 'netProfit');

  const patientsPct = pctChange(
    totalPatients,
    sumOf(prevPartners, 'totalPatients'),
  );
  const revenuePct = pctChange(
    totalBusiness,
    sumOf(prevPartners, 'totalBusiness'),
  );
  const partnerBusinessPct = pctChange(
    partnerBusiness,
    sumOf(prevPartners, 'partnerBusiness'),
  );
  const profitPct = pctChange(netProfit, sumOf(prevPartners, 'netProfit'));

  // ---------- Partner list ----------
  const [partnerList, setPartnerList] = useState([]);
  const [partnerLoading, setPartnerLoading] = useState(false);
  const [partnerError, setPartnerError] = useState(null);
  const [selectedPartner, setSelectedPartner] = useState(null);

  const fetchPartners = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setPartnerLoading(true);
        setPartnerError(null);
        const res = await ClientServices.getPartnerRegistrations({
          fromDate: fromStr,
          toDate: toStr,
        });
        setPartnerList(Array.isArray(res) ? res : res?.data ?? []);
      } catch (e) {
        setPartnerError('Failed to load partners');
      } finally {
        if (!silent) setPartnerLoading(false);
      }
    },
    [fromStr, toStr],
  );

  // ---------- Pull to refresh (declared AFTER the fetch functions) ----------
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        fetchOutstandingBalance(),
        fetchRegistrations(true),
        fetchBusinessSummary(),
        fetchPartners(true),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [
    fetchOutstandingBalance,
    fetchRegistrations,
    fetchBusinessSummary,
    fetchPartners,
  ]);

  // ---------- Partner payment modal state ----------
  const [activePaymentTab, setActivePaymentTab] = useState('cash');
  const [payForm, setPayForm] = useState(EMPTY_PAY_FORM);
  const [bankName, setBankName] = useState('');
  const [chequeDate, setChequeDate] = useState(null);
  const [chequePickerOpen, setChequePickerOpen] = useState(false);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState('');
  const [partnerDue, setPartnerDue] = useState(null);
  const [dueLoading, setDueLoading] = useState(false);
  const [dueError, setDueError] = useState('');
  const dueReqId = useRef(0); // ignore stale responses if the user closes or reopens quickly
  const setPayField = (key, value) => setPayForm(f => ({ ...f, [key]: value }));

  const setPayAmountField = (key, text) => {
    const c = cleanAmount(text);
    if (c !== null) setPayField(key, c);
  };

  const fetchPartnerDue = useCallback(async partnerId => {
    const reqId = ++dueReqId.current;
    try {
      setDueLoading(true);
      setDueError('');
      setPartnerDue(null);
      const data = await ClientServices.getPartnerDue(partnerId);
      if (reqId !== dueReqId.current) return; // modal was closed or reopened
      setPartnerDue(data);
    } catch (e) {
      if (reqId !== dueReqId.current) return;
      setDueError('Could not load due amount. Tap to retry.');
    } finally {
      if (reqId === dueReqId.current) setDueLoading(false);
    }
  }, []);

  // open the modal with a clean form
  const openPayModal = partner => {
    setSelectedPartner(partner);
    setActivePaymentTab('cash');
    setPayForm(EMPTY_PAY_FORM);
    setBankName('');
    setChequeDate(null);
    setPayError('');
    setPaying(false);
    setPaymentTypeMdl(true);
    fetchPartnerDue(partner.partnerId);
  };

  const closePayModal = () => {
    if (paying) return;
    dueReqId.current++; // invalidate any in-flight request
    setPaymentTypeMdl(false);
    setSelectedPartner(null);
    setPartnerDue(null);
    setDueError('');
    setDueLoading(false);
  };

  // ---------- Pay button is active only when canPay is true ----------
  const payAmount = Number(payForm.amount);
  // fresh value from the due API (not the list's stale `payable`)
  const partnerPayable =
    partnerDue?.dueType === 'DUE' ? Number(partnerDue.balanceAmount) || 0 : 0;
  const amountOk = payAmount > 0 && payAmount <= partnerPayable;
  const chequeOk =
    payForm.chequeNo.trim().length > 0 && !!chequeDate && !!bankName;
  const canPay =
    !paying &&
    !dueLoading &&
    !!partnerDue &&
    amountOk &&
    (activePaymentTab !== 'cheque' || chequeOk);

  const handlePartnerPay = async () => {
    if (!canPay || !selectedPartner) return;
    let razorpayPaymentId = null;

    try {
      setPaying(true);
      setPayError('');

      const createdBy = await AsyncStorage.getItem('user_id');
      const base = {
        partner_id: Number(selectedPartner.partnerId),
        amount: payAmount,
        created_by: String(createdBy),
      };

      let payload;

      if (activePaymentTab === 'upi' || activePaymentTab === 'card') {
        // Online: open Razorpay first, then record in LIMS
        const result = await RazorpayCheckout.open({
          key: RAZORPAY_KEY_ID,
          amount: Math.round(payAmount * 100), // paise
          currency: 'INR',
          name: 'Nirnayan Healthcare',
          description: `Partner payment - ${selectedPartner.partnerName}`,
          prefill: { name: selectedPartner.partnerName },
          theme: { color: '#00A651' },
        });
        razorpayPaymentId = result.razorpay_payment_id;

        const isUpi = activePaymentTab === 'upi';
        payload = {
          ...base,
          mode: isUpi ? 'UPI' : 'CARD',
          ...(isUpi ? { utr: razorpayPaymentId } : { trn: razorpayPaymentId }),
          remarks: `Razorpay ${razorpayPaymentId}`,
        };
      } else if (activePaymentTab === 'cash') {
        // Offline: money already collected, just record it
        payload = { ...base, mode: 'CASH', remarks: 'Cash received' };
      } else {
        payload = {
          ...base,
          mode: 'CHEQUE',
          cheque_no: payForm.chequeNo.trim(),
          cheque_date: toYMD(chequeDate),
          bank_name: BANKS.find(b => b.value === bankName)?.label ?? bankName,
          remarks: 'Cheque received',
        };
      }

      const res = await ClientServices.receivePartnerPayment(payload);
      if (!res?.success) {
        throw new Error(res?.message || 'LIMS did not record the payment.');
      }

      // success
      setPaying(false);
      setPaymentTypeMdl(false);
      setSelectedPartner(null);
      setPartnerDue(null);
      onRefresh();
    } catch (e) {
      let msg = e?.description || e?.message || 'Payment failed. Try again.';
      if (e?.code === 0) msg = 'Payment cancelled. You have not been charged.';
      if (razorpayPaymentId) {
        // money was taken but LIMS failed: the user must be able to quote this id
        msg = `Payment ${razorpayPaymentId} was taken but not recorded. Contact support with this ID.`;
      }
      setPayError(msg);
      setPaying(false);
    }
  };

  // ---------- Load data on first open AND every time the screen is focused ----------
  useFocusEffect(
    useCallback(() => {
      fetchOutstandingBalance();
      fetchRegistrations();
    }, [fetchOutstandingBalance, fetchRegistrations]),
  );

  // summary cards: refetch when the screen focuses or the date range changes
  useFocusEffect(
    useCallback(() => {
      fetchBusinessSummary();
    }, [fetchBusinessSummary]),
  );

  // partners: when Partner tab is opened, date range changes, or screen refocuses
  useFocusEffect(
    useCallback(() => {
      if (activeTab === 'partner') {
        fetchPartners();
      }
    }, [activeTab, fetchPartners]),
  );

  const renderTrend = (percent, isDown = false) => {
    const color = isDown ? '#FF4848' : '#00A651';
    return (
      <View style={styles.partDtTrendBox}>
        <Ionicons
          name={isDown ? 'trending-down' : 'trending-up'}
          size={15}
          color={color}
        />
        <Text style={[styles.partDtTrendText, isDown && { color: '#FF4848' }]}>
          {Number(percent || 0)}%
        </Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#FFF' }}>
      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={['#00A651']} // Android spinner color
            tintColor="#00A651" // iOS spinner color
          />
        }
      >
        {/* Header BG */}
        <LinearGradient
          colors={['#d0eede', 'transparent']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={GlobalStyles.background}
        >
          <View style={GlobalStyles.flexdv}>
            <TouchableOpacity
              style={GlobalStyles.leftArrow}
              onPress={handleBack}
            >
              <View style={GlobalStyles.arrowBox}>
                <Image source={require('../../../assets/arrow1.png')} />
              </View>
              <Text style={GlobalStyles.titleText}>
                {receiveMode
                  ? 'Partner Received Amount'
                  : ledgerMode
                  ? 'Partner View Ledger'
                  : 'Business Overview'}
              </Text>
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

        {/* Search */}
        <View style={GlobalStyles.searchContainer}>
          <View style={GlobalStyles.searchBox}>
            <Ionicons
              name="search"
              size={20}
              color="#aaa"
              style={GlobalStyles.searchIcon}
            />
            <TextInput
              placeholder="Search"
              placeholderTextColor="#999"
              style={GlobalStyles.searchinput}
            />
          </View>

          <TouchableOpacity
            style={GlobalStyles.filterButton}
            onPress={openFilter}
          >
            <Ionicons name="options-outline" size={24} color="#fff" />
          </TouchableOpacity>
        </View>

        {!partnerMode && (
        <>
        {/* Top cards */}
        <View style={styles.busiRevCardMain}>
          <SummaryCard
            bg={require('../../../assets/bsns-ov1.png')}
            borderColor="#FAF7D2"
            iconBg="#F8F3C3"
            icon={
              <Image
                source={require('../../../assets/bsns-ov-icn1.png')}
                style={styles.busiRevIcon}
              />
            }
            title="Total Patients"
            value={String(totalPatients)}
            percent={patientsPct}
            label="vs previous period"
          />
          <SummaryCard
            bg={require('../../../assets/bsns-ov2.png')}
            borderColor="#C9EBC5"
            iconBg="#A3D49D"
            icon={
              <Image
                source={require('../../../assets/bsns-ov-icn2.png')}
                style={styles.busiRevIcon}
              />
            }
            title="Total Business"
            value={formatCompact(totalBusiness)}
            percent={revenuePct}
            label="vs previous period"
          />
          <SummaryCard
            bg={require('../../../assets/bsns-ov3.png')}
            borderColor="#D0FAFF"
            iconBg="#D0F5F8"
            icon={<Ionicons name="trending-up" size={20} color="#003338" />}
            title="Business from Partner"
            value={formatCompact(partnerBusiness)}
            percent={partnerBusinessPct}
            label="vs previous period"
          />
          <SummaryCard
            bg={require('../../../assets/bsns-ov4.png')}
            borderColor="#CEF6EF"
            iconBg="#B3EDE1"
            icon={
              <Image
                source={require('../../../assets/bsns-ov-icn4.png')}
                style={styles.busiRevIcon}
              />
            }
            title="Estimated Profit"
            value={formatCompact(netProfit)}
            percent={profitPct}
            label="vs previous period"
          />
        </View>

        {/* Credit Summary */}
        <LinearGradient
          colors={['#FFEAE4', '#FBB8B8']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.creditSumGradientBox}
        >
          <Text style={styles.creditSumTitle}>Credit Summary</Text>

          <View style={styles.creditSumRowBetween}>
            <View style={styles.creditSumLeftBox}>
              <View style={styles.creditSumIconWrapper}>
                <View style={styles.creditSumIconBox}>
                  <Image
                    source={require('../../../assets/uicard.png')}
                    style={styles.creditSumIcon}
                  />
                </View>
                <Text style={styles.creditSumAmount}>
                  ₹{Math.abs(creditBalance).toLocaleString('en-IN')}
                </Text>
              </View>
              <Text style={styles.creditSumSubText}>
                Total Outstanding Payment
              </Text>
            </View>

            <View style={styles.creditSumRightBox}>
              <Text
                style={[
                  styles.creditSumCreditDays,
                  { color: isOverdue ? '#C71E1E' : '#00A651' },
                ]}
              >
                {isOverdue ? `${overDueDays} days overdue` : 'No overdue days'}
              </Text>
              <ShinyPayButton onPress={() => navigation.navigate('MakePayment')} />
            </View>
          </View>

          {/* Footer */}
          {/* <View style={styles.creditSumFooter}>
            <View style={styles.creditSumPendingRow}>
              <View style={styles.creditSumCountCircle}>
                <Text
                  style={[
                    styles.creditSumCountText,
                    { color: pendingInvoiceCount > 0 ? '#C71E1E' : '#171717' },
                  ]}
                >
                  {pendingInvoiceCount}
                </Text>
              </View>
              <Text style={styles.creditSumFooterText}>Pending Invoice</Text>
            </View>
            <Text style={styles.creditSumFooterText}>
              Due Date {dueDateDisplay}
            </Text>
          </View> */}
        </LinearGradient>

        {/* Quick Actions */}
        <View style={styles.quickActionsContainer}>
          <Text style={styles.quickActionsTitle}>Quick Actions</Text>
          <View style={styles.quickActionsRow}>
            <TouchableOpacity
              style={styles.quickActionCard}
              onPress={openReceiveMode}
            >
              <View style={styles.quickActionIconPink}>
                <Image
                  source={require('../../../assets/recamounticoon.png')}
                  style={styles.quickActionIcon}
                />
              </View>
              <Text style={styles.quickActionLabel} numberOfLines={2}>
                Received Amount
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.quickActionCard}
              onPress={openLedgerMode}
            >
              <View style={styles.quickActionIconBlue}> 
                <Image
                  source={require('../../../assets/settlementicon.png')}
                  style={styles.quickActionIcon}
                />
              </View>
              <Text style={styles.quickActionLabel}>View Ledger</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Tabs */}
        <View style={styles.tabHeader}>
          <TouchableOpacity
            style={styles.tabButton}
            onPress={() => setActiveTab('patient')}
          >
            <Text
              style={[
                styles.tabText,
                activeTab === 'patient' && styles.tabTextActive,
              ]}
            >
              Patient Details
            </Text>
            {activeTab === 'patient' && <View style={styles.activeLine} />}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.tabButton}
            onPress={() => setActiveTab('partner')}
          >
            <Text
              style={[
                styles.tabText,
                activeTab === 'partner' && styles.tabTextActive,
              ]}
            >
              Partner Details
            </Text>
            {activeTab === 'partner' && <View style={styles.activeLine} />}
          </TouchableOpacity>
        </View>

        </>
        )}

        {/* PATIENT TAB */}
        {activeTab === 'patient' && (
          <View>
            {loading && (
              <ActivityIndicator
                style={{ marginVertical: 20 }}
                color="#00A651"
              />
            )}

            {!loading && error && (
              <TouchableOpacity onPress={() => fetchRegistrations()}>
                <Text style={styles.stateText}>{error} — tap to retry</Text>
              </TouchableOpacity>
            )}

            {!loading && !error && visiblePatients.length === 0 && (
              <Text style={styles.stateText}>No records found</Text>
            )}

            {!loading &&
              visiblePatients.map(item => {
                const status = getStatus(item.payment_status_flag);
                return (
                  <TouchableOpacity
                    key={item.id}
                    style={styles.patientCard}
                    onPress={() => {
                      setSelectedItem(item);
                      setReciveAmount(true);
                    }}
                  >
                    <View style={styles.userIcon}>
                      <Image
                        source={require('../../../assets/user2.png')}
                        style={styles.userIconImg}
                      />
                    </View>
                    <View style={styles.rightMainDetail}>
                      <View style={styles.leftContent}>
                        <Text style={styles.pName}>
                          {item.patient?.patient_name?.trim()}
                        </Text>
                        <Text style={styles.pCode}>{item.investigationId}</Text>
                      </View>
                      <View style={styles.rightContent}>
                        <Text style={styles.amount}>
                          ₹ {formatAmount(item.net_amount)}
                        </Text>
                        <View
                          style={[
                            styles.statusPill,
                            status === 'Paid' && styles.statusPaid,
                            status === 'Partial' && styles.statusPartial,
                            status === 'Due' && styles.statusDue,
                            status === 'Advance' && styles.statusPartial,
                          ]}
                        >
                          <Text
                            style={[
                              styles.statusText,
                              status === 'Paid' && styles.statusTextPaid,
                              status === 'Partial' && styles.statusTextPartial,
                              status === 'Due' && styles.statusTextDue,
                              status === 'Advance' && styles.statusTextPartial,
                            ]}
                          >
                            {status}
                          </Text>
                        </View>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}
          </View>
        )}

        {/* PARTNER TAB */}
        {activeTab === 'partner' && (
          <View>
            {partnerLoading && (
              <ActivityIndicator
                style={{ marginVertical: 20 }}
                color="#00A651"
              />
            )}

            {!partnerLoading && partnerError && (
              <TouchableOpacity onPress={() => fetchPartners()}>
                <Text style={styles.stateText}>
                  {partnerError} — tap to retry
                </Text>
              </TouchableOpacity>
            )}

            {!partnerLoading && !partnerError && partnerList.length === 0 && (
              <Text style={styles.stateText}>No partners found</Text>
            )}

            {!partnerLoading &&
              partnerList.map(p => {
                const pStatus = getPartnerStatus(p.status);
                const profitDown = Number(p.profit) < 0;
                const canReceive = pStatus === 'Due' && Number(p.payable) > 0;

                return (
                  <View key={p.partnerId} style={styles.partDtMain}>
                    <TouchableOpacity
                      style={styles.partDtCard}
                      onPress={() =>
                        navigation.navigate('BusinessOverview', {
                          partnerId: p.partnerId,
                          partnerName: p.partnerName,
                          fromDate: fromStr,
                          toDate: toStr,
                        })
                      }
                    >
                      {/* TOP ROW */}
                      <View style={styles.partDtTop}>
                        <View style={styles.partDtTopLeft}>
                          <View style={styles.partDtTopIcon}>
                            <Image
                              source={require('../../../assets/user2.png')}
                              style={styles.partDtTopImg}
                            />
                          </View>
                          <Text style={styles.partDtTopTitle} numberOfLines={1}>
                            {p.partnerName}
                          </Text>

                          <Text
                            style={[
                              styles.partDtGradientCredit,
                              pStatus === 'Due' && styles.partDtGradientDue,
                              pStatus === 'Advance' &&
                                styles.partDtGradientAdvance,
                              pStatus === 'Paid' && styles.partDtGradientCredit,
                            ]}
                          >
                            {pStatus}
                          </Text>
                        </View>
                        <View style={styles.partDtTopRight}>
                          <Ionicons
                            name="arrow-forward"
                            size={18}
                            color="#000"
                          />
                        </View>
                      </View>

                      {/* STATS ROW */}
                      <View style={styles.partDtStatRow}>
                        <View style={styles.partDtStatBox}>
                          <Text style={styles.partDtStatLabel}>Patients</Text>
                          <View style={styles.partDtStatValueRow}>
                            <Text style={styles.partDtStatValue}>
                              {p.totalPatients}
                            </Text>
                            {renderTrend(p.totalPatientPercent)}
                          </View>
                        </View>

                        <View style={styles.partDtStatBox}>
                          <Text style={styles.partDtStatLabel}>Amount</Text>
                          <View style={styles.partDtStatValueRow}>
                            <Text style={styles.partDtStatValue}>
                              {formatAmount(p.netAmount)}
                            </Text>
                            {renderTrend(p.netAmountPercent)}
                          </View>
                        </View>

                        <View style={styles.partDtStatBox}>
                          <Text style={styles.partDtStatLabel}>Net Profit</Text>
                          <View style={styles.partDtStatValueRow}>
                            <Text style={styles.partDtStatValue}>
                              {formatAmount(p.profit)}
                            </Text>
                            {renderTrend(p.profitPercent, profitDown)}
                          </View>
                        </View>
                      </View>

                      {/* GRADIENT BOX */}
                      <LinearGradient
                        colors={['#DBFBF4', '#FBFAE0']}
                        start={{ x: 1, y: 0 }}
                        end={{ x: 0, y: 0 }}
                        style={styles.partDtGradientBox}
                      >
                        <Text style={styles.partDtGradientTitle}>Payable</Text>

                        <View style={styles.partDtGradientRow}>
                          <Text style={styles.partDtGradientAmount}>
                            ₹{formatAmount(p.payable)}
                          </Text>
                        </View>
                      </LinearGradient>

                      {/* FOOTER BUTTON ROW */}
                      <View style={styles.partDtFooter}>
                        {canReceive && !ledgerMode ? (
                          <TouchableOpacity
                            style={[
                              GlobalStyles.applyBtnFullWidth,
                              { flex: 1, marginTop: 0 },
                            ]}
                            onPress={() => openPayModal(p)}
                          >
                            <Text style={GlobalStyles.applyBtnTextNew}>
                              Receive Amount
                            </Text>
                          </TouchableOpacity>
                        ) : (
                          <View style={{ flex: 1 }} />
                        )}

                        {!receiveMode && (
                        <TouchableOpacity
                          style={styles.partDtFooterIconBtn}
                          onPress={() =>
                            navigation.navigate('PartnerLedgerView', {
                              partnerId: String(p.partnerId),
                              partnerName: p.partnerName,
                              fromDate: fromStr,
                              toDate: toStr,
                            })
                          }
                        >
                          <Image
                            source={require('../../../assets/ledger.png')}
                            style={styles.partDtFooterIcon}
                          />
                        </TouchableOpacity>
                        )}
                      </View>
                    </TouchableOpacity>
                  </View>
                );
              })}
          </View>
        )}
      </ScrollView>

      {/* ================= MODALS (outside the ScrollView) ================= */}

      {/* Filter Modal */}
      <Modal
        visible={filterModal}
        transparent
        animationType="fade"
        onRequestClose={() => setFilterModal(false)}
      >
        <View style={styles.filterOverlay}>
          <View style={styles.filterPopup}>
            {/* Header */}
            <View style={styles.filterHeader}>
              <Text style={styles.filterTitle}>Filters</Text>
              <TouchableOpacity
                style={styles.filterCloseBtn}
                onPress={() => setFilterModal(false)}
              >
                <Ionicons name="close" size={16} color="#fff" />
              </TouchableOpacity>
            </View>

            {/* From / To */}
            <View style={styles.filterRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.filterLabel}>
                  From Date<Text style={styles.filterReq}>*</Text>
                </Text>
                <TouchableOpacity
                  style={styles.filterDateBox}
                  onPress={() => setPicker('from')}
                >
                  <Ionicons name="calendar-outline" size={18} color="#00A651" />
                  <Text style={styles.filterDateText}>
                    {fmtField(fromDate)}
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={{ width: 12 }} />

              <View style={{ flex: 1 }}>
                <Text style={styles.filterLabel}>
                  To Date<Text style={styles.filterReq}>*</Text>
                </Text>
                <TouchableOpacity
                  style={styles.filterDateBox}
                  onPress={() => setPicker('to')}
                >
                  <Ionicons name="calendar-outline" size={18} color="#00A651" />
                  <Text style={styles.filterDateText}>{fmtField(toDate)}</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Date picker */}
            {picker && (
              <>
                <DateTimePicker
                  value={(picker === 'from' ? fromDate : toDate) || new Date()}
                  mode="date"
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  themeVariant="light"
                  onChange={onDateChange}
                />
                {Platform.OS === 'ios' && (
                  <TouchableOpacity
                    onPress={() => setPicker(null)}
                    style={{ alignSelf: 'flex-end' }}
                  >
                    <Text style={styles.filterLink}>Done</Text>
                  </TouchableOpacity>
                )}
              </>
            )}

            {/* Selected range chips (X resets that date to today) */}
            <Text style={[styles.filterLabel, { marginTop: 20 }]}>
              Search Results:
            </Text>
            <View style={styles.filterChipsRow}>
              <View style={styles.filterChip}>
                <Text style={styles.filterChipText}>
                  From Date: {fmtChip(fromDate)}
                </Text>
                <TouchableOpacity
                  style={styles.filterChipX}
                  onPress={() => setFromDate(new Date())}
                >
                  <Ionicons name="close" size={12} color="#000" />
                </TouchableOpacity>
              </View>
              <View style={styles.filterChip}>
                <Text style={styles.filterChipText}>
                  To Date: {fmtChip(toDate)}
                </Text>
                <TouchableOpacity
                  style={styles.filterChipX}
                  onPress={() => setToDate(new Date())}
                >
                  <Ionicons name="close" size={12} color="#000" />
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity onPress={clearFilters} style={{ marginTop: 16 }}>
              <Text style={styles.filterLink}>Clear Filters</Text>
            </TouchableOpacity>

            {/* Buttons */}
            <View style={styles.filterBtnRow}>
              <TouchableOpacity
                style={styles.filterCancelBtn}
                onPress={() => setFilterModal(false)}
              >
                <Text style={styles.filterCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.filterApplyBtn}
                onPress={applyFilter}
              >
                <Text style={styles.filterApplyText}>Apply</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Received Amount Modal (patient) */}
      <Modal
        transparent
        visible={reciveAmount}
        animationType="slide"
        onRequestClose={() => {
          setReciveAmount(false);
          setSelectedItem(null);
        }}
      >
        <View style={GlobalStyles.modalOverlay}>
          <View style={GlobalStyles.modalContainer}>
            <TouchableOpacity
              style={GlobalStyles.modalClose}
              onPress={() => {
                setReciveAmount(false);
                setSelectedItem(null);
              }}
            >
              <Text style={GlobalStyles.closeIcon}>✕</Text>
            </TouchableOpacity>

            <View style={styles.topHead}>
              <View style={styles.topHeadLeft}>
                <Image
                  source={require('../../../assets/user2.png')}
                  style={styles.userIconHeader}
                />
                <View style={{ flex: 1, paddingLeft: 10 }}>
                  <Text style={styles.headName}>
                    {selectedItem?.patient?.patient_name?.trim()}
                  </Text>
                  <Text style={styles.headDate}>
                    {formatDate(selectedItem?.createdAt)}
                  </Text>
                </View>
              </View>
              <View style={styles.statusBadge}>
                <Text style={styles.statusTextHead}>
                  {getStatus(selectedItem?.payment_status_flag)}
                </Text>
              </View>
            </View>

            <View style={styles.paymentBox}>
              <View style={styles.paymentInfo}>
                <Image
                  source={require('../../../assets/card4.png')}
                  style={styles.paymentInfoIcon}
                />
                <Text style={styles.paymentInfoTitle}>Payment Information</Text>
              </View>

              <View style={styles.priceRow}>
                <View style={styles.priceRowLeft}>
                  <Image
                    source={require('../../../assets/patientrecimg4.png')}
                    style={styles.priceRowLeftIcon}
                  />
                  <Text style={styles.priceRowLabel}>Net Amount</Text>
                </View>
                <Text style={styles.priceRowValue}>
                  {formatAmount(selectedItem?.net_amount)}
                </Text>
              </View>

              <View style={styles.priceRow}>
                <View style={styles.priceRowLeft}>
                  <Image
                    source={require('../../../assets/patientrecimg4.png')}
                    style={styles.priceRowLeftIcon}
                  />
                  <Text style={styles.priceRowLabel}>Paid</Text>
                </View>
                <Text style={styles.priceRowValue}>
                  {formatAmount(selectedItem?.paid_amount)}
                </Text>
              </View>

              <View style={[styles.priceRow, { borderBottomWidth: 0 }]}>
                <View style={styles.priceRowLeft}>
                  <Image
                    source={require('../../../assets/patientrecimg4.png')}
                    style={styles.priceRowLeftIcon}
                  />
                  <Text style={styles.priceRowLabel}>Due</Text>
                </View>
                <Text style={[styles.priceRowValue, styles.priceRowValueDue]}>
                  {formatAmount(selectedItem?.due_amount)}
                </Text>
              </View>

              {Number(selectedItem?.due_amount) > 0 && (
                <TouchableOpacity
                  style={GlobalStyles.applyBtnFullWidth}
                  onPress={() => {
                    setReciveAmount(false);
                    navigation.navigate('PatientRecive', {
                      registration: selectedItem,
                    });
                  }}
                >
                  <Text style={GlobalStyles.applyBtnTextNew}>
                    Receive Amount
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </Modal>

      {/* Payment Type Choose Modal (partner) - with Pay button */}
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
                        : '—'}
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

export default Accounts;

const styles = StyleSheet.create({
  // Business Top Card
  busiRevCardMain: {
    elevation: 3,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 15,
    padding: 16,
  },
  busiRevCardInn: { borderWidth: 1, borderRadius: 15, width: '48%', elevation: 3 },
  busiRevCard: {
    flex: 1,
    height: 125,
    padding: 10,
    borderRadius: 15,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'center',
  },
  busiRevCardRevinue: {
    position: 'absolute',
    right: 8,
    top: 8,
    backgroundColor: '#FFFEEE',
    borderRadius: 20,
    paddingVertical: 3,
    paddingHorizontal: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  busiRevCardRevinueText: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    lineHeight: 15,
    color: '#00A635',
  },
  busiRevIconBox: {
    width: 28,
    height: 28,
    backgroundColor: '#F8F3C3',
    borderRadius: 7,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 5,
  },
  busiRevIcon: { width: 20, height: 20, resizeMode: 'cover' },
  busiRevTitle: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    lineHeight: 15,
    color: '#7E7E7E',
  },
  busiRevNumber: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 16,
    lineHeight: 20,
    color: '#303030',
    marginBottom: 2,
  },
  busiRevLabel: {
    fontFamily: 'Poppins-Medium',
    fontSize: 11,
    lineHeight: 14,
    color: '#7E7E7E',
  },

  // Credit Summary
  creditSumGradientBox: { padding: 16, elevation: 3 },
  creditSumTitle: {
    fontFamily: 'Poppins-Medium',
    fontSize: 13,
    lineHeight: 16,
    color: '#000',
    marginBottom: 10,
  },
  creditSumRowBetween: {
    elevation: 3,
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 12,
  },
  creditSumLeftBox: { flex: 1 },
  creditSumIconWrapper: { flexDirection: 'row', alignItems: 'center' },
  creditSumIconBox: {
    width: 30,
    height: 30,
    backgroundColor: '#FFEEED',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  creditSumIcon: { width: 22, height: 22, resizeMode: 'contain' },
  creditSumAmount: {
    flex: 1,
    fontFamily: 'Poppins-SemiBold',
    fontSize: 16,
    lineHeight: 19,
    color: '#C71E1E',
    paddingLeft: 8,
  },
  creditSumSubText: {
    fontFamily: 'Poppins-Regular',
    fontSize: 12,
    lineHeight: 15,
    color: '#696969',
    marginTop: 8,
  },
  creditSumRightBox: { alignItems: 'flex-end' },
  creditSumCreditDays: {
    fontFamily: 'Poppins-Medium',
    fontSize: 11,
    lineHeight: 14,
    color: '#C71E1E',
    paddingBottom: 5,
  },
  creditSumFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
  },
  creditSumPendingRow: { flexDirection: 'row', alignItems: 'center' },
  creditSumCountCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  creditSumCountText: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 12,
    lineHeight: 15,
  },
  creditSumFooterText: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    lineHeight: 15,
    color: '#444',
  },

  // Quick Actions
  quickActionsContainer: { padding: 16 },
  quickActionsTitle: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 13,
    lineHeight: 16,
    color: '#323232',
    marginBottom: 10,
  },
  quickActionsRow: { flexDirection: 'row', justifyContent: 'space-between' },
  quickActionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 15,
    width: '48%',
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 3,
    padding: 12,
  },
  quickActionIconPink: {
    width: 35,
    height: 35,
    borderRadius: 12,
    backgroundColor: '#FFEEED',
    justifyContent: 'center',
    alignItems: 'center',
  },
  quickActionIconBlue: {
    width: 35,
    height: 35,
    borderRadius: 12,
    backgroundColor: '#E5F6FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  quickActionIcon: { width: 20, height: 20, resizeMode: 'contain' },
  quickActionLabel: {
    flex: 1,
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    lineHeight: 15,
    color: '#323232',
    paddingLeft: 8,
  },

  // Tabs
  tabHeader: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#72B183',
    marginHorizontal: 16,
    marginBottom: 15,
  },
  tabButton: { flex: 1, paddingVertical: 14, position: 'relative' },
  tabText: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 13,
    lineHeight: 16,
    color: '#929292',
    textAlign: 'center',
  },
  tabTextActive: { color: '#000' },
  activeLine: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    width: '100%',
    height: 3,
    backgroundColor: '#00A651',
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
  },

  // Patient card
  patientCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 12,
    borderRadius: 15,
    marginBottom: 12,
    marginHorizontal: 16,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  userIcon: {
    width: 35,
    height: 35,
    backgroundColor: '#E8FFF8',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  userIconImg: { width: 18, height: 18, resizeMode: 'contain' },
  rightMainDetail: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 8,
  },
  leftContent: { flex: 1 },
  rightContent: { alignItems: 'flex-end' },
  pName: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 14,
    lineHeight: 17,
    color: '#000',
  },
  pCode: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    lineHeight: 15,
    color: '#3F3F3F',
    alignSelf: 'flex-start',
    backgroundColor: '#EEEEEE',
    borderRadius: 5,
    paddingVertical: 5,
    paddingHorizontal: 12,
    marginTop: 5,
  },
  amount: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    lineHeight: 15,
    color: '#242424',
  },
  statusPill: {
    backgroundColor: '#ccc',
    borderRadius: 20,
    paddingVertical: 7,
    paddingHorizontal: 12,
    marginTop: 4,
  },
  statusPaid: { backgroundColor: 'rgba(0,166,83,0.15)' },
  statusDue: { backgroundColor: '#FFE4E4' },
  statusPartial: { backgroundColor: '#FFF3D6' },
  statusText: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    lineHeight: 15,
    color: '#242424',
  },
  statusTextPaid: { color: '#00A651' },
  statusTextDue: { color: '#F25C5C' },
  statusTextPartial: { color: '#D98A00' },
  stateText: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    color: '#7E7E7E',
    textAlign: 'center',
    marginVertical: 20,
  },

  // Partner Details Tab
  partDtMain: {
    backgroundColor: '#fff',
    borderRadius: 15,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 5 },
    elevation: 3,
    marginHorizontal: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#f2f2f2',
    marginBottom: 20,
    marginTop: 18,
  },
  partDtCard: { marginBottom: 0 },
  partDtTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  partDtTopLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  partDtTopIcon: {
    width: 34,
    height: 34,
    backgroundColor: '#E8FFF8',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  partDtTopImg: { width: 20, height: 20, resizeMode: 'contain' },
  partDtTopTitle: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 13,
    lineHeight: 16,
    color: '#000',
    paddingLeft: 8,
    paddingRight: 10,
    flexShrink: 1,
  },
  partDtTopRight: {
    width: 25,
    height: 25,
    borderWidth: 1,
    borderColor: '#000000',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  partDtStatRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  partDtStatBox: {
    width: '32%',
    borderWidth: 1,
    borderColor: '#F0F0F0',
    borderRadius: 7,
    paddingVertical: 15,
    paddingHorizontal: 6,
  },
  partDtStatLabel: {
    fontFamily: 'Poppins-Medium',
    fontSize: 11,
    lineHeight: 14,
    color: '#585858',
    marginBottom: 6,
  },
  partDtStatValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
  },
  partDtStatValue: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 12,
    lineHeight: 15,
    color: '#000',
  },
  partDtTrendBox: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  partDtTrendText: {
    fontFamily: 'Poppins-Medium',
    fontSize: 11,
    lineHeight: 14,
    color: '#4EBA2C',
  },
  partDtGradientBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FBFAE0',
    borderRadius: 7,
    marginBottom: 7,
    padding: 10,
  },
  partDtGradientRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  partDtGradientTitle: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    lineHeight: 15,
    color: '#191919',
  },
  partDtGradientAmount: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    lineHeight: 15,
    color: '#191919',
  },
  partDtGradientCredit: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    lineHeight: 15,
    color: '#00A635',
    backgroundColor: 'rgba(0,166,83,0.15)',
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 10,
    overflow: 'hidden',
  },
  partDtGradientDue: { color: '#F25C5C', backgroundColor: '#FFE4E4' },
  partDtGradientAdvance: { color: '#D98A00', backgroundColor: '#FFF3D6' },
  partDtFooter: { flexDirection: 'row', gap: 6 },
  partDtFooterIconBtn: {
    width: 44,
    height: 48,
    borderWidth: 1,
    borderColor: '#00A651',
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  partDtFooterIcon: { width: 25, height: 25, resizeMode: 'contain' },

  // Modal
  topHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#D4D4D4',
    marginBottom: 12,
    paddingBottom: 12,
  },
  topHeadLeft: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  userIconHeader: { width: 20, height: 20, resizeMode: 'contain' },
  headName: {
    fontFamily: 'Poppins-Medium',
    fontSize: 14,
    lineHeight: 17,
    color: '#000',
  },
  headDate: {
    fontFamily: 'Poppins-Regular',
    fontSize: 12,
    lineHeight: 15,
    color: '#B4B4B4',
    paddingTop: 3,
  },
  statusBadge: {
    backgroundColor: '#ccc',
    borderRadius: 20,
    paddingVertical: 7,
    paddingHorizontal: 12,
    marginTop: 4,
  },
  statusTextHead: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    lineHeight: 15,
    color: '#242424',
  },
  paymentBox: {},
  paymentInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  paymentInfoIcon: { width: 20, height: 20, resizeMode: 'contain' },
  paymentInfoTitle: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    lineHeight: 15,
    color: '#000',
  },
  priceRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#D4D4D4',
    paddingBottom: 10,
    marginTop: 10,
  },
  priceRowLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  priceRowLeftIcon: {
    width: 13,
    height: 13,
    resizeMode: 'contain',
    tintColor: '#00A651',
  },
  priceRowLabel: {
    fontFamily: 'Poppins-Regular',
    fontSize: 12,
    lineHeight: 15,
    color: '#202020',
  },
  priceRowValue: {
    fontFamily: 'Poppins-Medium',
    fontSize: 13,
    lineHeight: 16,
    color: '#202020',
  },
  priceRowValueDue: { color: '#C80000' },

  // Payment Option
  pmntOptBox: { backgroundColor: '#FFF', marginBottom: 10 },
  pmntMethodSec: { flexDirection: 'row', gap: 10 },
  pmntOptBoxBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#00A651',
    borderRadius: 10,
    padding: 8,
  },
  activeBtn: { backgroundColor: '#00A651' },
  inactiveBtn: {
    borderWidth: 1,
    borderColor: '#00A651',
    backgroundColor: '#FFFFFF',
  },
  activeIcon: { tintColor: '#FFF' },
  inactiveIcon: { tintColor: '#00A651' },
  pmntOptActv: { color: '#FFF' },
  pmntOptInactv: { color: '#000' },
  pmntOptBoxIcon: {
    tintColor: '#FFFFFF',
    width: 26,
    height: 26,
    resizeMode: 'contain',
  },
  pmntOptBoxText: {
    fontFamily: 'Poppins-Medium',
    color: '#fff',
    fontSize: 14,
    lineHeight: 17,
  },
  tabContentBox: { marginTop: 4 },
  pmntInpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    marginTop: 8,
  },
  pmntLabel: {
    width: 135,
    fontFamily: 'Poppins-Regular',
    fontSize: 12,
    color: '#7D7B7B',
  },
  pmntLabelv2: {
    width: '100%',
    fontFamily: 'Poppins-Regular',
    fontSize: 12,
    color: '#7D7B7B',
  },
  pmntInput: {
    flex: 1,
    height: 50,
    borderWidth: 1,
    borderColor: '#C5C5C5',
    borderRadius: 10,
    paddingHorizontal: 10,
    fontSize: 12,
    color: '#000',
  },
  pmntInputv2: {
    width: '100%',
    height: 50,
    borderWidth: 1,
    borderColor: '#C5C5C5',
    borderRadius: 10,
    paddingHorizontal: 10,
    fontSize: 12,
    color: '#000',
    justifyContent: 'center',
  },
  payHint: {
    fontFamily: 'Poppins-Regular',
    fontSize: 11,
    color: '#7E7E7E',
    marginTop: 10,
  },
  payErrorText: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    color: '#C71E1E',
    marginTop: 10,
  },

  // Filter modal
  filterOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  filterPopup: { backgroundColor: '#fff', borderRadius: 16, padding: 16 },
  filterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  filterTitle: { fontFamily: 'Poppins-SemiBold', fontSize: 16, color: '#000' },
  filterCloseBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#00A651',
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterRow: { flexDirection: 'row' },
  filterLabel: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    color: '#7D7B7B',
    marginBottom: 6,
  },
  filterReq: { color: '#C80000' },
  filterDateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 46,
    borderWidth: 1,
    borderColor: '#C5C5C5',
    borderRadius: 10,
    paddingHorizontal: 10,
  },
  filterDateText: {
    fontFamily: 'Poppins-Regular',
    fontSize: 12,
    color: '#000',
  },
  filterChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8FFF8',
    borderRadius: 20,
    paddingVertical: 6,
    paddingLeft: 12,
    paddingRight: 6,
  },
  filterChipText: { fontFamily: 'Poppins-Medium', fontSize: 11, color: '#000' },
  filterChipX: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#fff',
    marginLeft: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterLink: { fontFamily: 'Poppins-Medium', fontSize: 12, color: '#00A651' },
  filterBtnRow: { flexDirection: 'row', gap: 10, marginTop: 20 },
  filterCancelBtn: {
    flex: 1,
    height: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#00A651',
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterCancelText: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 13,
    color: '#00A651',
  },
  filterApplyBtn: {
    flex: 1,
    height: 46,
    borderRadius: 10,
    backgroundColor: '#00A651',
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterApplyText: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 13,
    color: '#fff',
  },

  // Pay Now button with shine (the old duplicate creditSumPayBtn above was removed)
  creditSumPayBtn: {
    elevation: 3,
    backgroundColor: '#00A651',
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden', // clips the shine to the button
  },
  creditSumPayBtnText: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 13,
    lineHeight: 16,
    color: '#FFF',
  },
  creditSumShine: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 60,
  },
});