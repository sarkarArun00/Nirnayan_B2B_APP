import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Image,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  Linking,
} from 'react-native';
import { GlobalStyles } from '../../GlobalStyles';
import Ionicons from 'react-native-vector-icons/Ionicons';
import LinearGradient from 'react-native-linear-gradient';
import ClientServices from '../../services/client_service';

// ---------- helpers (no hooks here) ----------
const formatAmount = v =>
  Number(v || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatDate = iso =>
  iso
    ? new Date(iso).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '';

const getInitials = name =>
  (name || '')
    .trim()
    .split(/\s+/)
    .map(w => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

const titleCase = s =>
  s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : '';

function PartnerBusiness({ navigation, route }) {
  const partnerId = route?.params?.partnerId;
  const paramName = route?.params?.partnerName;

  const [due, setDue] = useState(null);
  const [unsettledBills, setUnsettledBills] = useState([]);
  const [recentTransactions, setRecentTransactions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchAll = useCallback(async () => {
    if (!partnerId) {
      setError('Partner not found');
      return;
    }
    try {
      setLoading(true);
      setError(null);

      const [dueRes, ledgerRes, creditsRes] = await Promise.all([
        ClientServices.getPartnerDue(partnerId),
        ClientServices.getPartnerDebitLedger(partnerId),
        ClientServices.getPartnerRecentCredits(partnerId),
      ]);

      setDue(dueRes ?? null);
      setUnsettledBills(
        (ledgerRes?.debitLedger ?? []).filter(i => Number(i.remaining) > 0),
      );
      setRecentTransactions(creditsRes?.credits ?? []);
    } catch (e) {
      setError('Failed to load partner details');
    } finally {
      setLoading(false);
    }
  }, [partnerId]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const partnerName = due?.partnerName ?? paramName ?? '';
  const balance = Number(due?.balanceAmount || 0);
  const dueLabel =
    due?.dueType === 'DUE' ? 'Due' : titleCase(due?.dueType) || 'Paid';
  const isDue = due?.dueType === 'DUE';

  const callPartner = () => {
    if (due?.partnerPhone) Linking.openURL(`tel:${due.partnerPhone}`);
  };

  const renderUnsettledItem = ({ item }) => (
    <View style={styles.BillRow}>
      <View style={styles.iconCircleRed}>
        <Image
          source={require('../../../assets/arrow-top.png')}
          style={styles.iconCircle}
        />
      </View>

      <View style={styles.infoBox}>
        <Text style={styles.title}>{item.patientName?.trim()}</Text>
        <Text style={styles.sub}>{item.investigationId}</Text>
      </View>

      <View style={styles.rightBox}>
        <Text style={styles.amount}>₹ {formatAmount(item.remaining)}</Text>
        <Text style={styles.date}>{formatDate(item.date)}</Text>
      </View>
    </View>
  );

  const renderTransactionItem = ({ item }) => (
    <View style={styles.BillRow}>
      <View style={styles.iconCircleGreen}>
        <Image
          source={require('../../../assets/arrow-bottom.png')}
          style={styles.iconCircle}
        />
      </View>

      <View style={styles.infoBox}>
        <Text style={styles.title}>{item.referenceNo}</Text>
        <Text style={styles.sub}>
          Payment By {titleCase(item.paymentMode)}
        </Text>
      </View>

      <View style={styles.rightBox}>
        <Text style={styles.amount}>₹ {formatAmount(item.amount)}</Text>
        <Text style={styles.date}>{formatDate(item.date)}</Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#FFF' }}>
      <ScrollView>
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
              onPress={() => navigation.goBack()}
            >
              <View style={GlobalStyles.arrowBox}>
                <Image source={require('../../../assets/arrow1.png')} />
              </View>
              <Text style={GlobalStyles.titleText}>Partner Business</Text>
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

        {loading && (
          <ActivityIndicator style={{ marginVertical: 30 }} color="#00A651" />
        )}

        {!loading && error && (
          <TouchableOpacity onPress={fetchAll}>
            <Text style={styles.stateText}>{error} — tap to retry</Text>
          </TouchableOpacity>
        )}

        {!loading && !error && (
          <>
            {/* Top card */}
            <LinearGradient
              colors={['#CCD0FF', '#6B75E5']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.hospCard}
            >
              <View style={styles.hospCardRow}>
                <View style={styles.hospCardAvatar}>
                  <Text style={styles.hospCardAvatarText}>
                    {getInitials(partnerName)}
                  </Text>
                </View>

                <View style={styles.hospCardInfo}>
                  <Text style={styles.hospCardTitle}>{partnerName}</Text>
                  <Text style={styles.hospCardSubTitle}>
                    {due?.partnerPhone || '—'}
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.hospCardCallBtn}
                  onPress={callPartner}
                  disabled={!due?.partnerPhone}
                >
                  <Image
                    source={require('../../../assets/b2bcall.png')}
                    style={styles.hospCardCallIcon}
                  />
                </TouchableOpacity>
              </View>

              <View style={styles.hospCardAmountRow}>
                <Text style={styles.hospCardAmount}>
                  ₹{formatAmount(balance)}
                </Text>

                <View
                  style={[
                    styles.hospCardDueBadge,
                    !isDue && styles.hospCardPaidBadge,
                  ]}
                >
                  <Text
                    style={[
                      styles.hospCardDueText,
                      !isDue && styles.hospCardPaidText,
                    ]}
                  >
                    {dueLabel}
                  </Text>
                </View>
              </View>
            </LinearGradient>

            <View style={{ paddingHorizontal: 16 }}>
              {/* Unsettled bills */}
              <View style={styles.sectionHeader}>
                <View style={styles.sectionHeaderLeft}>
                  <Text style={styles.sectionTitle}>Unsettle bills</Text>
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>
                      {unsettledBills.length}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity style={styles.sectionHeaderBtn}>
                  <Ionicons name="arrow-forward" size={20} color="#000" />
                </TouchableOpacity>
              </View>

              {unsettledBills.length === 0 ? (
                <Text style={styles.stateText}>No unsettled bills</Text>
              ) : (
                <FlatList
                  data={unsettledBills}
                  keyExtractor={(item, idx) =>
                    `${item.investigationId}-${idx}`
                  }
                  renderItem={renderUnsettledItem}
                  scrollEnabled={false}
                />
              )}

              {/* Recent transactions */}
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Recent Transaction</Text>
                <TouchableOpacity
                  style={styles.sectionHeaderBtn}
                  onPress={() =>
                    navigation.navigate('PartnerReceipts', {
                      partnerId,
                      partnerName,
                    })
                  }
                >
                  <Ionicons name="arrow-forward" size={20} color="#000" />
                </TouchableOpacity>
              </View>

              {recentTransactions.length === 0 ? (
                <Text style={styles.stateText}>No recent transactions</Text>
              ) : (
                <FlatList
                  data={recentTransactions}
                  keyExtractor={item => item.id}
                  renderItem={renderTransactionItem}
                  scrollEnabled={false}
                />
              )}
            </View>
          </>
        )}
      </ScrollView>
{/* 
      {!loading && !error && balance > 0 && (
        <TouchableOpacity
          style={[
            GlobalStyles.applyBtnFullWidth,
            { marginHorizontal: 16, marginBottom: 25 },
          ]}
          onPress={() => {
            // TODO: open your partner payment screen / modal here
             //navigation.navigate('YourPartnerReceiveScreen', { partnerId, partnerName, balance });
          }}
        >
          <Text style={GlobalStyles.applyBtnTextNew}>Receive Amount</Text>
        </TouchableOpacity>
      )} */}


      {!loading && !error && balance > 0 && (
  <TouchableOpacity
    style={[
      GlobalStyles.applyBtnFullWidth,
      { marginHorizontal: 16, marginBottom: 25 },
    ]}
    onPress={() =>
      navigation.navigate('RazorpayPayment', {
        type: 'partner',
        partner: {
          partnerId: due?.partnerId ?? partnerId,
          partnerName,
          payable: balance, // due.balanceAmount
        },
      })
    }
  >
    <Text style={GlobalStyles.applyBtnTextNew}>Receive Amount</Text>
  </TouchableOpacity>
)}
    </SafeAreaView>   

    
  );
}

export default PartnerBusiness;

const styles = StyleSheet.create({
  // Top Card
  hospCard: {
    borderRadius: 8,
    padding: 12,
    marginHorizontal: 16,
    marginBottom: 15,
  },
  hospCardRow: { flexDirection: 'row', alignItems: 'center' },
  hospCardAvatar: {
    width: 35,
    height: 35,
    borderRadius: 17.5,
    backgroundColor: '#6B75E5',
    borderWidth: 1,
    borderColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  hospCardAvatarText: {
    fontFamily: 'Poppins-Bold',
    color: '#fff',
    fontSize: 14,
    lineHeight: 17,
  },
  hospCardInfo: { flex: 1 },
  hospCardTitle: {
    fontFamily: 'Poppins-Bold',
    fontSize: 15,
    lineHeight: 18,
    color: '#fff',
  },
  hospCardSubTitle: {
    fontFamily: 'Poppins-Regular',
    fontSize: 12,
    lineHeight: 15,
    color: '#FFF',
    marginTop: 2,
  },
  hospCardCallBtn: {
    width: 35,
    height: 35,
    borderRadius: 17.5,
    backgroundColor: '#3540B9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  hospCardCallIcon: {
    width: 16,
    height: 16,
    resizeMode: 'contain',
    tintColor: '#fff',
  },
  hospCardAmountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
  },
  hospCardAmount: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 20,
    color: '#fff',
  },
  hospCardDueBadge: {
    backgroundColor: '#FFD5D5',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 20,
    marginLeft: 8,
  },
  hospCardPaidBadge: { backgroundColor: '#D6F5E3' },
  hospCardDueText: {
    fontFamily: 'Poppins-Medium',
    color: '#D9534F',
    fontSize: 12,
    lineHeight: 15,
  },
  hospCardPaidText: { color: '#00A651' },

  // Sections
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  sectionHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  sectionTitle: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 14,
    lineHeight: 17,
    color: '#000',
  },
  badge: {
    width: 22,
    height: 22,
    backgroundColor: '#FBB8B8',
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  badgeText: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 14,
    lineHeight: 17,
    color: '#000',
  },
  sectionHeaderBtn: {
    width: 30,
    height: 30,
    borderWidth: 1,
    borderColor: '#000',
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  BillRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 24 },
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
  iconCircle: { width: 15, height: 15, resizeMode: 'contain' },
  infoBox: { flex: 1, paddingHorizontal: 10 },
  title: {
    fontFamily: 'Poppins-Regular',
    color: '#000',
    fontSize: 14,
    lineHeight: 17,
  },
  sub: {
    fontFamily: 'Poppins-Regular',
    color: '#295B88',
    fontSize: 14,
    lineHeight: 17,
    marginTop: 3,
  },
  rightBox: { alignItems: 'flex-end' },
  amount: {
    fontFamily: 'Poppins-Regular',
    color: '#000',
    fontSize: 14,
    lineHeight: 17,
    textAlign: 'right',
  },
  date: {
    fontFamily: 'Poppins-Regular',
    color: '#295B88',
    fontSize: 14,
    lineHeight: 17,
    marginTop: 3,
  },
  stateText: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    color: '#7E7E7E',
    textAlign: 'center',
    marginVertical: 20,
  },
});