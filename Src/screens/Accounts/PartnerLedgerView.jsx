
import React, {useState, useEffect, useCallback} from 'react';

import {
  View,
  Text,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Image,
  TextInput,
  StyleSheet,
  Modal,
  ActivityIndicator,
} from 'react-native';

import {GlobalStyles} from '../../GlobalStyles';
import Ionicons from 'react-native-vector-icons/Ionicons';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import LinearGradient from 'react-native-linear-gradient';
import {Picker} from '@react-native-picker/picker';
import ClientServices from '../../services/client_service';

// ---------------- HELPERS ----------------

const pad = value => String(value).padStart(2, '0');

const toYMD = date => {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}`;
};

const formatAmount = value => {
  return Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

const formatLedgerDate = value => {
  if (!value) return '-';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '-';

  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

// ---------------- COMPONENT ----------------

function PartnerLedgerView({navigation, route}) {
    console.log('NEW LEDGER SCREEN', route?.params);
  const partnerId = route?.params?.partnerId;
  const partnerName = route?.params?.partnerName || 'Partner';

  const today = new Date();

  // Date defaults
  const initialFromDate = route?.params?.fromDate
    ? new Date(`${route.params.fromDate}T00:00:00`)
    : new Date(today.getFullYear(), today.getMonth(), 1);

  const initialToDate = route?.params?.toDate
    ? new Date(`${route.params.toDate}T00:00:00`)
    : today;

  // ---------------- STATES ----------------

  const [filterModal, setFilterModal] = useState(false);

  const [fromDate, setFromDate] = useState(initialFromDate);
  const [toDate, setToDate] = useState(initialToDate);

  const [isDatePickerVisible, setDatePickerVisible] = useState(false);
  const [activeField, setActiveField] = useState(null);

  const [openTransBox, setOpenTransBox] = useState(null);

  const [searchText, setSearchText] = useState('');

  // API states
  const [ledgerData, setLedgerData] = useState(null);
  const [ledgerList, setLedgerList] = useState([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // ---------------- API CALL ----------------

  const fetchPartnerLedger = useCallback(
    async (from, to) => {
      if (!partnerId) {
        setError('Partner ID is missing.');
        return;
      }

      try {
        setLoading(true);
        setError('');

        const payload = {
          transactionType: null,
          partnerId: String(partnerId),
          fromDate: toYMD(from),
          toDate: toYMD(to),
        };

        console.log('Partner Ledger Payload:', payload);

        const response = await ClientServices.getPartnerLedger(payload);

        console.log('Partner Ledger Response:', response);

        if (response?.status === 1 && response?.success === true) {
          const data = response?.data || {};

          setLedgerData(data);

          setLedgerList(
            Array.isArray(data?.ledger) ? data.ledger : [],
          );

          setOpenTransBox(null);
        } else {
          setLedgerData(null);
          setLedgerList([]);
          setError('Unable to fetch partner ledger.');
        }
      } catch (err) {
        console.log(
          'Partner Ledger Error:',
          err.response?.data || err.message,
        );

        setError('Something went wrong. Please try again.');
        setLedgerData(null);
        setLedgerList([]);
      } finally {
        setLoading(false);
      }
    },
    [partnerId],
  );

  // API automatically called when screen opens
  useEffect(() => {
    fetchPartnerLedger(fromDate, toDate);
  }, [fetchPartnerLedger]);

  // ---------------- DATE FILTER ----------------

  const openDatePicker = field => {
    setActiveField(field);
    setDatePickerVisible(true);
  };

  const hideDatePicker = () => {
    setDatePickerVisible(false);
  };

  const handleDateConfirm = date => {
    if (activeField === 'from') {
      setFromDate(date);
    } else if (activeField === 'to') {
      setToDate(date);
    }

    hideDatePicker();
  };

  const applyDateFilter = () => {
    if (!fromDate || !toDate) {
      setError('Please select both dates.');
      return;
    }

    if (fromDate > toDate) {
      setError('From date cannot be greater than To date.');
      return;
    }

    setFilterModal(false);
    setOpenTransBox(null);

    fetchPartnerLedger(fromDate, toDate);
  };

  const clearFilters = () => {
    const firstDay = new Date(
      today.getFullYear(),
      today.getMonth(),
      1,
    );

    setFromDate(firstDay);
    setToDate(today);

    setFilterModal(false);
    setOpenTransBox(null);

    fetchPartnerLedger(firstDay, today);
  };

  // ---------------- TRANSACTION EXPAND ----------------

  const toggleTransaction = index => {
    setOpenTransBox(previous =>
      previous === index ? null : index,
    );
  };

  // ---------------- SEARCH ----------------

  const filteredLedger = ledgerList.filter(item => {
    const search = searchText.toLowerCase().trim();

    if (!search) return true;

    return (
      String(item.referenceNo || '').toLowerCase().includes(search) ||
      String(item.description || '').toLowerCase().includes(search) ||
      String(item.paymentMode || '').toLowerCase().includes(search) ||
      String(item.transactionId || '').toLowerCase().includes(search)
    );
  });

  // ---------------- RENDER ----------------

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: '#FFF'}}>

      <ScrollView showsVerticalScrollIndicator={false}>

        {/* HEADER */}

        <LinearGradient
          colors={['#d0eede', 'transparent']}
          start={{x: 0, y: 0}}
          end={{x: 0, y: 1}}
          style={GlobalStyles.background}>

          <View style={GlobalStyles.flexdv}>

            <TouchableOpacity
              style={GlobalStyles.leftArrow}
              onPress={() => navigation.goBack()}>

              <View style={GlobalStyles.arrowBox}>
                <Image
                  source={require('../../../assets/arrow1.png')}
                />
              </View>

              {/* <Text style={GlobalStyles.titleText}> Partner{partnerName} Ledger */}
              <Text style={GlobalStyles.titleText}> Partner Ledger
              </Text>

            </TouchableOpacity>

            <View style={GlobalStyles.rightSection}>

              <TouchableOpacity>
                <Image
                  source={require('../../../assets/notification.png')}
                />
                <View style={GlobalStyles.notiDot} />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => navigation.navigate('Profile')}>

                <Image
                  source={require('../../../assets/menu-bar.png')}
                />

              </TouchableOpacity>

            </View>

          </View>

        </LinearGradient>

        {/* SEARCH */}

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
              value={searchText}
              onChangeText={setSearchText}
            />

          </View>

          <TouchableOpacity
            style={GlobalStyles.filterButton}
            onPress={() => setFilterModal(true)}>

            <Ionicons
              name="options-outline"
              size={24}
              color="#fff"
            />

          </TouchableOpacity>

        </View>

        {/* OPENING AND CLOSING BALANCE */}

        <View style={styles.OpenRow}>

          <View style={styles.openCard}>

            <Text style={styles.openAmount}>
              ₹ {formatAmount(ledgerData?.openingBalance)}
            </Text>

            <Text style={styles.cardTitle}>
              Opening Balance
            </Text>

            <Text style={styles.cardDate}>
              as of {formatLedgerDate(fromDate)}
            </Text>

            <Text style={styles.balanceType}>
              {ledgerData?.openingBalanceType || '-'}
            </Text>

          </View>

          <View style={styles.openCard}>

            <Text style={styles.closeAmount}>
              ₹ {formatAmount(ledgerData?.closingBalance)}
            </Text>

            <Text style={styles.cardTitle}>
              Closing Balance
            </Text>

            <Text style={styles.cardDate}>
              as of {formatLedgerDate(toDate)}
            </Text>

            <Text style={styles.balanceType}>
              {ledgerData?.balanceType || '-'}
            </Text>

          </View>

        </View>

        {/* TOTAL DEBIT / CREDIT */}

        <View style={styles.totalRow}>

          <View style={styles.totalCard}>
            <Text style={styles.totalLabel}>Total Debit</Text>

            <Text style={styles.debitAmount}>
              ₹ {formatAmount(ledgerData?.totalDebit)}
            </Text>
          </View>

          <View style={styles.totalCard}>
            <Text style={styles.totalLabel}>Total Credit</Text>

            <Text style={styles.creditAmount}>
              ₹ {formatAmount(ledgerData?.totalCredit)}
            </Text>
          </View>

        </View>

        {/* TRANSACTION LIST */}

        <View style={styles.BillRowMain}>

          <Text style={styles.sectionTitle}>
            Ledger Transactions
          </Text>

          {loading ? (

            <ActivityIndicator
              size="large"
              color="#00A651"
              style={{marginVertical: 35}}
            />

          ) : error ? (

            <View style={styles.emptyContainer}>

              <Ionicons
                name="alert-circle-outline"
                size={35}
                color="#E82A6E"
              />

              <Text style={styles.emptyText}>
                {error}
              </Text>

              <TouchableOpacity
                style={styles.retryButton}
                onPress={() =>
                  fetchPartnerLedger(fromDate, toDate)
                }>

                <Text style={styles.retryText}>
                  Retry
                </Text>

              </TouchableOpacity>

            </View>

          ) : filteredLedger.length === 0 ? (

            <View style={styles.emptyContainer}>

              <Ionicons
                name="document-text-outline"
                size={35}
                color="#999"
              />

              <Text style={styles.emptyText}>
                {ledgerList.length === 0
                  ? 'No ledger transactions found.'
                  : 'No matching transactions found.'}
              </Text>

            </View>

          ) : (

            filteredLedger.map((item, index) => {

              const isCredit = item.status === 'Credit';

              const isExpanded = openTransBox === index;

              const amount = isCredit
                ? item.credit
                : item.debit;

              return (

                <View key={`${item.referenceNo}-${index}`}>

                  <TouchableOpacity
                    style={styles.BillRow}
                    activeOpacity={0.7}
                    onPress={() => toggleTransaction(index)}>

                    {/* ICON */}

                    <View
                      style={
                        isCredit
                          ? styles.iconCircleGreen
                          : styles.iconCircleRed
                      }>

                      <Ionicons
                        name={
                          isCredit
                            ? 'arrow-down'
                            : 'arrow-up'
                        }
                        size={20}
                        color={isCredit ? '#00A651' : '#E82A6E'}
                      />

                    </View>

                    {/* DETAILS */}

                    <View style={styles.infoBox}>

                      <Text style={styles.title}>
                        {item.referenceNo || '-'}
                      </Text>

                      <Text style={styles.sub}>
                        {item.description || '-'}
                      </Text>

                      <Text style={styles.date}>
                        {item.paymentMode &&
                        item.paymentMode !== '-'
                          ? `Payment By ${item.paymentMode}`
                          : 'Registration'}
                      </Text>

                      {/* EXPANDED DETAILS */}

                      {isExpanded && (

                        <View style={styles.apperbox}>

                          <Text style={styles.expandedTitle}>
                            Transaction Details
                          </Text>

                          <Text style={styles.expandedText}>
                            Transaction ID: {item.transactionId || '-'}
                          </Text>

                          <Text style={styles.expandedText}>
                            Payment Mode: {item.paymentMode || '-'}
                          </Text>

                          <Text style={styles.expandedText}>
                            Status: {item.status || '-'}
                          </Text>

                          <Text style={styles.expandedText}>
                            UTR: {item.utr || '-'}
                          </Text>

                          <Text style={styles.expandedText}>
                            TRN: {item.trn || '-'}
                          </Text>

                          <Text style={styles.expandedText}>
                            Cheque No: {item.cheque_no || '-'}
                          </Text>

                          <Text style={styles.expandedText}>
                            Bank Name: {item.bank_name || '-'}
                          </Text>

                          <Text style={styles.expandedText}>
                            Cheque Date: {formatLedgerDate(item.cheque_date)}
                          </Text>

                          <Text style={styles.expandedText}>
                            Created At: {formatLedgerDate(item.created_at)}
                          </Text>

                          <Text style={styles.expandedText}>
                            Balance Type: {item.balanceType || '-'}
                          </Text>

                          <Text style={styles.expandedText}>
                            Display Balance: ₹{formatAmount(item.displayBalance)}
                          </Text>

                        </View>

                      )}

                    </View>

                    {/* AMOUNT AND DATE */}

                    <View style={styles.rightBox}>

                      <Text
                        style={[
                          styles.amount,
                          {
                            color: isCredit
                              ? '#00A651'
                              : '#E82A6E',
                          },
                        ]}>

                        ₹ {formatAmount(amount)}{' '}
                        {isCredit ? 'Cr.' : 'Dr.'}

                      </Text>

                      <Text style={styles.date}>
                        {formatLedgerDate(item.date)}
                      </Text>

                      <Ionicons
                        name={
                          isExpanded
                            ? 'chevron-up'
                            : 'chevron-down'
                        }
                        size={16}
                        color="#999"
                        style={{alignSelf: 'flex-end', marginTop: 5}}
                      />

                    </View>

                  </TouchableOpacity>

                  <View style={styles.divider} />

                </View>

              );

            })

          )}

        </View>

        {/* FILTER MODAL */}

        <Modal
          transparent
          visible={filterModal}
          animationType="slide"
          onRequestClose={() => setFilterModal(false)}>

          <View style={GlobalStyles.modalOverlay}>

            <View style={GlobalStyles.modalContainer}>

              <TouchableOpacity
                style={GlobalStyles.modalClose}
                onPress={() => setFilterModal(false)}>

                <Text style={GlobalStyles.closeIcon}>
                  ✕
                </Text>

              </TouchableOpacity>

              {/* FROM DATE */}

              <View style={GlobalStyles.inpBox}>

                <Text style={GlobalStyles.label}>
                  From Date
                  <Text style={GlobalStyles.regText}>*</Text>
                </Text>

                <TouchableOpacity
                  style={GlobalStyles.inputv2}
                  onPress={() => openDatePicker('from')}>

                  <Text style={{color: '#333'}}>
                    {fromDate.toLocaleDateString('en-GB')}
                  </Text>

                  <Image
                    source={require('../../../assets/mdl-calender.png')}
                    style={[
                      GlobalStyles.calenderIcon,
                      {
                        width: 18,
                        height: 18,
                        tintColor: '#00A651',
                      },
                    ]}
                  />

                </TouchableOpacity>

              </View>

              {/* TO DATE */}

              <View style={GlobalStyles.inpBox}>

                <Text style={GlobalStyles.label}>
                  To Date
                  <Text style={GlobalStyles.regText}>*</Text>
                </Text>

                <TouchableOpacity
                  style={GlobalStyles.inputv2}
                  onPress={() => openDatePicker('to')}>

                  <Text style={{color: '#333'}}>
                    {toDate.toLocaleDateString('en-GB')}
                  </Text>

                  <Image
                    source={require('../../../assets/mdl-calender.png')}
                    style={[
                      GlobalStyles.calenderIcon,
                      {
                        width: 18,
                        height: 18,
                        tintColor: '#00A651',
                      },
                    ]}
                  />

                </TouchableOpacity>

              </View>

              {/* FILTER BUTTONS */}

              <TouchableOpacity
                style={GlobalStyles.applyBtnFullWidth}
                onPress={applyDateFilter}>

                <Text style={GlobalStyles.applyBtnTextNew}>
                  Apply
                </Text>

              </TouchableOpacity>

              <TouchableOpacity
                onPress={clearFilters}
                style={styles.clearFilterButton}>

                <Text style={styles.clearFilterText}>
                  Clear Filters
                </Text>

              </TouchableOpacity>

            </View>

          </View>

        </Modal>

        {/* DATE PICKER */}

        <DateTimePickerModal
          isVisible={isDatePickerVisible}
          mode="date"
          onConfirm={handleDateConfirm}
          onCancel={hideDatePicker}
          date={
            activeField === 'from'
              ? fromDate || new Date()
              : toDate || new Date()
          }
          maximumDate={
            activeField === 'from'
              ? toDate
              : new Date(2100, 11, 31)
          }
        />

      </ScrollView>

    </SafeAreaView>
  );
}

export default PartnerLedgerView;

// ---------------- STYLES ----------------

const styles = StyleSheet.create({

  // Opening / Closing Balance

  OpenRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginTop: 15,
  },

  openCard: {
    width: '48%',
    backgroundColor: '#fff',
    padding: 15,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 6,
    shadowOffset: {width: 0, height: 3},
    elevation: 4,
  },

  openAmount: {
    fontFamily: 'Poppins-Medium',
    fontSize: 20,
    lineHeight: 23,
    color: '#727272',
    marginBottom: 8,
  },

  closeAmount: {
    fontFamily: 'Poppins-Medium',
    fontSize: 20,
    lineHeight: 23,
    color: '#00A635',
    marginBottom: 8,
  },

  cardTitle: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    lineHeight: 17,
    color: 'rgba(21,28,42,0.87)',
    marginBottom: 2,
  },

  cardDate: {
    fontFamily: 'Poppins-Medium',
    fontSize: 11,
    lineHeight: 14,
    color: '#7988A3',
  },

  balanceType: {
    fontFamily: 'Poppins-Medium',
    fontSize: 10,
    color: '#00A651',
    marginTop: 5,
  },

  // Total Debit / Credit

  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginTop: 15,
  },

  totalCard: {
    width: '48%',
    backgroundColor: '#F8FAF9',
    padding: 13,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#EEEEEE',
  },

  totalLabel: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    color: '#727272',
    marginBottom: 5,
  },

  debitAmount: {
    fontFamily: 'Poppins-Medium',
    fontSize: 16,
    color: '#E82A6E',
  },

  creditAmount: {
    fontFamily: 'Poppins-Medium',
    fontSize: 16,
    color: '#00A651',
  },

  // Transaction List

  BillRowMain: {
    paddingHorizontal: 16,
    paddingTop: 20,
  },

  sectionTitle: {
    fontFamily: 'Poppins-Medium',
    fontSize: 16,
    color: '#171717',
    marginBottom: 18,
  },

  BillRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 15,
  },

  iconCircleRed: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(232,42,110,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  iconCircleGreen: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(67,160,72,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  infoBox: {
    flex: 1,
    paddingHorizontal: 10,
  },

  title: {
    fontFamily: 'Poppins-Medium',
    color: '#000',
    fontSize: 13,
    lineHeight: 18,
  },

  sub: {
    fontFamily: 'Poppins-Regular',
    color: '#295B88',
    fontSize: 12,
    lineHeight: 17,
    marginTop: 3,
  },

  date: {
    fontFamily: 'Poppins-Regular',
    color: '#7988A3',
    fontSize: 10,
    lineHeight: 15,
    marginTop: 4,
  },

  amount: {
    fontFamily: 'Poppins-Medium',
    color: '#000',
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'right',
  },

  rightBox: {
    alignItems: 'flex-end',
    maxWidth: '34%',
  },

  divider: {
    height: 1,
    backgroundColor: '#EEEEEE',
    marginBottom: 15,
  },

  // Expanded Transaction Details

  apperbox: {
    backgroundColor: '#F7FAF8',
    padding: 10,
    borderRadius: 8,
    marginTop: 10,
  },

  expandedTitle: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    color: '#171717',
    marginBottom: 6,
  },

  expandedText: {
    fontFamily: 'Poppins-Regular',
    fontSize: 11,
    color: '#555',
    marginBottom: 5,
  },

  // Empty / Error

  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 30,
  },

  emptyText: {
    fontFamily: 'Poppins-Regular',
    fontSize: 13,
    color: '#888',
    marginTop: 10,
    textAlign: 'center',
  },

  retryButton: {
    backgroundColor: '#00A651',
    paddingHorizontal: 25,
    paddingVertical: 9,
    borderRadius: 8,
    marginTop: 12,
  },

  retryText: {
    fontFamily: 'Poppins-Medium',
    color: '#FFF',
    fontSize: 13,
  },

  clearFilterButton: {
    alignItems: 'center',
    marginTop: 15,
  },

  clearFilterText: {
    fontFamily: 'Poppins-Medium',
    color: '#00A651',
    fontSize: 13,
  },

});